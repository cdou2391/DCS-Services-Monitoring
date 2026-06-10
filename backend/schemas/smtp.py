from pydantic import BaseModel, ConfigDict
from typing import Optional


class SmtpConfigBase(BaseModel):
    host: str
    port: int = 587
    username: Optional[str] = None
    password: Optional[str] = None
    from_email: str
    from_name: Optional[str] = None  # Shown as sender name in mail clients
    to_emails: str  # Comma-separated email addresses
    use_tls: bool = True
    use_ssl: bool = False


class SmtpConfigCreate(SmtpConfigBase):
    pass


class SmtpConfigUpdate(BaseModel):
    host: Optional[str] = None
    port: Optional[int] = None
    username: Optional[str] = None
    password: Optional[str] = None
    from_email: Optional[str] = None
    from_name: Optional[str] = None
    to_emails: Optional[str] = None
    use_tls: Optional[bool] = None
    use_ssl: Optional[bool] = None


class SmtpConfigResponse(BaseModel):
    id: int
    host: str
    port: int
    username: Optional[str] = None
    from_email: str
    from_name: Optional[str] = None
    to_emails: str
    use_tls: bool
    use_ssl: bool
    # Never expose password in response

    model_config = ConfigDict(from_attributes=True)
