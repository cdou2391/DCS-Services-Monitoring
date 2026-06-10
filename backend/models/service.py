from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Boolean
from sqlalchemy.orm import relationship
from datetime import datetime
from ..database import Base

class DiscoveredService(Base):
    __tablename__ = "discovered_services"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True) # e.g. PAYMENTSERVICE
    first_seen = Column(DateTime, default=datetime.utcnow)
    last_seen = Column(DateTime, default=datetime.utcnow)
    
    instances = relationship("ServiceInstance", back_populates="service", cascade="all, delete-orphan")

class ServiceInstance(Base):
    __tablename__ = "service_instances"

    id = Column(Integer, primary_key=True, index=True)
    service_id = Column(Integer, ForeignKey("discovered_services.id"))
    node_id = Column(Integer, ForeignKey("eureka_nodes.id"), nullable=True)
    instance_id = Column(String, index=True) # e.g. 10.0.0.1:PAYMENTSERVICE:8080
    host_name = Column(String)
    ip_addr = Column(String)
    port = Column(Integer)
    status = Column(String) # UP, DOWN, OUT_OF_SERVICE
    home_page_url = Column(String, nullable=True)
    health_check_url = Column(String, nullable=True)
    registration_timestamp = Column(DateTime, nullable=True)  # Converted from Eureka epoch ms
    last_renewal_timestamp = Column(DateTime, nullable=True)   # Converted from Eureka epoch ms
    is_active = Column(Boolean, default=True) # False if it hasn't been seen recently
    first_seen = Column(DateTime, default=datetime.utcnow)
    last_seen = Column(DateTime, default=datetime.utcnow)
    
    service = relationship("DiscoveredService", back_populates="instances")
    history = relationship("ServiceStatusHistory", back_populates="instance", cascade="all, delete-orphan")

class ServiceStatusHistory(Base):
    __tablename__ = "service_status_history"

    id = Column(Integer, primary_key=True, index=True)
    instance_id = Column(Integer, ForeignKey("service_instances.id"), index=True)
    status = Column(String) # UP, DOWN, etc.
    timestamp = Column(DateTime, default=datetime.utcnow)
    
    instance = relationship("ServiceInstance", back_populates="history")
