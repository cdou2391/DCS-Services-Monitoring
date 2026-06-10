from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List

from ..database import get_db
from ..schemas.user import User, UserCreate, UserUpdate
from ..deps.security import require_admin
from ..services.user_service import UserService

router = APIRouter(prefix="/api/v1/users", tags=["users"])

@router.get("/", response_model=List[User])
def list_users(include_inactive: bool = False, db: Session = Depends(get_db), current_admin: str = Depends(require_admin)):
    user_service = UserService(db)
    return user_service.list_all(include_inactive)

@router.post("/", response_model=User)
async def create_user(user_in: UserCreate, db: Session = Depends(get_db), current_admin: str = Depends(require_admin)):
    user_service = UserService(db)
    existing_user = user_service.get_by_username(user_in.username)
    if existing_user:
        raise HTTPException(status_code=400, detail="Username already registered")
    
    new_user = await user_service.create_user(user_in)
    return new_user

@router.patch("/{user_id}", response_model=User)
def update_user(user_id: int, user_update: UserUpdate, db: Session = Depends(get_db), current_admin: str = Depends(require_admin)):
    user_service = UserService(db)
    updated = user_service.update_user(user_id, user_update.fullname, user_update.email, user_update.role)
    if not updated:
        raise HTTPException(status_code=404, detail="User not found")
    return updated

@router.patch("/{user_id}/deactivate", response_model=User)
def deactivate_user(user_id: int, db: Session = Depends(get_db), current_admin: str = Depends(require_admin)):
    user_service = UserService(db)
    updated = user_service.set_active(user_id, False)
    if not updated:
        raise HTTPException(status_code=404, detail="User not found")
    return updated

@router.get("/ldap/{username}")
async def fetch_ldap_user(username: str, db: Session = Depends(get_db), current_admin: str = Depends(require_admin)):
    from ..repositories.user_repository import UserRepository
    from ..services.auth_service import AuthService
    
    auth_service = AuthService(UserRepository(db))
    info = await auth_service.get_ldap_user_info(username)
    if not info:
        raise HTTPException(status_code=404, detail="LDAP user not found or unreachable")
    return info
