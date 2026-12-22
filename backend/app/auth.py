from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from supabase_auth.errors import AuthApiError

from app.db.supabase_client import supabase

bearer = HTTPBearer(auto_error=False)


def current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
):
    unauthorized = HTTPException(
        401, "Sign in again to continue.", headers={"WWW-Authenticate": "Bearer"}
    )
    if not credentials:
        raise unauthorized
    try:
        # Explicit JWT: never change a shared client's session.
        result = supabase.auth.get_user(credentials.credentials)
    except AuthApiError as exc:
        if str(exc.status) in {"400", "401", "403", "404", "422"}:
            raise unauthorized from exc
        raise HTTPException(503, "Authentication temporarily unavailable.") from exc
    except Exception as exc:
        raise HTTPException(503, "Authentication temporarily unavailable.") from exc
    if not result or not result.user or not result.user.id:
        raise unauthorized
    request.state.authorization = f"Bearer {credentials.credentials}"
    request.state.user = result.user
    return result.user
