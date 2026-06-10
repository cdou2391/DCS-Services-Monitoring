from fastapi import APIRouter, Depends, Query, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from datetime import datetime, timedelta, timezone
from typing import Optional
import io
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment

from ..database import get_db
from ..models.node import EurekaNode, NodeStatusHistory
from ..models.service import DiscoveredService, ServiceInstance, ServiceStatusHistory
from ..deps.security import verify_jwt

router = APIRouter(
    prefix="/api/reports",
    tags=["reports"],
    dependencies=[Depends(verify_jwt)]
)

def calculate_uptime_stats(history_records, start_date, end_date, up_statuses):
    if not history_records:
        return 0.0, 0.0

    # Sort records ascending
    history_records = sorted(history_records, key=lambda x: x.timestamp)
    
    # Filter boundary
    records_before = [r for r in history_records if r.timestamp <= start_date]
    records_inside = [r for r in history_records if start_date < r.timestamp <= end_date]
    
    total_tracked_time = timedelta()
    total_up_time = timedelta()

    if records_before:
        current_state = records_before[-1].status
        last_time = start_date
    else:
        if not records_inside:
            return 0.0, 0.0
        current_state = records_inside[0].status
        last_time = records_inside[0].timestamp
        
    for r in records_inside:
        delta = r.timestamp - last_time
        total_tracked_time += delta
        if current_state in up_statuses:
            total_up_time += delta
            
        current_state = r.status
        last_time = r.timestamp
        
    # Final segment up to end_date
    final_delta = end_date - last_time
    if final_delta.total_seconds() > 0:
        total_tracked_time += final_delta
        if current_state in up_statuses:
            total_up_time += final_delta
            
    return total_up_time.total_seconds(), total_tracked_time.total_seconds()

def get_report_data(start_date: datetime, end_date: datetime, db: Session):
    # Fetch Data
    nodes = db.query(EurekaNode).all()
    instances = db.query(ServiceInstance).all()
    
    # Preload histories for efficiency
    node_histories = db.query(NodeStatusHistory).filter(NodeStatusHistory.timestamp <= end_date).all()
    service_histories = db.query(ServiceStatusHistory).filter(ServiceStatusHistory.timestamp <= end_date).all()
    
    node_hist_map = {}
    for h in node_histories:
        node_hist_map.setdefault(h.node_id, []).append(h)
        
    svc_hist_map = {}
    for h in service_histories:
        svc_hist_map.setdefault(h.instance_id, []).append(h)
        
    # Compute node uptimes
    node_stats = []
    for node in nodes:
        up_sec, total_sec = calculate_uptime_stats(
            node_hist_map.get(node.id, []), 
            start_date, end_date, ["connected"]
        )
        pct = (up_sec / total_sec * 100) if total_sec > 0 else 0
        node_stats.append({
            "id": node.id,
            "name": node.name,
            "url": node.url,
            "uptime_pct": round(pct, 2),
            "total_tracked_hours": round(total_sec / 3600, 2)
        })
        
    # Compute service uptimes
    service_stats = []
    services_cache = {s.id: s.name for s in db.query(DiscoveredService).all()}
    
    for inst in instances:
        up_sec, total_sec = calculate_uptime_stats(
            svc_hist_map.get(inst.id, []), 
            start_date, end_date, ["UP"]
        )
        pct = (up_sec / total_sec * 100) if total_sec > 0 else 0
        service_stats.append({
            "id": inst.id,
            "service_name": services_cache.get(inst.service_id, "Unknown"),
            "instance_id": inst.instance_id,
            "ip_addr": inst.ip_addr,
            "port": inst.port,
            "uptime_pct": round(pct, 2),
            "total_tracked_hours": round(total_sec / 3600, 2)
        })
        
    return {"nodes": node_stats, "services": service_stats}


def filter_and_sort_services(
    services: list,
    service_name: Optional[str],
    sort_by: str,
    sort_order: str,
) -> list:
    """Filter by service name (case-insensitive substring) and sort."""
    if service_name:
        needle = service_name.strip().lower()
        services = [s for s in services if needle in s["service_name"].lower()]

    valid_sort_fields = {"service_name", "uptime_pct", "total_tracked_hours"}
    field = sort_by if sort_by in valid_sort_fields else "service_name"
    reverse = sort_order.lower() == "desc"
    services = sorted(services, key=lambda s: s[field], reverse=reverse)
    return services

@router.get("/weekly")
async def get_weekly_report(
    days: int = 7,
    service_name: Optional[str] = Query(None, description="Filter services by name (case-insensitive substring)"),
    sort_by: str = Query("service_name", description="Sort field: service_name | uptime_pct | total_tracked_hours"),
    sort_order: str = Query("asc", description="Sort direction: asc | desc"),
    db: Session = Depends(get_db),
):
    end_date = datetime.utcnow()
    start_date = end_date - timedelta(days=days)
    data = get_report_data(start_date, end_date, db)
    # Capture all unique names before filtering (for the frontend dropdown)
    all_service_names = sorted({s["service_name"] for s in data["services"]})
    data["services"] = filter_and_sort_services(
        data["services"], service_name, sort_by, sort_order
    )
    return {
        "start_date": start_date.isoformat(),
        "end_date": end_date.isoformat(),
        "data": data,
        "meta": {"all_service_names": all_service_names},
    }

def format_duration(hours):
    if not hours:
        return "< 1m"
    total_seconds = hours * 3600
    d = int(total_seconds // 86400)
    total_seconds %= 86400
    h = int(total_seconds // 3600)
    total_seconds %= 3600
    m = int(total_seconds // 60)
    
    parts = []
    if d > 0: parts.append(f"{d}d")
    if h > 0: parts.append(f"{h}h")
    if m > 0: parts.append(f"{m}m")
    return " ".join(parts) if parts else "< 1m"

@router.get("/weekly/download")
async def download_weekly_report(
    days: int = 7,
    service_name: Optional[str] = Query(None),
    sort_by: str = Query("service_name"),
    sort_order: str = Query("asc"),
    db: Session = Depends(get_db),
):
    end_date = datetime.utcnow()
    start_date = end_date - timedelta(days=days)
    data = get_report_data(start_date, end_date, db)
    data["services"] = filter_and_sort_services(
        data["services"], service_name, sort_by, sort_order
    )
    
    wb = openpyxl.Workbook()
    
    # --- Nodes Sheet ---
    ws_nodes = wb.active
    ws_nodes.title = "Nodes Uptime"
    headers = ["Node Name", "URL", "Uptime %", "Tracked Time"]
    for col_num, header in enumerate(headers, 1):
        cell = ws_nodes.cell(row=1, column=col_num, value=header)
        cell.font = Font(bold=True)
        cell.fill = PatternFill(start_color="D9E1F2", end_color="D9E1F2", fill_type="solid")
        
    for row_num, node in enumerate(data["nodes"], 2):
        ws_nodes.cell(row=row_num, column=1, value=node["name"])
        ws_nodes.cell(row=row_num, column=2, value=node["url"])
        ws_nodes.cell(row=row_num, column=3, value=f"{node['uptime_pct']}%")
        ws_nodes.cell(row=row_num, column=4, value=format_duration(node["total_tracked_hours"]))
        
    # --- Services Sheet ---
    ws_svcs = wb.create_sheet(title="Services Uptime")
    headers_svc = ["Service Name", "Instance ID", "IP Address", "Port", "Uptime %", "Tracked Time"]
    for col_num, header in enumerate(headers_svc, 1):
        cell = ws_svcs.cell(row=1, column=col_num, value=header)
        cell.font = Font(bold=True)
        cell.fill = PatternFill(start_color="D9E1F2", end_color="D9E1F2", fill_type="solid")
        
    for row_num, svc in enumerate(data["services"], 2):
        ws_svcs.cell(row=row_num, column=1, value=svc["service_name"])
        ws_svcs.cell(row=row_num, column=2, value=svc["instance_id"])
        ws_svcs.cell(row=row_num, column=3, value=svc["ip_addr"])
        ws_svcs.cell(row=row_num, column=4, value=svc["port"])
        ws_svcs.cell(row=row_num, column=5, value=f"{svc['uptime_pct']}%")
        ws_svcs.cell(row=row_num, column=6, value=format_duration(svc["total_tracked_hours"]))
        
    # Adjust column widths
    for ws in [ws_nodes, ws_svcs]:
        for column_cells in ws.columns:
            length = max(len(str(cell.value or "")) for cell in column_cells)
            ws.column_dimensions[openpyxl.utils.get_column_letter(column_cells[0].column)].width = length + 2

    # Save to memory
    stream = io.BytesIO()
    wb.save(stream)
    stream.seek(0)
    
    filename = f"weekly_status_report_{end_date.strftime('%Y%m%d')}.xlsx"
    return StreamingResponse(
        stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )
