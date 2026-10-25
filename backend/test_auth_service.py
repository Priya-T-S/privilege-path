import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

import auth_service
from auth_service import (
    AuthConfigurationError,
    LoginRequest,
    RegisterRequest,
    authenticate_token,
    hash_password,
    login_user,
    register_user,
    require_workspace_membership,
    verify_password,
)
from models import Base, User, WorkspaceMembership

PASSWORD = "correct horse battery staple"


@pytest.fixture(autouse=True)
def auth_secret(monkeypatch):
    monkeypatch.setenv("AUTH_SECRET", "test-secret-with-at-least-32-characters")


@pytest.fixture
def session():
    engine = create_engine("sqlite+pysqlite:///:memory:", future=True)
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        yield session
    engine.dispose()


def test_password_hash_is_not_reversible_and_verifies():
    encoded = hash_password(PASSWORD)
    assert PASSWORD not in encoded
    assert verify_password(PASSWORD, encoded)
    assert not verify_password("wrong password", encoded)
    assert not verify_password(PASSWORD, "not-a-valid-hash")


def test_register_login_and_token_authentication(session):
    result = register_user(session, RegisterRequest(email="Analyst@Example.com", password=PASSWORD, workspace_name="Demo"))

    assert result.token_type == "bearer"
    assert result.workspace_id
    user = authenticate_token(session, result.access_token)
    assert user.email == "analyst@example.com"

    login = login_user(session, LoginRequest(email="analyst@example.com", password=PASSWORD))
    assert authenticate_token(session, login.access_token).id == user.id


def test_duplicate_registration_is_rejected(session):
    register_user(session, RegisterRequest(email="owner@example.com", password=PASSWORD))
    with pytest.raises(ValueError, match="already exists"):
        register_user(session, RegisterRequest(email="OWNER@example.com", password=PASSWORD))


def test_workspace_membership_role_is_enforced(session):
    owner = register_user(session, RegisterRequest(email="owner@example.com", password=PASSWORD))
    viewer = User(email="viewer@example.com", password_hash=hash_password(PASSWORD))
    session.add(viewer)
    session.flush()
    session.add(WorkspaceMembership(workspace_id=owner.workspace_id, user_id=viewer.id, role="viewer"))
    session.commit()

    assert require_workspace_membership(session, owner.user_id, owner.workspace_id, "admin").role == "admin"
    assert require_workspace_membership(session, viewer.id, owner.workspace_id, "viewer").role == "viewer"
    with pytest.raises(PermissionError):
        require_workspace_membership(session, viewer.id, owner.workspace_id, "analyst")

    outsider = register_user(session, RegisterRequest(email="outsider@example.com", password=PASSWORD))
    with pytest.raises(PermissionError):
        require_workspace_membership(session, outsider.user_id, owner.workspace_id, "viewer")


def test_bad_login_and_tampered_token_are_rejected(session):
    result = register_user(session, RegisterRequest(email="owner@example.com", password=PASSWORD))
    with pytest.raises(ValueError, match="Invalid email or password"):
        login_user(session, LoginRequest(email="owner@example.com", password="wrong"))
    with pytest.raises(ValueError, match="Invalid email or password"):
        login_user(session, LoginRequest(email="nobody@example.com", password=PASSWORD))
    with pytest.raises(ValueError, match="Invalid authentication token"):
        authenticate_token(session, result.access_token + "tampered")


def test_token_signed_with_other_secret_is_rejected(session, monkeypatch):
    result = register_user(session, RegisterRequest(email="owner@example.com", password=PASSWORD))
    monkeypatch.setenv("AUTH_SECRET", "a-completely-different-secret-value-32+")
    with pytest.raises(ValueError, match="Invalid authentication token"):
        authenticate_token(session, result.access_token)


def test_expired_token_is_rejected(session, monkeypatch):
    result = register_user(session, RegisterRequest(email="owner@example.com", password=PASSWORD))
    real_time = auth_service.time.time
    monkeypatch.setattr(auth_service.time, "time", lambda: real_time() + auth_service.TOKEN_TTL_SECONDS + 1)
    with pytest.raises(ValueError, match="Invalid authentication token"):
        authenticate_token(session, result.access_token)


def test_inactive_user_token_is_rejected(session):
    result = register_user(session, RegisterRequest(email="owner@example.com", password=PASSWORD))
    session.get(User, result.user_id).is_active = False
    session.commit()
    with pytest.raises(ValueError, match="not active"):
        authenticate_token(session, result.access_token)


@pytest.mark.parametrize("secret", [None, "too-short"])
def test_missing_or_weak_secret_fails_closed_without_writes(session, monkeypatch, secret):
    if secret is None:
        monkeypatch.delenv("AUTH_SECRET", raising=False)
    else:
        monkeypatch.setenv("AUTH_SECRET", secret)
    with pytest.raises(AuthConfigurationError):
        register_user(session, RegisterRequest(email="owner@example.com", password=PASSWORD))
    assert session.scalar(select(User)) is None
