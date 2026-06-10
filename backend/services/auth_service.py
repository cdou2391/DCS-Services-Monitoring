import logging
import httpx
import jwt
from datetime import datetime, timedelta
from typing import Optional, Dict
from ..config import JWT_SECRET, JWT_ALGORITHM, JWT_EXPIRE_MINUTES, LDAP_BASE_URL, LDAP_LOGIN_PATH, LDAP_USER_INFO_PATH, API_KEY
from ..repositories.user_repository import UserRepository
from .ldap_response_parser import parse_ldap_user_info

logger = logging.getLogger(__name__)


class AuthService:
    def __init__(self, user_repo: UserRepository):
        self.user_repo = user_repo

    async def verify_credentials(self, username: str, password: str) -> bool:
        user = self.user_repo.get_by_username(username)
        if not user or not user.is_active:
            return False
            
        url = f"{LDAP_BASE_URL}{LDAP_LOGIN_PATH}"
        logger.info(
            "LDAP external request: reason=%s method=POST url=%s "
            "(from LDAP_BASE_URL=%r LDAP_LOGIN_PATH=%r)",
            "login: verify password for existing local user",
            url,
            LDAP_BASE_URL,
            LDAP_LOGIN_PATH,
        )
        try:
            async with httpx.AsyncClient() as client:
                response = await client.post(
                    url,
                    json={"username": username, "password": password},
                    headers={"X-API-Key": API_KEY},
                    timeout=10.0
                )
                return response.status_code == 200
        except httpx.RequestError as e:
            logger.warning(
                "LDAP auth request failed: url=%s error=%s",
                url,
                e,
            )
            return False

    async def get_ldap_user_info(self, username: str) -> Optional[Dict]:
        url = f"{LDAP_BASE_URL}{LDAP_USER_INFO_PATH}"
        logger.info(
            "LDAP external request: reason=%s method=GET url=%s params=%r "
            "(from LDAP_BASE_URL=%r LDAP_USER_INFO_PATH=%r)",
            "admin fetch user profile / login bypass enrichment",
            url,
            {"username": username},
            LDAP_BASE_URL,
            LDAP_USER_INFO_PATH,
        )
        try:
            async with httpx.AsyncClient() as client:
                response = await client.get(
                    url,
                    params={"username": username},
                    headers={"X-API-Key": API_KEY},
                    timeout=10.0
                )
                if response.status_code == 200:
                    return parse_ldap_user_info(response.json())
                return None
        except httpx.RequestError as e:
            logger.warning(
                "LDAP user-info GET failed: url=%s params=%r error=%s",
                url,
                {"username": username},
                e,
            )
            return None

    def create_access_token(self, username: str, role: str, fullname: Optional[str], email: Optional[str] = None) -> str:
        expire = datetime.utcnow() + timedelta(minutes=JWT_EXPIRE_MINUTES)
        to_encode = {
            "sub": username,
            "role": role,
            "fullname": fullname,
            "email": email,
            "exp": expire,
            "iat": datetime.utcnow().timestamp()
        }
        encoded_jwt = jwt.encode(to_encode, JWT_SECRET, algorithm=JWT_ALGORITHM)
        return encoded_jwt

    @staticmethod
    def verify_token(token: str) -> Optional[Dict]:
        try:
            payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
            return payload
        except jwt.PyJWTError:
            return None
