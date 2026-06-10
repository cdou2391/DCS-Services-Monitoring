from pydantic import BaseModel, ConfigDict
from typing import Optional

class EurekaNodeBase(BaseModel):
    name: str
    url: str
    location: Optional[str] = None  # PDC or DR
    is_enabled: bool = True

class EurekaNodeCreate(EurekaNodeBase):
    pass

class EurekaNodeUpdate(BaseModel):
    name: Optional[str] = None
    url: Optional[str] = None
    location: Optional[str] = None
    is_enabled: Optional[bool] = None

class EurekaNode(EurekaNodeBase):
    id: int
    status: str
    uptime: Optional[str] = None
    last_error: Optional[str] = None
    
    model_config = ConfigDict(from_attributes=True)
