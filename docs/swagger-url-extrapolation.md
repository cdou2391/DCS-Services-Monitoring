# Swagger UI URL Extrapolation

## Goal

For every service instance discovered via Eureka, derive and expose a direct link to its Swagger UI page.

**Pattern:**
```
{homePageUrl}swagger-ui/index.html
```

Example (bkiss on IB Eureka):
```
http://10.24.34.130:8080/administration/swagger-ui/index.html
```

---

## Background

Eureka registration data includes a `homePageUrl` field that Spring Boot apps populate with their full base URL, including the servlet context path (e.g. `/administration/`). The Swagger UI is always mounted at `swagger-ui/index.html` relative to that base.

The backend already fetches `homePageUrl` from Eureka in `eureka_client.py` but currently discards it. The sync service reconstructs a plain `http://{ip}:{port}/` URL instead, losing the context path.

---

## Implementation Steps

### 1. DB Model — add `home_page_url` column

**File:** `backend/models/service.py`

Add a nullable `String` column to `ServiceInstance`:

```python
home_page_url = Column(String, nullable=True)
```

A DB migration is needed (Alembic or a manual `ALTER TABLE` on the SQLite file).

---

### 2. Sync Service — persist `homePageUrl`

**File:** `backend/services/sync.py`

In the **create** path (around line 131), set the new field when constructing a new `ServiceInstance`:

```python
home_page_url=inst_data.get("homePageUrl"),
```

In the **update** path (around line 172), keep it in sync:

```python
instance.home_page_url = inst_data.get("homePageUrl")
```

---

### 3. API Response — expose `home_page_url`

**File:** `backend/routers/services.py`

In the instance dict built inside `get_all_services` (around line 47), replace the reconstructed `homePageUrl` with the stored value:

```python
"homePageUrl": inst.home_page_url or f"http://{inst.ip_addr}:{inst.port}/",
```

The fallback ensures backward compatibility for instances synced before this change.

---

### 4. Frontend Type — add `homePageUrl`

**File:** `frontend/src/lib/api.ts`

Add the optional field to `EurekaInstance`:

```typescript
export interface EurekaInstance {
    id: number;
    instanceId: string;
    ipAddr: string;
    port: number;
    status: string;
    homePageUrl?: string;           // ← add this
    lastUpdatedTimestamp?: number;
    registrationTimestamp?: number;
    lastRenewalTimestamp?: number;
}
```

---

### 5. UI — display Swagger link

**File:** `frontend/src/components/dashboard/ServiceStatusCard.tsx`

Derive the Swagger URL from `homePageUrl` for each instance and show a small external-link icon next to the IP:port row. Only render it when `homePageUrl` is present.

```tsx
const swaggerUrl = inst.homePageUrl
    ? inst.homePageUrl.replace(/\/$/, '') + '/swagger-ui/index.html'
    : null;

// Inside the instance row JSX, after the IP:port span:
{swaggerUrl && (
    <a
        href={swaggerUrl}
        target="_blank"
        rel="noopener noreferrer"
        title="Open Swagger UI"
        onClick={e => e.stopPropagation()}
        style={{ color: 'var(--text-muted)', flexShrink: 0 }}
    >
        <i className="fa-solid fa-arrow-up-right-from-square" style={{ fontSize: '10px' }} />
    </a>
)}
```

The `e.stopPropagation()` prevents the instance detail modal from opening when clicking the Swagger link.

---

## Notes

- Services that register without a context path (i.e. `homePageUrl` is just `http://{ip}:{port}/`) will produce a valid Swagger link at `http://{ip}:{port}/swagger-ui/index.html`, which is correct for services with no context path.
- Services that don't expose Swagger at all will have a broken link — this is acceptable since there is no way to know without probing.
- Existing instances in the DB will have `home_page_url = NULL` until the next sync cycle populates it.
