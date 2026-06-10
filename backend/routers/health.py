from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import text
from ..database import get_db

router = APIRouter(
    prefix="/health",
    tags=["health"]
)

@router.get("")
def health_check(db: Session = Depends(get_db)):
    """
    Health check endpoint that verifies the API and database connection.
    """
    health_status = {
        "status": "healthy",
        "database": "unhealthy"
    }
    
    try:
        # Perform a simple query to check the database connection
        db.execute(text("SELECT 1"))
        health_status["database"] = "healthy"
    except Exception as e:
        # You could log the error here if needed
        health_status["status"] = "unhealthy"
        health_status["error"] = str(e)
    
    return health_status
