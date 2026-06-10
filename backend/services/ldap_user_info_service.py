import logging
import httpx
from typing import Dict, Optional
from ..config import LDAP_BASE_URL, LDAP_USER_INFO_PATH, API_KEY
from .ldap_response_parser import parse_ldap_user_info

logger = logging.getLogger(__name__)


class LdapUserInfoService:
    @staticmethod
    async def get_user_info(username: str) -> Optional[Dict[str, Optional[str]]]:
        url = f"{LDAP_BASE_URL}{LDAP_USER_INFO_PATH}"
        logger.info(
            "LDAP external request: reason=%s method=POST url=%s body_keys=%r "
            "(from LDAP_BASE_URL=%r LDAP_USER_INFO_PATH=%r)",
            "create user: resolve fullname/email from directory",
            url,
            ["username"],
            LDAP_BASE_URL,
            LDAP_USER_INFO_PATH,
        )
        try:
            async with httpx.AsyncClient() as client:
                response = await client.post(
                    url,
                    json={"username": username},
                    headers={"X-API-Key": API_KEY},
                    timeout=5.0
                )
                if response.status_code == 200:
                    return parse_ldap_user_info(response.json())
                return None
        except httpx.RequestError as e:
            logger.warning(
                "LDAP user-info POST failed: url=%s error=%s",
                url,
                e,
            )
            return None
