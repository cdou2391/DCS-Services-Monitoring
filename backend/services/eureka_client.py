import httpx
import asyncio
from typing import List, Dict, Any
from bs4 import BeautifulSoup

async def fetch_eureka_apps(url: str, is_enabled: bool, node_id: int, node_name: str) -> Dict[str, Any]:
    if not is_enabled:
        return {"node_id": node_id, "node_name": node_name, "url": url, "status": "disabled", "error": None, "apps": []}
    
    eureka_apps_url = f"{url.rstrip('/')}/eureka/apps"
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            # Fetch JSON API
            response = await client.get(eureka_apps_url, headers={"Accept": "application/json"})
            response.raise_for_status()
            data = response.json()

            # Scrape HTML page for uptime
            uptime = "Unknown"
            try:
                html_response = await client.get(url.rstrip('/'))
                html_response.raise_for_status()
                soup = BeautifulSoup(html_response.text, 'html.parser')
                # The uptime usually is in a table on the Eureka dashboard next to "Uptime"
                uptime_td = soup.find('td', text='Uptime')
                if uptime_td:
                    uptime_value_td = uptime_td.find_next_sibling('td')
                    if uptime_value_td:
                        uptime = uptime_value_td.text.strip()
            except Exception as exc:
                print(f"Failed to fetch uptime for {url}: {exc}")
            
            apps = []
            if "applications" in data and "application" in data["applications"]:
                app_list = data["applications"]["application"]
                # Normalize, sometimes it might be just one object instead of a list
                if isinstance(app_list, dict):
                    app_list = [app_list]
                
                for app in app_list:
                    instances = []
                    app_instances = app.get("instance", [])
                    if isinstance(app_instances, dict):
                        app_instances = [app_instances]
                        
                    for inst in app_instances:
                        instances.append({
                            "instanceId": inst.get("instanceId"),
                            "hostName": inst.get("hostName"),
                            "ipAddr": inst.get("ipAddr"),
                            "status": inst.get("status"),
                            "port": inst.get("port", {}).get("$"),
                            "securePort": inst.get("securePort", {}).get("$"),
                            "homePageUrl": inst.get("homePageUrl"),
                            "healthCheckUrl": inst.get("healthCheckUrl"),
                            "lastUpdatedTimestamp": inst.get("lastUpdatedTimestamp"),
                            "registrationTimestamp": inst.get("leaseInfo", {}).get("registrationTimestamp"),
                            "lastRenewalTimestamp": inst.get("leaseInfo", {}).get("lastRenewalTimestamp")
                        })
                    
                    apps.append({
                        "name": app.get("name"),
                        "instances": instances
                    })
            
            return {"node_id": node_id, "node_name": node_name, "url": url, "status": "connected", "error": None, "apps": apps, "uptime": uptime}
    except Exception as e:
        return {"node_id": node_id, "node_name": node_name, "url": url, "status": "error", "error": str(e), "apps": [], "uptime": "Unknown"}

async def fetch_all_nodes_apps(nodes) -> List[Dict[str, Any]]:
    tasks = []
    for node in nodes:
        tasks.append(fetch_eureka_apps(node.url, node.is_enabled, node.id, node.name))
        
    results = await asyncio.gather(*tasks)
    return results
