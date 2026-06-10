from sqlalchemy import Column, Integer, String, Boolean, DateTime
from datetime import datetime
from ..database import Base


class SmtpConfig(Base):
    """Single-row SMTP configuration for email notifications."""
    __tablename__ = "smtp_config"

    id = Column(Integer, primary_key=True, index=True, default=1)
    host = Column(String, nullable=False)
    port = Column(Integer, default=587)
    username = Column(String, nullable=True)
    password = Column(String, nullable=True)
    from_email = Column(String, nullable=False)
    from_name = Column(String, nullable=True)  # Display name in From header (optional)
    to_emails = Column(String, nullable=False)  # Comma-separated
    use_tls = Column(Boolean, default=True)
    use_ssl = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
