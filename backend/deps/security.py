from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from ..database import get_db
from ..services.auth_service import AuthService
from ..repositories.user_repository import UserRepository
from ..schemas.user import User

http_bearer = HTTPBearer(auto_error=False)

def get_auth_service(db: Session = Depends(get_db)) -> AuthService:
    repo = UserRepository(db)
    return AuthService(repo)

def get_current_user_token_payload(credentials: HTTPAuthorizationCredentials = Depends(http_bearer)) -> dict:
    if not credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Authorization Header",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    token = credentials.credentials
    payload = AuthService.verify_token(token)
    
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )
        
    return payload

def verify_jwt(payload: dict = Depends(get_current_user_token_payload)):
    """Validates the token payload and returns the username."""
    username = payload.get("sub")
    if not username:
        raise HTTPException(status_code=401, detail="Invalid token payload")
    return username

def require_admin(payload: dict = Depends(get_current_user_token_payload)):
    role = payload.get("role")
    if role != "admin":
        raise HTTPException(status_code=403, detail="Not enough privileges")
    return payload.get("sub")
