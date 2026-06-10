"""Normalize LDAP user-info API payloads to app fields (fullname, email)."""
from typing import Any, Dict, Optional


def _first_str(value: Any) -> Optional[str]:
    """First non-empty string from a scalar or list of strings."""
    if value is None:
        return None
    if isinstance(value, str):
        s = value.strip()
        return s or None
    if isinstance(value, list):
        for item in value:
            if isinstance(item, str) and item.strip():
                return item.strip()
        return None
    return None


def _from_attributes(attrs: Dict[str, Any], key: str) -> Optional[str]:
    if not attrs:
        return None
    return _first_str(attrs.get(key))


def parse_ldap_user_info(data: Optional[Dict[str, Any]]) -> Optional[Dict[str, Optional[str]]]:
    """
    Map LDAP service JSON to {fullname, email}.

    Supports:
    - Top-level: full_name, fullname, cn, email, mail
    - Nested attributes: cn, mail (list or string), plus common LDAP shapes
    """
    if not data or not isinstance(data, dict):
        return None

    attrs = data.get("attributes")
    if not isinstance(attrs, dict):
        attrs = {}

    fullname = (
        _first_str(data.get("full_name"))
        or _first_str(data.get("fullname"))
        or _first_str(data.get("cn"))
        or _from_attributes(attrs, "cn")
    )
    email = (
        _first_str(data.get("email"))
        or _first_str(data.get("mail"))
        or _from_attributes(attrs, "mail")
    )

    return {"fullname": fullname, "email": email}
