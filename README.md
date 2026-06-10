# DCS Services Monitoring

A centralized monitoring dashboard for Spring Cloud Eureka service registries. Provides real-time visibility into the health and availability of registered microservices across multiple Eureka nodes (e.g. PDC and DR environments), with historical uptime tracking, automated alerting, and Excel reporting.

---

## Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Prerequisites](#prerequisites)
- [Getting Started](#getting-started)
  - [Environment Variables](#environment-variables)
  - [Configuration File](#configuration-file)
  - [Running with Docker Compose](#running-with-docker-compose)
  - [Running Locally (Development)](#running-locally-development)
- [Project Structure](#project-structure)
- [API Reference](#api-reference)
- [Authentication](#authentication)
- [Database](#database)
- [Alerting](#alerting)
- [Reporting](#reporting)
- [User Management](#user-management)
- [Security Considerations](#security-considerations)

---

## Overview

DCS Services Monitoring continuously polls registered Eureka nodes every 10 seconds, persists service and node status history, and surfaces actionable insights through a web dashboard. When a node goes offline or a service instance changes state, the system triggers an email alert (with a 15-minute per-entity cooldown to prevent alert storms).

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        Browser                              │
│                  Next.js Frontend :3000                     │
└────────────────────────┬────────────────────────────────────┘
                         │ REST / Bearer JWT
┌────────────────────────▼────────────────────────────────────┐
│                  FastAPI Backend :8005                       │
│                                                             │
│  ┌─────────────────┐   ┌──────────────────────────────┐    │
│  │  Routers        │   │  Background Sync Loop (10s)  │    │
│  │  /api/nodes     │   │  eureka_client → sync.py     │    │
│  │  /api/services  │   │  status history + alerts     │    │
│  │  /api/reports   │   └──────────────────────────────┘    │
│  │  /auth          │                                        │
│  │  /api/users     │   ┌──────────────────────────────┐    │
│  │  /api/settings  │   │  LDAP Service (external)     │    │
│  └─────────────────┘   │  POST /auth/login            │    │
│                        │  GET  /users/info            │    │
│  ┌─────────────────┐   └──────────────────────────────┘    │
│  │  SQLite / PG    │                                        │
│  │  (persistent)   │                                        │
│  └─────────────────┘                                        │
└─────────────────────────────────────────────────────────────┘
                         │ HTTP
┌────────────────────────▼────────────────────────────────────┐
│              Eureka Nodes (1..N)                             │
│         GET /eureka/apps  •  HTML uptime scrape             │
└─────────────────────────────────────────────────────────────┘
```

---

## Features

| Feature | Description |
|---|---|
| **Multi-node monitoring** | Track any number of Eureka nodes (PDC, DR, etc.) simultaneously |
| **10-second sync** | Background polling loop keeps service state current |
| **Status history** | Full audit trail of every node and instance state transition |
| **Outage tracking** | Dedicated outages view with transition timeline and analytics |
| **Email alerting** | SMTP-based alerts for node/service down events; 15-minute cooldown per entity |
| **Uptime reports** | Configurable date-range uptime percentages with Excel (`.xlsx`) export |
| **LDAP authentication** | Credentials verified against your existing LDAP HTTP service |
| **Role-based access** | `admin` and standard user roles enforced on all API routes |
| **User management** | Admin UI to create, enable/disable, and manage local user accounts |
| **SMTP configuration** | In-app SMTP settings with live connection test and test-email delivery |

---

## Tech Stack

### Backend
| Dependency | Version | Purpose |
|---|---|---|
| Python | 3.12 | Runtime |
| FastAPI | 0.115 | REST API framework |
| SQLAlchemy | 2.0 | ORM |
| Uvicorn | 0.34 | ASGI server |
| httpx | 0.28 | Async HTTP client (Eureka + LDAP) |
| BeautifulSoup4 | 4.12 | Eureka HTML uptime scraping |
| PyJWT | 2.8 | JWT creation and verification |
| openpyxl | 3.1 | Excel report generation |
| psycopg2-binary | 2.9 | PostgreSQL driver |
| python-dotenv | 1.0 | `.env` loading |

### Frontend
| Dependency | Version | Purpose |
|---|---|---|
| Next.js | 15.1 | React framework (App Router) |
| React | 19 | UI library |
| TypeScript | 5 | Type safety |
| xlsx | 0.18 | Client-side spreadsheet utilities |

### Infrastructure
| Component | Details |
|---|---|
| Container runtime | Docker + Docker Compose |
| Network | Bridge `172.24.0.0/24` |
| Persistence | Named Docker volume `backend_data` |

---

## Prerequisites

- **Docker** ≥ 24 and **Docker Compose** ≥ 2.20 (for containerized deployment)
- **Python** ≥ 3.12 and **Node.js** ≥ 20 (for local development only)
- Access to your LDAP HTTP service endpoint
- Outbound SMTP access for alert emails

---

## Getting Started

### Environment Variables

Copy the template below to `backend/.env` and fill in all values. **This file must never be committed to version control.**

```dotenv
# ── Secrets ───────────────────────────────────────────────────────────────────
JWT_SECRET=<minimum-32-char-random-string>
API_KEY=<your-ldap-service-api-key>

# ── Database (leave blank to use SQLite) ──────────────────────────────────────
# DATABASE_URL=postgresql://user:password@host:5432/dbname
# DB_PASSWORD=<password>      # Used when config.toml defines other DB fields
```

| Variable | Required | Description |
|---|---|---|
| `JWT_SECRET` | Yes | Secret used to sign and verify JWT tokens. Use a cryptographically random value of at least 32 characters. |
| `API_KEY` | Yes | API key sent as `X-API-Key` header to the LDAP service. |
| `DATABASE_URL` | No | Full connection string. Overrides all `config.toml` database fields. Defaults to SQLite if absent. |
| `DB_PASSWORD` | No | Database password when host is set in `config.toml`. |

### Configuration File

Non-secret settings live in [`backend/config.toml`](backend/config.toml), which is safe to commit.

```toml
[app]
name = "DCS Services Monitoring"
env  = "production"           # "dev" | "production"

[database]
host    = "db-host"
name    = "eureka_db"
user    = "db_user"
port    = 5432
timeout = 10                  # seconds

[auth]
jwt_algorithm      = "HS256"
jwt_expire_minutes = 86400    # 24 hours

[ldap]
base_url        = "http://ldap-service-host:8003"
login_path      = "/auth/login"
user_info_path  = "/users/info"
```

**Config priority (high → low):** environment variable → `config.toml` → built-in default.

### Running with Docker Compose

```bash
# 1. Create and populate backend/.env (see above)
# 2. Build and start all services
docker compose up --build -d

# View logs
docker compose logs -f

# Stop
docker compose down
```

| Service | URL |
|---|---|
| Frontend | http://localhost:3000 |
| Backend API | http://localhost:8005 |
| API Docs (Swagger) | http://localhost:8005/docs |

### Running Locally (Development)

**Backend**

```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn backend.main:app --reload --port 8005
```

**Frontend**

```bash
cd frontend
npm install
npm run dev                       # Starts on http://localhost:3000
```

---

## Project Structure

```
.
├── backend/
│   ├── config.py               # Config loader (env + TOML)
│   ├── config.toml             # Non-secret runtime config
│   ├── database.py             # SQLAlchemy engine + session
│   ├── main.py                 # FastAPI app, middleware, startup
│   ├── deps/
│   │   └── security.py         # JWT bearer dependency, role guards
│   ├── models/                 # SQLAlchemy ORM models
│   │   ├── node.py             # EurekaNode, NodeStatusHistory
│   │   ├── service.py          # DiscoveredService, ServiceInstance, ServiceStatusHistory
│   │   ├── smtp_config.py      # SmtpConfig
│   │   └── user.py             # User
│   ├── repositories/
│   │   └── user_repository.py  # User data-access layer
│   ├── routers/                # FastAPI route handlers
│   │   ├── auth.py             # POST /auth/login, GET /auth/me
│   │   ├── nodes.py            # CRUD /api/nodes
│   │   ├── services.py         # GET /api/services
│   │   ├── reports.py          # GET /api/reports/weekly[/download]
│   │   ├── settings.py         # SMTP config endpoints
│   │   ├── health.py           # GET /api/health
│   │   └── users.py            # User management
│   ├── schemas/                # Pydantic request/response schemas
│   ├── services/
│   │   ├── auth_service.py     # JWT creation, LDAP credential verification
│   │   ├── eureka_client.py    # Async Eureka HTTP client
│   │   ├── notification.py     # SMTP alert delivery
│   │   ├── sync.py             # Background sync loop
│   │   ├── user_service.py     # User business logic
│   │   ├── ldap_user_info_service.py
│   │   └── ldap_response_parser.py
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── app/                # Next.js App Router pages
│   │   │   ├── page.tsx        # Dashboard
│   │   │   ├── login/
│   │   │   ├── nodes/
│   │   │   ├── outages/
│   │   │   ├── reports/
│   │   │   ├── settings/
│   │   │   └── users/
│   │   ├── components/
│   │   │   ├── AuthProvider.tsx
│   │   │   ├── ClientLayout.tsx
│   │   │   └── dashboard/      # KPI row, service cards, alerts panel, etc.
│   │   └── lib/
│   │       ├── api.ts          # Typed API client
│   │       ├── outageAnalytics.ts
│   │       └── serviceHealth.ts
│   ├── Dockerfile
│   └── package.json
├── docker-compose.yml
└── manage.sh
```

---

## API Reference

All endpoints under `/api/*` require a `Bearer` JWT in the `Authorization` header. Interactive API documentation is available at `/docs` (Swagger UI) and `/redoc`.

### Authentication

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/auth/login` | None | Authenticate and receive a JWT |
| `GET` | `/auth/me` | Required | Return claims for the current token |

### Nodes

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/nodes` | List all Eureka nodes |
| `POST` | `/api/nodes` | Register a new node |
| `GET` | `/api/nodes/{id}` | Get a specific node |
| `PUT` | `/api/nodes/{id}` | Update node properties (name, URL, enabled) |
| `DELETE` | `/api/nodes/{id}` | Remove a node |

### Services

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/services` | List all discovered services and their instances |

### Reports

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/reports/weekly` | Uptime statistics for a configurable time window (JSON) |
| `GET` | `/api/reports/weekly/download` | Download report as a formatted `.xlsx` file |

Query parameters for both report endpoints:

| Parameter | Default | Description |
|---|---|---|
| `days` | `7` | Number of days to include in the report |
| `service_name` | — | Case-insensitive substring filter on service name |
| `sort_by` | `service_name` | `service_name` \| `uptime_pct` \| `total_tracked_hours` |
| `sort_order` | `asc` | `asc` \| `desc` |

### Settings

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/settings/smtp` | Retrieve SMTP configuration |
| `PUT` | `/api/settings/smtp` | Save SMTP configuration |
| `POST` | `/api/settings/smtp/test-connection` | Test SMTP connectivity without sending an email |
| `POST` | `/api/settings/smtp/test-email` | Send a live test email to verify end-to-end delivery |

---

## Authentication

Authentication is delegated to an external LDAP HTTP service. The flow is:

1. The client submits credentials to `POST /auth/login`.
2. The backend verifies the user exists and is active in the local database.
3. A `POST` request is sent to `LDAP_BASE_URL/auth/login` with the credentials and `X-API-Key` header.
4. On success, a signed JWT is issued containing `sub` (username), `role`, `fullname`, and `email` claims.
5. All subsequent API calls include the JWT as `Authorization: Bearer <token>`.

**Token expiry** defaults to 24 hours and is configurable via `jwt_expire_minutes` in `config.toml`.

**Roles**

| Role | Access |
|---|---|
| `admin` | Full access including user management and SMTP configuration |
| _(other)_ | Read-only access to monitoring data and reports |

---

## Database

The application defaults to an embedded **SQLite** database (`backend/eureka_monitor.db`). For production deployments, configure a **PostgreSQL** database via `DATABASE_URL` or the `[database]` section of `config.toml`.

### Core Tables

| Table | Description |
|---|---|
| `eureka_nodes` | Registered Eureka node definitions (URL, location, enabled flag) |
| `node_status_history` | Time-series log of node connectivity changes |
| `discovered_services` | Unique service names discovered across all nodes |
| `service_instances` | Individual service instance registrations (per node) |
| `service_status_history` | Time-series log of instance status transitions |
| `smtp_config` | Single-row SMTP configuration |
| `users` | Local user accounts (username, role, active flag) |

Schema migrations run automatically on startup via `run_schema_migrations()`.

---

## Alerting

Email notifications fire when:
- A Eureka **node** transitions away from `connected` status.
- A **service instance** transitions to any status other than `UP` (including `INACTIVE` when it disappears from Eureka).

A **15-minute cooldown** per entity prevents notification floods during sustained outages. Alerts resume after the cooldown window if the entity remains in a degraded state.

SMTP settings are managed in the Settings page and stored in the database. A test-connection check and live test-email function are available before enabling alerts.

---

## Reporting

The Reports page generates uptime statistics for any configurable time window:

- **Uptime %** — time the node was `connected` (or instance was `UP`) divided by total tracked time.
- **Tracked hours** — actual observation window, anchored to the first recorded status event.
- **Excel export** — two-sheet `.xlsx` workbook: *Nodes Uptime* and *Services Uptime*, with auto-sized columns.

---

## User Management

User accounts are maintained in the local database. Passwords are never stored — authentication is always delegated to the LDAP service. Admins can:

- Create new user accounts (username + role).
- Enable or disable existing accounts.
- View all registered users.

New users cannot log in until their account exists in the local database **and** their credentials are valid in the LDAP system.

---

## Security Considerations

- **`.env` must never be committed.** It is listed in `.gitignore`. Rotate `JWT_SECRET` and `API_KEY` immediately if exposed.
- **CORS** is currently configured to allow all origins (`*`). Before going to production, restrict `allow_origins` in `backend/main.py` to the exact frontend URL.
- **HTTPS** is not terminated by the application. Deploy behind a reverse proxy (e.g. Nginx, Traefik) that handles TLS.
- **JWT expiry** is set to 24 hours by default. Reduce `jwt_expire_minutes` for higher-security environments.
- **Database credentials** — use a dedicated database user with minimum required privileges. Never use a superuser account.
- **LDAP API key** — store in `.env` only. The key is transmitted as an `X-API-Key` header to the LDAP service; ensure that connection is over a private network or TLS.
