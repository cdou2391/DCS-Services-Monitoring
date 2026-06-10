"""Application configuration: secrets from .env, non-secrets from config.toml."""
import os
import tomllib
from pathlib import Path
from urllib.parse import quote_plus

from dotenv import load_dotenv

_base = Path(__file__).resolve().parent

# Secrets only (.env must never be committed)
load_dotenv(dotenv_path=_base / ".env")

# Non-secret configuration (config.toml is safe to commit)
with open(_base / "config.toml", "rb") as _f:
    _cfg = tomllib.load(_f)


def _toml(section: str, key: str):
    """Read a value from config.toml, returning None if absent."""
    return _cfg.get(section, {}).get(key)


def _get(section: str, key: str, env_var: str, default=None):
    """
    Resolve a non-secret config value.
    Priority: environment variable > config.toml > default.
    """
    env_val = os.getenv(env_var)
    if env_val is not None:
        return env_val
    toml_val = _toml(section, key)
    if toml_val is not None:
        return toml_val
    return default


def get_database_url() -> str:
    """
    Build database connection URL.
    Priority: DATABASE_URL env var > config.toml DB_* fields > SQLite default.
    """
    url = os.getenv("DATABASE_URL")
    if url:
        return url

    host = _get("database", "host", "DB_HOST")
    if host:
        database = _get("database", "name", "DB_DATABASE", "monitoring")
        user = _get("database", "user", "DB_USER", "")
        password = os.getenv("DB_PASSWORD", "")
        port = _get("database", "port", "DB_PORT", 5432)
        safe_password = quote_plus(password) if password else ""
        return f"postgresql://{user}:{safe_password}@{host}:{port}/{database}"

    return "sqlite:///./eureka_monitor.db"


SQLALCHEMY_DATABASE_URL = get_database_url()

DB_TIMEOUT = int(_get("database", "timeout", "DB_TIMEOUT", 10))

APP_NAME = _get("app", "name", "APP_NAME", "DCS Services Monitoring")
APP_ENV = _get("app", "env", "APP_ENV", "dev")

# Secrets — sourced exclusively from environment variables / .env
JWT_SECRET = os.getenv("JWT_SECRET", "")
API_KEY = os.getenv("API_KEY", "")

JWT_ALGORITHM = _get("auth", "jwt_algorithm", "JWT_ALGORITHM", "HS256")
JWT_EXPIRE_MINUTES = int(_get("auth", "jwt_expire_minutes", "JWT_EXPIRE_MINUTES", 60))

LDAP_BASE_URL = _get("ldap", "base_url", "LDAP_BASE_URL", "")
LDAP_LOGIN_PATH = _get("ldap", "login_path", "LDAP_LOGIN_PATH", "/auth/login")
LDAP_USER_INFO_PATH = _get("ldap", "user_info_path", "LDAP_USER_INFO_PATH", "/users/info")
