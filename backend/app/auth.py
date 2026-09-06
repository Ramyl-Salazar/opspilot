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


def _secret() -> bytes:
    return os.getenv("OPSPILOT_TOKEN_SECRET", "local-demo-secret-change-before-deploy").encode()


def issue_demo_token() -> str:
    payload = {"sub": "demo-admin", "org": "acm-student-chapter", "name": "Rafael Javier", "role": "Administrator", "exp": int(time.time()) + TOKEN_TTL_SECONDS}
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


def get_current_user(credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(security)]) -> CurrentUser:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required", headers={"WWW-Authenticate": "Bearer"})
    return _decode_token(credentials.credentials)
