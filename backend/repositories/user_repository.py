from sqlalchemy.orm import Session
from typing import List, Optional
from ..models.user import User

class UserRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_by_username(self, username: str) -> Optional[User]:
        return self.db.query(User).filter(User.username == username).first()

    def create(self, username: str, fullname: Optional[str] = None, email: Optional[str] = None, role: str = "user") -> User:
        user = User(
            username=username,
            fullname=fullname,
            email=email,
            role=role,
            is_active=True
        )
        self.db.add(user)
        self.db.commit()
        self.db.refresh(user)
        return user

    def list_all(self, include_inactive: bool = False) -> List[User]:
        query = self.db.query(User)
        if not include_inactive:
            query = query.filter(User.is_active == True)
        return query.all()

    def set_active(self, user_id: int, is_active: bool) -> Optional[User]:
        user = self.db.query(User).filter(User.id == user_id).first()
        if user:
            user.is_active = is_active
            self.db.commit()
            self.db.refresh(user)
        return user

    def update(self, user_id: int, fullname: Optional[str] = None, email: Optional[str] = None, role: Optional[str] = None) -> Optional[User]:
        user = self.db.query(User).filter(User.id == user_id).first()
        if not user:
            return None
        
        if fullname is not None:
            user.fullname = fullname
        if email is not None:
            user.email = email
        if role is not None:
            user.role = role
            
        self.db.commit()
        self.db.refresh(user)
        return user
