from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List

from ..database import get_db
from ..models.node import EurekaNode as NodeModel
from ..schemas.node import EurekaNode as NodeSchema, EurekaNodeCreate, EurekaNodeUpdate
from ..deps.security import verify_jwt

router = APIRouter(
    prefix="/api/nodes",
    tags=["nodes"],
    dependencies=[Depends(verify_jwt)]
)

@router.post("/", response_model=NodeSchema)
def create_node(node: EurekaNodeCreate, db: Session = Depends(get_db)):
    db_node = db.query(NodeModel).filter(NodeModel.url == node.url).first()
    if db_node:
        raise HTTPException(status_code=400, detail="URL already registered")
    db_node = NodeModel(**node.model_dump())
    db.add(db_node)
    db.commit()
    db.refresh(db_node)
    return db_node

@router.get("/", response_model=List[NodeSchema])
def read_nodes(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    nodes = db.query(NodeModel).offset(skip).limit(limit).all()
    return nodes

@router.get("/{node_id}", response_model=NodeSchema)
def read_node(node_id: int, db: Session = Depends(get_db)):
    db_node = db.query(NodeModel).filter(NodeModel.id == node_id).first()
    if db_node is None:
        raise HTTPException(status_code=404, detail="Node not found")
    return db_node

@router.put("/{node_id}", response_model=NodeSchema)
def update_node(node_id: int, node: EurekaNodeUpdate, db: Session = Depends(get_db)):
    db_node = db.query(NodeModel).filter(NodeModel.id == node_id).first()
    if db_node is None:
        raise HTTPException(status_code=404, detail="Node not found")
    
    update_data = node.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_node, key, value)
        
    db.commit()
    db.refresh(db_node)
    return db_node

@router.delete("/{node_id}")
def delete_node(node_id: int, db: Session = Depends(get_db)):
    db_node = db.query(NodeModel).filter(NodeModel.id == node_id).first()
    if db_node is None:
        raise HTTPException(status_code=404, detail="Node not found")
    db.delete(db_node)
    db.commit()
    return {"message": "Node deleted successfully"}
