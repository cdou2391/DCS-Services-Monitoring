from pydantic import BaseModel
from typing import Optional
from datetime import datetime

class UserBase(BaseModel):
    username: str
    fullname: Optional[str] = None
    email: Optional[str] = None
    role: str = "user"
    is_active: bool = True

class UserCreate(BaseModel):
    username: str
    fullname: Optional[str] = None
    email: Optional[str] = None
    role: str = "user"

class UserUpdate(BaseModel):
    fullname: Optional[str] = None
    email: Optional[str] = None
    role: Optional[str] = None

class User(UserBase):
    id: int
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True

class Token(BaseModel):
    access_token: str
    token_type: str
