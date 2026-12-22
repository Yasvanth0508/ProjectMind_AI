import base64
import hashlib
import json
import threading
import time

from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from supabase_auth.errors import AuthApiError

from app.db.supabase_client import supabase

bearer = HTTPBearer(auto_error=False)

# Each verification is a network round trip to Supabase (~230-400 ms). Cache successful
# verifications briefly so a page load that makes several API calls verifies once.
# Trade-off: a token revoked server-side stays usable for at most CACHE_SECONDS.
CACHE_SECONDS = 60
MAX_ENTRIES = 2000
_verified: dict[str, tuple[float, object]] = {}
_lock = threading.Lock()


def _token_expiry(token: str) -> float:
    try:
        payload = token.split(".")[1]
        claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
        return float(claims.get("exp", 0))
    except (IndexError, ValueError):
        return 0.0


def _cached(key: str):
    with _lock:
        entry = _verified.get(key)
        if entry and entry[0] > time.time():
            return entry[1]
        _verified.pop(key, None)
    return None


def _remember(key: str, token: str, user):
    expires = min(time.time() + CACHE_SECONDS, _token_expiry(token) - 5)
    if expires <= time.time():
        return
    with _lock:
        if len(_verified) >= MAX_ENTRIES:
            now = time.time()
            for stale in [k for k, (until, _) in _verified.items() if until <= now]:
                del _verified[stale]
            if len(_verified) >= MAX_ENTRIES:
                _verified.clear()
        _verified[key] = (expires, user)


def current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
):
    unauthorized = HTTPException(
        401, "Sign in again to continue.", headers={"WWW-Authenticate": "Bearer"}
    )
    if not credentials:
        raise unauthorized
    token = credentials.credentials
    key = hashlib.sha256(token.encode()).hexdigest()
    user = _cached(key)
    if user is None:
        try:
            # Explicit JWT: never change a shared client's session.
            result = supabase.auth.get_user(token)
        except AuthApiError as exc:
            if str(exc.status) in {"400", "401", "403", "404", "422"}:
                raise unauthorized from exc
            raise HTTPException(503, "Authentication temporarily unavailable.") from exc
        except Exception as exc:
            raise HTTPException(503, "Authentication temporarily unavailable.") from exc
        if not result or not result.user or not result.user.id:
            raise unauthorized
        user = result.user
        _remember(key, token, user)
    request.state.authorization = f"Bearer {token}"
    request.state.user = user
    return user
