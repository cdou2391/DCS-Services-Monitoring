from sqlalchemy import Boolean, Column, Integer, String, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime
from ..database import Base

class EurekaNode(Base):
    __tablename__ = "eureka_nodes"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)
    url = Column(String, unique=True, index=True) # e.g. http://10.102.148.100:8761/
    location = Column(String, nullable=True)  # PDC or DR
    is_enabled = Column(Boolean, default=True)
    status = Column(String, default="unknown") # connected, error, disabled
    uptime = Column(String, nullable=True)
    last_error = Column(String, nullable=True)
    
    history = relationship("NodeStatusHistory", back_populates="node", cascade="all, delete-orphan")

class NodeStatusHistory(Base):
    __tablename__ = "node_status_history"

    id = Column(Integer, primary_key=True, index=True)
    node_id = Column(Integer, ForeignKey("eureka_nodes.id"), index=True)
    status = Column(String) # connected, error, disabled, etc.
    timestamp = Column(DateTime, default=datetime.utcnow)
    
    node = relationship("EurekaNode", back_populates="history")

