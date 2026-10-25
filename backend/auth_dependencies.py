"""FastAPI dependencies that enforce authentication and workspace membership.

Workspace IDs arriving from the client are never trusted on their own: every
workspace-scoped route resolves a membership row for the authenticated user
and downstream queries must filter by ``membership.workspace_id``.
"""

from __future__ import annotations

from collections.abc import Callable

from fastapi import Depends, HTTPException, Path, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from auth_service import WORKSPACE_ROLES, AuthConfigurationError, authenticate_token, require_workspace_membership
from db import get_db
from models import User, WorkspaceMembership

bearer_scheme = HTTPBearer(auto_error=False)

_UNAUTHENTICATED = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Authentication required.",
    headers={"WWW-Authenticate": "Bearer"},
)
# Same response for "workspace does not exist" and "not a member" so workspace IDs cannot be probed.
_FORBIDDEN = HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized for this workspace.")


def auth_unavailable() -> HTTPException:
    return HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Authentication is not configured on this server.")


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    session: Session = Depends(get_db),
) -> User:
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise _UNAUTHENTICATED
    try:
        return authenticate_token(session, credentials.credentials)
    except AuthConfigurationError as error:
        raise auth_unavailable() from error
    except ValueError as error:
        raise _UNAUTHENTICATED from error


def require_workspace_role(minimum_role: str) -> Callable[..., WorkspaceMembership]:
    """Build a dependency that resolves the caller's membership for the ``workspace_id`` path parameter."""
    if minimum_role not in WORKSPACE_ROLES:
        raise ValueError(f"Unknown workspace role: {minimum_role}")

    def dependency(
        workspace_id: str = Path(..., min_length=1, max_length=36),
        user: User = Depends(get_current_user),
        session: Session = Depends(get_db),
    ) -> WorkspaceMembership:
        try:
            return require_workspace_membership(session, user.id, workspace_id, minimum_role)
        except PermissionError as error:
            raise _FORBIDDEN from error

    return dependency


get_workspace_membership = require_workspace_role("viewer")
