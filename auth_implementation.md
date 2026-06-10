# Auth & User Management Implementation Guide

This guide details the exact architecture, models, and steps used in the Biller Gateway system to handle authentication and user management. This implementation relies on external LDAP integration instead of local password hashing, using stateless JSON Web Tokens (JWT) for subsequent authorization.

## Overview

The authentication stack relies on:
- **FastAPI**: Provides robust routing, dependency injection (for auth checks), and OpenAPI auto-generation.
- **SQLAlchemy (Async)**: Manages database interactions for user records.
- **PyJWT**: Handles stateless token creation and validation.
- **HTTPX**: Used for asynchronous outbound integration with an external LDAP service.
- **External Authenticator**: Passwords are **not** stored or validated locally. Every login forwards the `username` and `password` to an external `ldap_login_url` (e.g., `http://10.102.33.70:8003/auth/login`).

---

## 1. Core Data Models

### User Model (`app/db/models/user.py`)
Defines the structure of the user in the database. Noticeably, there is no `hashed_password` column. All access control relies on the `role` and `is_active` fields.

```python
from datetime import datetime
from sqlalchemy import DateTime, func
from sqlalchemy.orm import Mapped, mapped_column
from app.db.base import Base

class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    username: Mapped[str] = mapped_column(unique=True, nullable=False, index=True)
    fullname: Mapped[str | None] = mapped_column(nullable=True)
    email: Mapped[str | None] = mapped_column(nullable=True)
    role: Mapped[str] = mapped_column(nullable=False, default="user")
    is_active: Mapped[bool] = mapped_column(default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)
```

---

## 2. Repositories (Data Access Layer)

### User Repository (`app/repositories/user_repository.py`)
Separates SQLAlchemy boilerplate from business logic. Pass `session: AsyncSession` to these methods to ensure clean transaction boundaries.

- **`create()`**: Adds user records.
- **`get_by_username()`**: Finds the user prior to a login attempt.
- **`list_all(include_inactive)`**: List users, optionally filtering out deactivated accounts.
- **`update()`/`set_active()`**: Modify existing users and manage soft deletion.

---

## 3. Core Services (Business Logic)

### Auth Service (`app/services/auth_service.py`)
The heart of the authentication flow.
- **`verify_credentials()`**:
  1. Calls `UserRepository.get_by_username()`. Ensures user exists and `is_active` is True.
  2. Initiates an `httpx.AsyncClient` POST request to the configured LDAP verification URL with credentials.
  3. Returns `True` if LDAP validates successfully (2xx HTTP response), `False` otherwise.
- **`create_access_token()`**: Embeds `sub` (username), `role`, `fullname`, `iat` (issued at), and `exp` (expiration) into a PyJWT encoded string.
- **`verify_token_and_get_role()` / `verify_token()`**: Decodes the JWT string, verifying the signature and expiration time. Extracts user details from the payload.

### User Service (`app/services/user_service.py` & `app/services/ldap_user_info_service.py`)
Wraps the `UserRepository` to enforce business constraints when conducting user CRUD operations.
- **`create_user()`**: Before persistence, the service queries the LDAP user info endpoint (e.g., `http://10.102.33.70:8003/users/info`) via an `httpx` POST to verify the user exists there. It actively retrieves the user's `fullname` and `email` straight from LDAP semantics (or fallback attributes like `cn` and `mail`) and hydrates the local record.

---

## 4. FastAPI Security Dependencies (`app/api/deps/security.py`)

Using FastAPI's `Depends()`, we modularize endpoint protection:
- **`http_bearer = HTTPBearer(auto_error=False)`**: Automatically handles parsing `Authorization: Bearer <token>` from incoming headers.
- **`verify_jwt`**: Parses the HTTP bearer token, verifies with `AuthService`, and returns the `username`.
- **`require_admin`**: Uses `verify_token_and_get_role()` to ensure the user has the `"admin"` role. Raises an `HTTPException(403)` if unauthorized.
- **`verify_api_key_or_jwt`**: Allows services/scripts via an `X-API-Key` or typical users via a JWT to share the same endpoint.

---

## 5. API Routing

### Authentication (`app/api/routes/auth.py`)
- **`POST /auth/login`**:
  - Implements brute-force rate-limiting using `login_limiter.check(ip, username)`.
  - Runs `auth_service.verify_credentials`. If valid, invokes `login_limiter.reset_user(username)`.
  - Generates the Bearer Token and returns a standard `TokenResponse`.
  - Logs the event to an internal `AuditLogger`.
- **`GET /auth/me`**:
  - Validates the token payload and immediately returns details like role and fullname directly from the JWT.

### User Management (`app/api/routes/users.py`)
- **`GET /api/v1/users`**: List active users.
- **`POST /api/v1/users`**: Create a new user account.
- **`PATCH /api/v1/users/{user_id}`**: Update user details.
- **`PATCH /api/v1/users/{user_id}/deactivate`**: Soft deletion of a user. 

*Note:* All modification endpoints (`POST`, `PATCH`) are guarded by `Depends(require_admin)` and pushed to the `AuditLogger`.

---

## 6. How to Reproduce (Implementation Checklist)

To rebuild this exact model in a clean environment, follow these steps:

1. **Install dependencies**: `pip install fastapi pytest sqlalchemy asyncpg pyjwt httpx`
2. **Environment Variables**: Define constants in `.env` (handled by Pydantic `BaseSettings`):
    - `JWT_SECRET`
    - `JWT_ALGORITHM`
    - `JWT_EXPIRE_MINUTES`
    - `LDAP_BASE_URL` (e.g., `http://10.102.33.70:8003`)
    - `LDAP_LOGIN_PATH` (e.g., `/auth/login`)
    - `LDAP_USER_INFO_PATH` (e.g., `/users/info`)
    - `API_KEY`
3. **Setup Database Models**: Replicate the `User` model, omitting password hashing fields.
4. **Implement Repository Pattern**: Build the `UserRepository` mapping SQLAlchemy `AsyncSession` calls to core user data flows.
5. **Construct External Integration**: Inside an `AuthService`, configure `httpx` to POST credentials externally. Create an `LdapUserInfoService` to perform a similar `httpx` POST to retrieve active directory details (like full name and email) required to hydrate users upon initial creation via `UserService`.
6. **Token Issuance**: Build JWT encoding/decoding functions tracking username and role. 
7. **Build Route Dependencies**: Expose `require_admin` and `verify_jwt` dependencies leveraging FastAPI's `Depends` and `HTTPBearer`.
8. **Mount Routers**: Connect `/auth/login` and `/api/v1/users` utilizing the services and injecting dependencies. Ensure all sensitive user mutations wrap `require_admin`.
