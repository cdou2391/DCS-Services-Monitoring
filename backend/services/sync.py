import asyncio
from typing import Optional
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from datetime import datetime, timezone, timedelta

from ..database import SessionLocal

# Cooldown: don't re-notify for same alert within 15 minutes
_NOTIFICATION_COOLDOWN = timedelta(minutes=15)
_last_notification: dict[str, datetime] = {}

# Set to True once every instance has at least one history record
_bootstrap_done = False


def _ms_to_datetime(ms):
    """Convert Eureka epoch milliseconds to UTC datetime."""
    if ms is None:
        return None
    try:
        return datetime.fromtimestamp(int(ms) / 1000, tz=timezone.utc)
    except (ValueError, TypeError, OSError):
        return None
from ..models.node import EurekaNode, NodeStatusHistory
from ..models.service import DiscoveredService, ServiceInstance, ServiceStatusHistory
from .eureka_client import fetch_all_nodes_apps
from .notification import send_notification_email, format_alert_email

async def sync_eureka_services():
    while True:
        try:
            db: Session = SessionLocal()
            nodes = db.query(EurekaNode).filter(EurekaNode.is_enabled == True).all()
            
            if not nodes:
                db.close()
                await asyncio.sleep(10)
                continue
            
            # Global Bootstrap: Ensure all instances and nodes have at least one history record.
            # Skipped once all instances are bootstrapped (flag stays True for the process lifetime).
            global _bootstrap_done
            if not _bootstrap_done:
                instances_without_history = db.query(ServiceInstance).outerjoin(ServiceStatusHistory).filter(ServiceStatusHistory.id == None).all()
                if instances_without_history:
                    for inst in instances_without_history:
                        status_to_record = inst.status if inst.is_active else "INACTIVE"
                        db.add(ServiceStatusHistory(instance_id=inst.id, status=status_to_record, timestamp=datetime.utcnow()))
                        
                nodes_without_history = db.query(EurekaNode).outerjoin(NodeStatusHistory).filter(NodeStatusHistory.id == None).all()
                if nodes_without_history:
                    for node in nodes_without_history:
                        db.add(NodeStatusHistory(node_id=node.id, status=node.status, timestamp=datetime.utcnow()))
                
                if instances_without_history or nodes_without_history:
                    db.commit()
                else:
                    _bootstrap_done = True
                
            results = await fetch_all_nodes_apps(nodes)

            # Bulk-fetch the set of instance IDs that already have history — one query, no per-instance lookups
            all_instance_ids = [inst.id for inst in db.query(ServiceInstance.id).all()]
            instances_with_history: set = set()
            if all_instance_ids:
                instances_with_history = {
                    row[0] for row in
                    db.query(ServiceStatusHistory.instance_id)
                    .filter(ServiceStatusHistory.instance_id.in_(all_instance_ids))
                    .distinct()
                    .all()
                }
            
            now = datetime.utcnow()
            
            # Keep track of instance IDs seen in this sync cycle, keyed by node_id
            seen_instances_per_node = {} # {node_id: set(instance_ids)}
            successfully_processed_node_ids = set()
            
            for node_data in results:
                node_id = node_data["node_id"]
                seen_instances_per_node[node_id] = set()

                # Update node status in DB
                db_node = db.query(EurekaNode).filter(EurekaNode.id == node_id).first()
                if db_node:
                    prev_status = db_node.status
                    db_node.status = node_data["status"]
                    db_node.uptime = node_data.get("uptime")
                    db_node.last_error = node_data.get("error")
                    
                    if prev_status != node_data["status"]:
                        db.add(NodeStatusHistory(node_id=node_id, status=node_data["status"], timestamp=now))
                        
                    # Notify when node goes down (was connected, now not)
                    if prev_status == "connected" and node_data["status"] != "connected":
                        _try_send_node_alert(db, db_node, node_data["status"], node_data.get("error"))
                
                if node_data["status"] != "connected":
                    continue
                
                successfully_processed_node_ids.add(node_id)
                    
                for app_data in node_data.get("apps", []):
                    app_name = app_data.get("name")
                    if not app_name: continue
                    
                    # Ensure Service exists
                    service = db.query(DiscoveredService).filter(DiscoveredService.name == app_name).first()
                    if not service:
                        service = DiscoveredService(name=app_name, first_seen=now, last_seen=now)
                        db.add(service)
                        db.commit()
                        db.refresh(service)
                    else:
                        service.last_seen = now
                    
                    for inst_data in app_data.get("instances", []):
                        inst_id = inst_data.get("instanceId")
                        if not inst_id: continue
                        
                        seen_instances_per_node[node_id].add(inst_id)
                        
                        # Find instance specific to THIS node
                        instance = db.query(ServiceInstance).filter(
                            ServiceInstance.instance_id == inst_id,
                            ServiceInstance.node_id == node_id
                        ).first()

                        if not instance:
                            instance = ServiceInstance(
                                service_id=service.id,
                                instance_id=inst_id,
                                node_id=node_id,
                                host_name=inst_data.get("hostName"),
                                ip_addr=inst_data.get("ipAddr"),
                                port=inst_data.get("port"),
                                status=inst_data.get("status"),
                                home_page_url=inst_data.get("homePageUrl"),
                                health_check_url=inst_data.get("healthCheckUrl"),
                                registration_timestamp=_ms_to_datetime(inst_data.get("registrationTimestamp")),
                                last_renewal_timestamp=_ms_to_datetime(inst_data.get("lastRenewalTimestamp")),
                                is_active=True,
                                first_seen=now,
                                last_seen=now
                            )
                            db.add(instance)
                            db.flush() # To get the ID
                            
                            # Record initial status
                            db.add(ServiceStatusHistory(instance_id=instance.id, status=instance.status, timestamp=now))
                            if instance.status and instance.status not in ("UP",):
                                _try_send_service_alert(db, service, instance, db_node, instance.status)
                        else:
                            new_status = inst_data.get("status")
                            was_inactive = not instance.is_active
                            
                            # Use pre-fetched set — no extra DB query per instance
                            has_history = instance.id in instances_with_history
                            
                            if not has_history:
                                # Bootstrap history if missing
                                db.add(ServiceStatusHistory(instance_id=instance.id, status=new_status, timestamp=now))
                                instances_with_history.add(instance.id)  # Update set so new instances aren't double-bootstrapped
                                if new_status and new_status not in ("UP",):
                                    _try_send_service_alert(db, service, instance, db_node, new_status)
                            elif instance.status != new_status or was_inactive:
                                # Record transition
                                db.add(ServiceStatusHistory(instance_id=instance.id, status=new_status, timestamp=now))
                                if new_status and new_status not in ("UP",):
                                    _try_send_service_alert(db, service, instance, db_node, new_status)
                                
                            instance.status = new_status
                            instance.home_page_url = inst_data.get("homePageUrl")
                            instance.health_check_url = inst_data.get("healthCheckUrl")
                            instance.last_renewal_timestamp = _ms_to_datetime(inst_data.get("lastRenewalTimestamp"))
                            instance.last_seen = now
                            instance.is_active = True
                            
            # Mark instances not seen in THIS cycle for successfully processed nodes as inactive
            # This ensures if Node A is down, we don't accidentally deactivate instances belonging to Node B.
            if successfully_processed_node_ids:
                stale_instances = db.query(ServiceInstance).filter(
                    ServiceInstance.is_active == True,
                    ServiceInstance.node_id.in_(list(successfully_processed_node_ids))
                ).all()
                
                for inst in stale_instances:
                    if inst.instance_id not in seen_instances_per_node.get(inst.node_id, set()):
                        inst.is_active = False
                        # Record that it's now inactive
                        db.add(ServiceStatusHistory(instance_id=inst.id, status="INACTIVE", timestamp=now))
                        svc = db.query(DiscoveredService).filter(DiscoveredService.id == inst.service_id).first()
                        node = db.query(EurekaNode).filter(EurekaNode.id == inst.node_id).first()
                        _try_send_service_alert(db, svc, inst, node, "INACTIVE")
                                    
            db.commit()
            db.close()
            
        except IntegrityError as e:
            try:
                db.rollback()
                db.close()
            except Exception:
                pass
            print(f"Eureka sync: duplicate instance (race condition), will retry next cycle: {e}")
        except Exception as e:
            try:
                db.rollback()
                db.close()
            except Exception:
                pass
            print(f"Error executing Eureka sync: {e}")
            
        await asyncio.sleep(10)


def _try_send_node_alert(db: Session, node: EurekaNode, status: str, error: Optional[str]):
    """Send notification when a node goes down (with cooldown)."""
    key = f"node:{node.id}"
    if _last_notification.get(key) and datetime.utcnow() - _last_notification[key] < _NOTIFICATION_COOLDOWN:
        return
    subject, body = format_alert_email(
        "Node Down",
        node.name,
        status,
        details=error,
    )
    ok, _ = send_notification_email(db, subject, body)
    if ok:
        _last_notification[key] = datetime.utcnow()


def _try_send_service_alert(db: Session, service, instance, node, status: str):
    """Send notification when a service/instance goes down (with cooldown)."""
    if not service:
        return
    node_name = node.name if node else "Unknown"
    key = f"service:{instance.id}"
    if _last_notification.get(key) and datetime.utcnow() - _last_notification[key] < _NOTIFICATION_COOLDOWN:
        return
    subject, body = format_alert_email(
        "Service Down",
        f"{service.name} ({instance.ip_addr}:{instance.port})",
        status,
        node_name=node_name,
    )
    ok, _ = send_notification_email(db, subject, body)
    if ok:
        _last_notification[key] = datetime.utcnow()
