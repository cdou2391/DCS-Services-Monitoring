from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy import or_, tuple_
from typing import List, Dict, Any, Optional
import httpx
import asyncio


def _swagger_url_from_health_check(health_check_url: Optional[str]) -> Optional[str]:
    if not health_check_url:
        return None
    idx = health_check_url.find('/actuator/')
    if idx == -1:
        return None
    return health_check_url[:idx] + '/swagger-ui/index.html'

from ..database import get_db
from ..models.node import EurekaNode as NodeModel
from ..models.service import DiscoveredService, ServiceInstance, ServiceStatusHistory
from ..deps.security import verify_jwt

router = APIRouter(
    prefix="/api/services",
    tags=["services"],
    dependencies=[Depends(verify_jwt)]
)

@router.get("/", response_model=List[Dict[str, Any]])
async def get_all_services(include_inactive: bool = False, db: Session = Depends(get_db)):
    nodes = db.query(NodeModel).filter(NodeModel.is_enabled == True).all()
    if not nodes:
        return []

    node_ids = [n.id for n in nodes]
    node_map = {n.id: n for n in nodes}

    # Single join query: fetch only instances belonging to enabled nodes
    query = (
        db.query(ServiceInstance, DiscoveredService.name)
        .join(DiscoveredService, ServiceInstance.service_id == DiscoveredService.id)
        .filter(ServiceInstance.node_id.in_(node_ids))
    )
    
    # Filter by activity if requested
    if not include_inactive:
        query = query.filter(ServiceInstance.is_active == True)
        
    rows = query.all()

    # Group results by node in Python (no extra DB queries)
    node_apps: Dict[int, Dict[str, Any]] = {nid: {} for nid in node_ids}
    for inst, app_name in rows:
        apps = node_apps[inst.node_id]
        if app_name not in apps:
            apps[app_name] = {"name": app_name, "instances": []}
        apps[app_name]["instances"].append({
            "id": inst.id,
            "instanceId": inst.instance_id,
            "hostName": inst.host_name,
            "ipAddr": inst.ip_addr,
            "status": inst.status if inst.is_active else "OUT_OF_SERVICE",
            "port": inst.port,
            "securePort": None,
            "homePageUrl": inst.home_page_url or f"http://{inst.ip_addr}:{inst.port}/",
            "healthCheckUrl": f"http://{inst.ip_addr}:{inst.port}/health",
            "swaggerUrl": _swagger_url_from_health_check(inst.health_check_url),
            "lastUpdatedTimestamp": int(inst.last_seen.timestamp() * 1000) if inst.last_seen else None,
            "registrationTimestamp": inst.registration_timestamp.isoformat() + "Z" if inst.registration_timestamp else None,
            "lastRenewalTimestamp": inst.last_renewal_timestamp.isoformat() + "Z" if inst.last_renewal_timestamp else None
        })

    results = []
    for node in nodes:
        results.append({
            "node_id": node.id,
            "node_name": node.name,
            "node_location": node.location,
            "url": node.url,
            "status": node.status,
            "error": node.last_error,
            "apps": list(node_apps[node.id].values()),
            "uptime": node.uptime
        })

    return results

@router.get("/instance/{instance_id}/swagger-probe")
async def probe_swagger(instance_id: int, db: Session = Depends(get_db)):
    instance = db.query(ServiceInstance).filter(ServiceInstance.id == instance_id).first()
    if not instance:
        return {"swagger_url": None, "reachable": False, "title": None, "version": None, "description": None, "endpoint_count": None, "tags": []}

    swagger_url = _swagger_url_from_health_check(instance.health_check_url)
    if not swagger_url:
        return {"swagger_url": None, "reachable": False, "title": None, "version": None, "description": None, "endpoint_count": None, "tags": []}

    api_docs_url = swagger_url.replace('/swagger-ui/index.html', '/v3/api-docs')

    title = version = description = endpoint_count = None
    tags: list = []

    try:
        async with httpx.AsyncClient(timeout=4.0) as client:
            res = await client.get(api_docs_url)
            if res.status_code == 200:
                data = res.json()
                info = data.get("info", {})
                title = info.get("title")
                version = info.get("version")
                description = info.get("description")
                endpoint_count = len(data.get("paths", {}))
                tags = [t.get("name") for t in data.get("tags", []) if t.get("name")]
                return {"swagger_url": swagger_url, "reachable": True, "title": title, "version": version, "description": description, "endpoint_count": endpoint_count, "tags": tags}
    except Exception:
        pass

    return {"swagger_url": swagger_url, "reachable": False, "title": None, "version": None, "description": None, "endpoint_count": None, "tags": []}


@router.get("/instance-details")
async def get_instance_details(ip: str, port: int):
    base_url = f"http://{ip}:{port}"
    health_url = f"{base_url}/actuator/health"
    info_url = f"{base_url}/actuator/info"
    
    health_data = None
    info_data = None
    
    async with httpx.AsyncClient(timeout=3.0) as client:
        # Fetch both concurrently
        try:
            health_req = client.get(health_url)
            info_req = client.get(info_url)
            health_res, info_res = await asyncio.gather(health_req, info_req, return_exceptions=True)
            
            if not isinstance(health_res, Exception) and health_res.status_code == 200:
                health_data = health_res.json()
                
            if not isinstance(info_res, Exception) and info_res.status_code == 200:
                info_data = info_res.json()
                
        except Exception as e:
            # We fail silently and return whatever partial data we got
            pass
            
    return {
        "health": health_data,
        "info": info_data
    }

@router.get("/instance/{instance_id}/history", response_model=List[Dict[str, Any]])
async def get_instance_history(instance_id: int, db: Session = Depends(get_db)):
    history = db.query(ServiceStatusHistory)\
        .filter(ServiceStatusHistory.instance_id == instance_id)\
        .order_by(ServiceStatusHistory.timestamp.desc())\
        .limit(50)\
        .all()
    
    return [
        {
            "id": h.id,
            "status": h.status,
            "timestamp": h.timestamp.isoformat() + "Z"
        } for h in history
    ]

@router.get("/history")
async def get_global_history(page: int = 1, limit: int = 15, search: Optional[str] = None, db: Session = Depends(get_db)):
    offset = (page - 1) * limit

    # Fetch one extra row to determine if more pages exist, avoiding a separate COUNT query
    query = db.query(ServiceStatusHistory, ServiceInstance, DiscoveredService, NodeModel)\
        .join(ServiceInstance, ServiceStatusHistory.instance_id == ServiceInstance.id)\
        .join(DiscoveredService, ServiceInstance.service_id == DiscoveredService.id)\
        .outerjoin(NodeModel, ServiceInstance.node_id == NodeModel.id)

    if search:
        search_filter = f"%{search}%"
        query = query.filter(
            or_(
                DiscoveredService.name.ilike(search_filter),
                NodeModel.name.ilike(search_filter),
                ServiceStatusHistory.status.ilike(search_filter)
            )
        )

    # Single pass: fetch limit+1 rows to detect if there is a next page
    history = query.order_by(ServiceStatusHistory.timestamp.desc())\
        .offset(offset)\
        .limit(limit + 1)\
        .all()

    has_more = len(history) > limit
    page_items = history[:limit]

    return {
        "items": [
            {
                "id": h[0].id,
                "status": h[0].status,
                "timestamp": h[0].timestamp.isoformat() + "Z",
                "appName": h[2].name,
                "instanceId": h[1].instance_id,
                "nodeName": h[3].name if h[3] else "Unknown",
                "ipAddr": h[1].ip_addr,
                "port": h[1].port
            } for h in page_items
        ],
        "total": offset + len(page_items) + (1 if has_more else 0),
        "page": page,
        "limit": limit
    }
