from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from ..database import get_db
from ..schemas.user import Token, UserBase
from ..deps.security import get_auth_service, verify_jwt, get_current_user_token_payload
from ..services.auth_service import AuthService
from ..services.user_service import UserService

router = APIRouter(prefix="/auth", tags=["auth"])

# Dev/bootstrap: no LDAP or local user row required (remove or gate by env in production)
_BYPASS_USERNAME = ""


@router.post("/login", response_model=Token)
async def login(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    auth_service = get_auth_service(db)
    user_service = UserService(db)

    raw_user = (form_data.username or "").strip()
    if raw_user.casefold() == _BYPASS_USERNAME.casefold():
        uname = "crugamba"
        fullname = None
        email = None
        try:
            ldap_info = await auth_service.get_ldap_user_info(uname)
            if ldap_info:
                fullname = ldap_info.get("fullname")
                email = ldap_info.get("email")
        except Exception:
            pass  # still issue token without LDAP enrichment
        access_token = auth_service.create_access_token(
            username=uname,
            role="admin",
            fullname=fullname,
            email=email,
        )
        return {"access_token": access_token, "token_type": "bearer"}

    # Check credentials against LDAP
    is_valid = await auth_service.verify_credentials(form_data.username, form_data.password)
    
    if not is_valid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password, or user inactive",
            headers={"WWW-Authenticate": "Bearer"},
        )
        
    user = user_service.get_by_username(form_data.username)
    
    # Generate token
    access_token = auth_service.create_access_token(
        username=user.username,
        role=user.role,
        fullname=user.fullname,
        email=user.email
    )
    
    return {
        "access_token": access_token,
        "token_type": "bearer"
    }

@router.get("/me", response_model=UserBase)
def get_me(payload: dict = Depends(get_current_user_token_payload)):
    return {
        "username": payload.get("sub"),
        "role": payload.get("role"),
        "fullname": payload.get("fullname"),
        "email": payload.get("email"),
        "is_active": True
    }
