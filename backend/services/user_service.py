from sqlalchemy.orm import Session
from ..repositories.user_repository import UserRepository
from ..schemas.user import UserCreate
from .ldap_user_info_service import LdapUserInfoService

class UserService:
    def __init__(self, db: Session):
        self.repo = UserRepository(db)

    async def create_user(self, user_in: UserCreate):
        # First verify user in LDAP and get info
        ldap_info = await LdapUserInfoService.get_user_info(user_in.username)
        
        fullname = user_in.fullname
        email = user_in.email
        
        if ldap_info:
            if not fullname and ldap_info.get("fullname"):
                fullname = ldap_info["fullname"]
            if not email and ldap_info.get("email"):
                email = ldap_info["email"]
                
        return self.repo.create(
            username=user_in.username,
            fullname=fullname,
            email=email,
            role=user_in.role
        )

    def get_by_username(self, username: str):
        return self.repo.get_by_username(username)
        
    def list_all(self, include_inactive: bool = False):
        return self.repo.list_all(include_inactive)
        
    def update_user(self, user_id: int, fullname: str = None, email: str = None, role: str = None):
        return self.repo.update(user_id, fullname, email, role)
        
    def set_active(self, user_id: int, is_active: bool):
        return self.repo.set_active(user_id, is_active)
