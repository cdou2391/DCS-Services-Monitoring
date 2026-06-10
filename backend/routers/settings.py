from fastapi import APIRouter, UploadFile, File, HTTPException, Depends
from fastapi.responses import FileResponse
from fastapi.background import BackgroundTasks
import os
import shutil
import tempfile
import subprocess
from sqlalchemy.engine.url import make_url
from ..database import SQLALCHEMY_DATABASE_URL, engine, get_db
from ..models.smtp_config import SmtpConfig
from ..schemas.smtp import SmtpConfigCreate, SmtpConfigResponse
from ..services.notification import send_smtp_test_email, send_notification_email
from sqlalchemy.orm import Session
from ..deps.security import require_admin

router = APIRouter(
    prefix="/api/settings",
    tags=["settings"],
    dependencies=[Depends(require_admin)]
)

def cleanup_temp_file(path: str):
    if os.path.exists(path):
        os.remove(path)

def get_pg_env():
    url = make_url(SQLALCHEMY_DATABASE_URL)
    env = os.environ.copy()
    if url.host: env['PGHOST'] = url.host
    if url.port: env['PGPORT'] = str(url.port)
    if url.username: env['PGUSER'] = url.username
    if url.password: env['PGPASSWORD'] = url.password
    return env, url.database

@router.get("/backup")
async def backup_database(background_tasks: BackgroundTasks):
    if SQLALCHEMY_DATABASE_URL.startswith("sqlite"):
        DB_PATH = SQLALCHEMY_DATABASE_URL.replace("sqlite:///", "", 1)
        if not os.path.exists(DB_PATH):
            raise HTTPException(status_code=404, detail="Database file not found")
        
        return FileResponse(
            path=DB_PATH,
            filename=f"eureka_monitor_backup_{os.urandom(4).hex()}.db",
            media_type="application/octet-stream"
        )
    elif SQLALCHEMY_DATABASE_URL.startswith("postgresql"):
        fd, temp_path = tempfile.mkstemp(suffix=".sql")
        os.close(fd)
        try:
            pg_env, db_name = get_pg_env()
            result = subprocess.run([
                "pg_dump", 
                "--clean", "--if-exists", "--no-owner", "--no-privileges",
                "-d", db_name or "postgres", 
                "-f", temp_path
            ], env=pg_env, capture_output=True, text=True)
            
            if result.returncode != 0:
                cleanup_temp_file(temp_path)
                raise HTTPException(status_code=500, detail=f"Backup failed: {result.stderr}")
                
            background_tasks.add_task(cleanup_temp_file, temp_path)
            return FileResponse(
                path=temp_path,
                filename=f"postgres_backup_{os.urandom(4).hex()}.sql",
                media_type="application/sql"
            )
        except Exception as e:
            cleanup_temp_file(temp_path)
            raise HTTPException(status_code=500, detail=f"Failed to generate backup: {str(e)}")
    else:
        raise HTTPException(status_code=501, detail="Backup not supported for this database type")

@router.post("/restore")
async def restore_database(file: UploadFile = File(...)):
    if not (file.filename.endswith(".db") or file.filename.endswith(".sql")):
        raise HTTPException(status_code=400, detail="Invalid file type. Please upload a .db or .sql file.")
        
    engine.dispose()
    
    if SQLALCHEMY_DATABASE_URL.startswith("sqlite"):
        if not file.filename.endswith(".db"):
            raise HTTPException(status_code=400, detail="Please upload a .db file for SQLite.")
            
        DB_PATH = SQLALCHEMY_DATABASE_URL.replace("sqlite:///", "", 1)
        temp_path = f"{DB_PATH}.tmp"
        try:
            with open(temp_path, "wb") as buffer:
                shutil.copyfileobj(file.file, buffer)
            shutil.move(temp_path, DB_PATH)
            return {"message": "Database restored successfully. Please refresh the application."}
        except Exception as e:
            cleanup_temp_file(temp_path)
            raise HTTPException(status_code=500, detail=f"Failed to restore database: {str(e)}")
            
    elif SQLALCHEMY_DATABASE_URL.startswith("postgresql"):
        if not file.filename.endswith(".sql"):
            raise HTTPException(status_code=400, detail="Please upload a .sql file for PostgreSQL.")
            
        fd, temp_path = tempfile.mkstemp(suffix=".sql")
        os.close(fd)
        try:
            with open(temp_path, "wb") as buffer:
                shutil.copyfileobj(file.file, buffer)
                
            pg_env, db_name = get_pg_env()
            result = subprocess.run([
                "psql",
                "-d", db_name or "postgres",
                "-f", temp_path
            ], env=pg_env, capture_output=True, text=True)
            
            if result.returncode != 0:
                raise Exception(f"psql failed: {result.stderr}")
                
            return {"message": "PostgreSQL database restored successfully. Please refresh."}
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Failed to restore database: {str(e)}")
        finally:
            cleanup_temp_file(temp_path)
    else:
        raise HTTPException(status_code=501, detail="Restore not supported for this database type")


# ─── SMTP Configuration ─────────────────────────────────────────────────────

@router.get("/smtp", response_model=SmtpConfigResponse | None)
def get_smtp_config(db: Session = Depends(get_db)):
    """Get SMTP configuration (password never returned)."""
    config = db.query(SmtpConfig).filter(SmtpConfig.id == 1).first()
    return config


@router.put("/smtp", response_model=SmtpConfigResponse)
def update_smtp_config(data: SmtpConfigCreate, db: Session = Depends(get_db)):
    """Create or update SMTP configuration (upsert id=1)."""
    config = db.query(SmtpConfig).filter(SmtpConfig.id == 1).first()
    update_data = data.model_dump()
    # Don't overwrite password with empty string when updating
    if config and (not update_data.get("password")):
        update_data.pop("password", None)
    if config:
        for k, v in update_data.items():
            setattr(config, k, v)
        db.commit()
        db.refresh(config)
        return config
    config = SmtpConfig(id=1, **update_data)
    db.add(config)
    db.commit()
    db.refresh(config)
    return config


@router.post("/smtp/test")
def test_smtp_config(data: SmtpConfigCreate, db: Session = Depends(get_db)):
    """Send a real test email to verify SMTP configuration and delivery."""
    password = data.password
    if not password:
        stored = db.query(SmtpConfig).filter(SmtpConfig.id == 1).first()
        if stored and stored.password:
            password = stored.password
    success, message = send_smtp_test_email(
        host=data.host,
        port=data.port,
        username=data.username,
        password=password,
        from_email=data.from_email,
        to_emails=data.to_emails,
        use_tls=data.use_tls,
        use_ssl=data.use_ssl,
        from_name=data.from_name,
    )
    if success:
        return {"success": True, "message": message}
    raise HTTPException(status_code=400, detail=message)
