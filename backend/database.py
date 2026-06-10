from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import declarative_base
from sqlalchemy.orm import sessionmaker

from .config import SQLALCHEMY_DATABASE_URL, DB_TIMEOUT

connect_args = {}
if SQLALCHEMY_DATABASE_URL.startswith("sqlite"):
    connect_args["check_same_thread"] = False
elif SQLALCHEMY_DATABASE_URL.startswith("postgresql"):
    connect_args["connect_timeout"] = DB_TIMEOUT

engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args=connect_args
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def run_schema_migrations() -> None:
    """Lightweight ALTERs for existing DBs (create_all does not add new columns)."""
    inspector = inspect(engine)
    if "smtp_config" not in inspector.get_table_names():
        return
    cols = {c["name"] for c in inspector.get_columns("smtp_config")}
    if "from_name" not in cols:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE smtp_config ADD COLUMN from_name VARCHAR"))

    if "service_instances" in inspector.get_table_names():
        inst_cols = {c["name"] for c in inspector.get_columns("service_instances")}
        if "home_page_url" not in inst_cols:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE service_instances ADD COLUMN home_page_url VARCHAR"))
        if "health_check_url" not in inst_cols:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE service_instances ADD COLUMN health_check_url VARCHAR"))


# Dependency
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
