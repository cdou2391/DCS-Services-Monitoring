from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import asyncio
import logging

from .database import engine, Base, run_schema_migrations


def _configure_ldap_request_logging() -> None:
    """Ensure LDAP HTTP client logs (INFO) appear under uvicorn without raising root log level."""
    fmt = logging.Formatter("%(levelname)s [%(name)s] %(message)s")
    for name in (
        "backend.services.auth_service",
        "backend.services.ldap_user_info_service",
    ):
        lg = logging.getLogger(name)
        if lg.handlers:
            continue
        lg.setLevel(logging.INFO)
        h = logging.StreamHandler()
        h.setLevel(logging.INFO)
        h.setFormatter(fmt)
        lg.addHandler(h)
        lg.propagate = False


_configure_ldap_request_logging()
from .routers import nodes, services, settings, health, reports
from .services.sync import sync_eureka_services
from .models import node, service, smtp_config, user  # noqa: F401 - register models for create_all

# Create database tables
Base.metadata.create_all(bind=engine)
run_schema_migrations()

app = FastAPI(title="Eureka Monitoring API")

# Setup CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # In production, replace with frontend URL
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(nodes.router)
app.include_router(services.router)
app.include_router(settings.router)
app.include_router(health.router)
app.include_router(reports.router)
from .routers import auth, users
app.include_router(auth.router)
app.include_router(users.router)

from .config import APP_NAME, APP_ENV

# ... (rest of the imports)

@app.get("/")
def root():
    return {
        "app_name": APP_NAME,
        "environment": APP_ENV,
        "message": f"{APP_NAME} API is running in {APP_ENV} mode"
    }

@app.on_event("startup")
async def startup_event():
    asyncio.create_task(sync_eureka_services())
