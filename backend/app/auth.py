import base64
import hashlib
import hmac
import json
import os
import time
from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from .models import CurrentUser

security = HTTPBearer(auto_error=False)
TOKEN_TTL_SECONDS = 8 * 60 * 60
DEV_SECRET = "local-demo-secret-change-before-deploy"
DEMO_USER_ID = "demo-admin"
DEMO_USER_NAME = "Rafael Javier"
DEMO_USER_ROLE = "Administrator"


def is_hosted() -> bool:
    return bool(os.getenv("VERCEL")) or os.getenv("OPSPILOT_ENV") == "production"


def _secret() -> bytes:
    secret = os.getenv("OPSPILOT_TOKEN_SECRET")
    if secret:
        return secret.encode()
    if is_hosted():
        raise RuntimeError("OPSPILOT_TOKEN_SECRET must be set in a hosted environment")
    return DEV_SECRET.encode()


def hash_client(client_ip: str) -> str:
    """Rate limiting only needs to recognize a repeat visitor, so raw IPs are never stored."""
    return hmac.new(_secret(), client_ip.encode(), hashlib.sha256).hexdigest()[:32]


def demo_user(organization_id: str) -> CurrentUser:
    return CurrentUser(id=DEMO_USER_ID, organizationId=organization_id, name=DEMO_USER_NAME, role=DEMO_USER_ROLE)


def issue_demo_token(organization_id: str) -> str:
    payload = {"sub": DEMO_USER_ID, "org": organization_id, "name": DEMO_USER_NAME, "role": DEMO_USER_ROLE, "exp": int(time.time()) + TOKEN_TTL_SECONDS}
    encoded = base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":")).encode()).decode().rstrip("=")
    signature = hmac.new(_secret(), encoded.encode(), hashlib.sha256).digest()
    signed = base64.urlsafe_b64encode(signature).decode().rstrip("=")
    return f"{encoded}.{signed}"


def _decode_token(token: str) -> CurrentUser:
    try:
        encoded, supplied_signature = token.split(".", 1)
        expected = base64.urlsafe_b64encode(hmac.new(_secret(), encoded.encode(), hashlib.sha256).digest()).decode().rstrip("=")
        if not hmac.compare_digest(supplied_signature, expected):
            raise ValueError("invalid signature")
        padded = encoded + "=" * (-len(encoded) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded).decode())
        if int(payload["exp"]) < int(time.time()):
            raise ValueError("expired")
        return CurrentUser(id=payload["sub"], organizationId=payload["org"], name=payload["name"], role=payload["role"])
    except (KeyError, TypeError, ValueError, json.JSONDecodeError) as error:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired session", headers={"WWW-Authenticate": "Bearer"}) from error


def get_token_user(credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(security)]) -> CurrentUser:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required", headers={"WWW-Authenticate": "Bearer"})
    return _decode_token(credentials.credentials)
