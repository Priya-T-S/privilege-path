"""Local authentication primitives for workspace-scoped API access."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from functools import lru_cache
from typing import Any

from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from models import AuditEvent, User, Workspace, WorkspaceMembership


TOKEN_TTL_SECONDS = 60 * 60 * 8
SCRYPT_N = 2**14
SCRYPT_R = 8
SCRYPT_P = 1
WORKSPACE_ROLES = ("viewer", "analyst", "admin")


class AuthConfigurationError(RuntimeError):
    """Raised when authentication cannot run safely because configuration is missing."""


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=12, max_length=256)
    workspace_name: str = Field(default="Primary workspace", min_length=1, max_length=160, pattern=r"\S")


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=256)


class AuthResult(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user_id: str
    workspace_id: str


def get_auth_secret() -> bytes:
    value = os.getenv("AUTH_SECRET")
    if not value or len(value) < 32:
        raise AuthConfigurationError("AUTH_SECRET must be set to at least 32 characters.")
    return value.encode("utf-8")


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    derived = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=SCRYPT_N, r=SCRYPT_R, p=SCRYPT_P, dklen=64)
    return "scrypt$16384$8$1${salt}${digest}".format(
        salt=_b64(salt),
        digest=_b64(derived),
    )


def verify_password(password: str, encoded: str) -> bool:
    try:
        algorithm, n, r, p, salt_value, digest_value = encoded.split("$", 5)
        if algorithm != "scrypt" or (int(n), int(r), int(p)) != (SCRYPT_N, SCRYPT_R, SCRYPT_P):
            return False
        salt = _unb64(salt_value)
        expected = _unb64(digest_value)
        actual = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=int(n), r=int(r), p=int(p), dklen=len(expected))
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


@lru_cache(maxsize=1)
def _dummy_password_hash() -> str:
    """Verified against when the account does not exist so login latency does not reveal registered emails."""
    return hash_password(secrets.token_urlsafe(32))


def register_user(session: Session, request: RegisterRequest) -> AuthResult:
    get_auth_secret()  # Fail before writing anything if tokens cannot be issued.
    email = str(request.email).lower()
    if session.scalar(select(User).where(User.email == email)) is not None:
        raise ValueError("An account with this email already exists.")

    user = User(email=email, password_hash=hash_password(request.password))
    session.add(user)
    session.flush()
    workspace = Workspace(name=request.workspace_name.strip(), owner_id=user.id)
    session.add(workspace)
    session.flush()
    session.add(WorkspaceMembership(workspace_id=workspace.id, user_id=user.id, role="admin"))
    session.add(AuditEvent(workspace_id=workspace.id, actor_user_id=user.id, event_type="auth.registered", event_metadata={}))
    try:
        session.commit()
    except IntegrityError as error:
        session.rollback()
        raise ValueError("An account with this email already exists.") from error
    return _auth_result(user, workspace.id)


def login_user(session: Session, request: LoginRequest) -> AuthResult:
    email = str(request.email).lower()
    user = session.scalar(select(User).where(User.email == email))
    password_ok = verify_password(request.password, user.password_hash if user and user.password_hash else _dummy_password_hash())
    if user is None or not user.is_active or not user.password_hash or not password_ok:
        raise ValueError("Invalid email or password.")
    membership = session.scalar(select(WorkspaceMembership).where(WorkspaceMembership.user_id == user.id).order_by(WorkspaceMembership.created_at))
    if membership is None:
        raise ValueError("User has no workspace membership.")
    return _auth_result(user, membership.workspace_id)


def authenticate_token(session: Session, token: str) -> User:
    payload = _decode_token(token)
    user = session.get(User, payload["sub"])
    if user is None or not user.is_active:
        raise ValueError("User is not active.")
    return user


def require_workspace_membership(session: Session, user_id: str, workspace_id: str, minimum_role: str = "viewer") -> WorkspaceMembership:
    if minimum_role not in WORKSPACE_ROLES:
        raise ValueError(f"Unknown workspace role: {minimum_role}")
    membership = session.scalar(select(WorkspaceMembership).where(WorkspaceMembership.user_id == user_id, WorkspaceMembership.workspace_id == workspace_id))
    if membership is None or _role_rank(membership.role) < _role_rank(minimum_role):
        raise PermissionError("User is not authorized for this workspace.")
    return membership


def _auth_result(user: User, workspace_id: str) -> AuthResult:
    expires_at = int(time.time()) + TOKEN_TTL_SECONDS
    token = _encode_token({"sub": user.id, "workspace_id": workspace_id, "iat": expires_at - TOKEN_TTL_SECONDS, "exp": expires_at})
    return AuthResult(access_token=token, expires_in=TOKEN_TTL_SECONDS, user_id=user.id, workspace_id=workspace_id)


def _encode_token(payload: dict[str, Any]) -> str:
    body = _b64(json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8"))
    signature = hmac.new(get_auth_secret(), body.encode("ascii"), hashlib.sha256).digest()
    return f"{body}.{_b64(signature)}"


def _decode_token(token: str) -> dict[str, Any]:
    try:
        body, signature = token.split(".", 1)
        expected = hmac.new(get_auth_secret(), body.encode("ascii"), hashlib.sha256).digest()
        if not hmac.compare_digest(expected, _unb64(signature)):
            raise ValueError("Invalid token signature.")
        payload = json.loads(_unb64(body))
        if not isinstance(payload, dict) or not isinstance(payload.get("sub"), str) or not isinstance(payload.get("exp"), int):
            raise ValueError("Malformed token payload.")
        if payload["exp"] <= int(time.time()):
            raise ValueError("Token is expired.")
        return payload
    except (ValueError, TypeError, json.JSONDecodeError) as error:
        raise ValueError("Invalid authentication token.") from error


def _role_rank(role: str) -> int:
    return {"viewer": 1, "analyst": 2, "admin": 3}.get(role, 0)


def _b64(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).decode("ascii").rstrip("=")


def _unb64(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))
