"""HTTP-level tests for authentication and workspace isolation (SQLite, isolated per test)."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from db import get_db
from main import app
from models import Base, User, WorkspaceMembership

PASSWORD = "correct horse battery staple"
IDENTITY_ARN = "arn:aws:iam::111122223333:user/alice"
ROLE_ARN = "arn:aws:iam::111122223333:role/BuildRole"

SCAN_BODY = {
    "policies": [{"name": "alice-policy.json", "document": {"Statement": [{"Effect": "Allow", "Action": "s3:*", "Resource": "*"}]}}],
    "graph": {
        "identities": [{
            "id": "alice",
            "arn": IDENTITY_ARN,
            "policies": [{"Statement": [{"Effect": "Allow", "Action": "sts:AssumeRole", "Resource": ROLE_ARN}]}],
        }],
        "roles": [{
            "id": "build-role",
            "arn": ROLE_ARN,
            "trust_policy": {"Statement": [{"Effect": "Allow", "Principal": {"AWS": IDENTITY_ARN}, "Action": "sts:AssumeRole"}]},
        }],
        "start_identity": "alice",
    },
}


@pytest.fixture
def db_sessionmaker(monkeypatch):
    monkeypatch.setenv("AUTH_SECRET", "test-secret-with-at-least-32-characters")
    engine = create_engine("sqlite+pysqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool, future=True)
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    def override_get_db():
        session = factory()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    yield factory
    app.dependency_overrides.clear()
    engine.dispose()


@pytest.fixture
def client(db_sessionmaker):
    with TestClient(app) as test_client:
        yield test_client


def register(client: TestClient, email: str) -> dict:
    response = client.post("/api/v1/auth/register", json={"email": email, "password": PASSWORD, "workspace_name": f"{email} ws"})
    assert response.status_code == 201, response.text
    return response.json()


def auth(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def ws_url(workspace_id: str, suffix: str = "") -> str:
    return f"/api/v1/workspaces/{workspace_id}{suffix}"


# ---------- Authentication endpoints ----------


def test_register_login_me_flow(client):
    registered = register(client, "Alice@Example.com")
    assert registered["token_type"] == "bearer"

    login = client.post("/api/v1/auth/login", json={"email": "alice@example.com", "password": PASSWORD})
    assert login.status_code == 200
    me = client.get("/api/v1/auth/me", headers=auth(login.json()["access_token"]))
    assert me.status_code == 200
    body = me.json()
    assert body["email"] == "alice@example.com"
    assert body["workspaces"] == [{"workspace_id": registered["workspace_id"], "name": "Alice@Example.com ws", "role": "admin"}]
    assert "password_hash" not in me.text


def test_register_rejects_duplicates_weak_passwords_and_bad_emails(client):
    register(client, "alice@example.com")
    assert client.post("/api/v1/auth/register", json={"email": "ALICE@example.com", "password": PASSWORD}).status_code == 409
    assert client.post("/api/v1/auth/register", json={"email": "bob@example.com", "password": "short"}).status_code == 422
    assert client.post("/api/v1/auth/register", json={"email": "not-an-email", "password": PASSWORD}).status_code == 422


def test_login_failures_are_uniform(client):
    register(client, "alice@example.com")
    wrong_password = client.post("/api/v1/auth/login", json={"email": "alice@example.com", "password": "wrong-password"})
    unknown_user = client.post("/api/v1/auth/login", json={"email": "nobody@example.com", "password": PASSWORD})
    assert wrong_password.status_code == unknown_user.status_code == 401
    assert wrong_password.json() == unknown_user.json()


@pytest.mark.parametrize("headers", [{}, {"Authorization": "Bearer garbage"}, {"Authorization": "Basic abc"}, {"Authorization": "Bearer "}])
def test_me_requires_valid_token(client, headers):
    assert client.get("/api/v1/auth/me", headers=headers).status_code in (401, 403)


def test_missing_auth_secret_returns_503_and_writes_nothing(client, db_sessionmaker, monkeypatch):
    monkeypatch.delenv("AUTH_SECRET")
    response = client.post("/api/v1/auth/register", json={"email": "alice@example.com", "password": PASSWORD})
    assert response.status_code == 503
    with db_sessionmaker() as session:
        assert session.scalar(select(User)) is None


def test_public_analysis_contracts_are_preserved(client):
    assert client.get("/health").json() == {"status": "ok", "service": "PrivilegePath"}
    analyzed = client.post("/api/v1/analyze", json={"policy": {"Statement": [{"Effect": "Allow", "Action": "*", "Resource": "*"}]}})
    assert analyzed.status_code == 200
    assert analyzed.json()["finding_count"] >= 1


# ---------- Workspace routes ----------


def test_scan_lifecycle_within_own_workspace(client):
    alice = register(client, "alice@example.com")
    headers, ws = auth(alice["access_token"]), alice["workspace_id"]

    created = client.post(ws_url(ws, "/scans"), json=SCAN_BODY, headers=headers)
    assert created.status_code == 201, created.text
    scan_id = created.json()["scan_id"]
    assert created.json()["finding_count"] == 2
    assert created.json()["path_count"] == 1

    assert client.get(ws_url(ws, "/scans"), headers=headers).json()["total"] == 1
    assert client.get(ws_url(ws, f"/scans/{scan_id}"), headers=headers).json()["status"] == "completed"
    assert client.get(ws_url(ws, "/findings"), params={"scan_id": scan_id}, headers=headers).json()["total"] == 2
    paths = client.get(ws_url(ws, "/attack-paths"), headers=headers).json()
    assert paths["total"] == 1 and paths["attack_paths"][0]["steps"]
    inventory = client.get(ws_url(ws, "/inventory"), headers=headers).json()
    assert [p["name"] for p in inventory["policy_documents"]] == ["alice-policy.json"]

    events = client.get(ws_url(ws, "/audit-events"), headers=headers).json()
    assert {e["event_type"] for e in events["audit_events"]} == {"auth.registered", "scan.created"}


def test_client_supplied_workspace_id_in_body_is_ignored(client):
    alice = register(client, "alice@example.com")
    bob = register(client, "bob@example.com")
    body = {**SCAN_BODY, "workspace_id": bob["workspace_id"]}

    created = client.post(ws_url(alice["workspace_id"], "/scans"), json=body, headers=auth(alice["access_token"]))
    assert created.status_code == 201
    assert client.get(ws_url(bob["workspace_id"], "/scans"), headers=auth(bob["access_token"])).json()["total"] == 0


@pytest.mark.parametrize("suffix", ["", "/summary", "/scans", "/findings", "/attack-paths", "/inventory", "/audit-events"])
def test_user_cannot_read_another_workspace(client, suffix):
    alice = register(client, "alice@example.com")
    bob = register(client, "bob@example.com")
    assert client.post(ws_url(alice["workspace_id"], "/scans"), json=SCAN_BODY, headers=auth(alice["access_token"])).status_code == 201

    response = client.get(ws_url(alice["workspace_id"], suffix), headers=auth(bob["access_token"]))
    assert response.status_code == 403
    assert "alice-policy" not in response.text


def test_user_cannot_create_scan_in_another_workspace(client, db_sessionmaker):
    alice = register(client, "alice@example.com")
    bob = register(client, "bob@example.com")
    response = client.post(ws_url(alice["workspace_id"], "/scans"), json=SCAN_BODY, headers=auth(bob["access_token"]))
    assert response.status_code == 403
    assert client.get(ws_url(alice["workspace_id"], "/scans"), headers=auth(alice["access_token"])).json()["total"] == 0


def test_scan_ids_from_another_workspace_are_not_resolvable(client):
    alice = register(client, "alice@example.com")
    bob = register(client, "bob@example.com")
    scan_id = client.post(ws_url(alice["workspace_id"], "/scans"), json=SCAN_BODY, headers=auth(alice["access_token"])).json()["scan_id"]
    bob_headers, bob_ws = auth(bob["access_token"]), bob["workspace_id"]

    # Bob queries his own workspace but names Alice's scan: nothing must leak.
    assert client.get(ws_url(bob_ws, f"/scans/{scan_id}"), headers=bob_headers).status_code == 404
    assert client.get(ws_url(bob_ws, "/findings"), params={"scan_id": scan_id}, headers=bob_headers).json()["total"] == 0
    assert client.get(ws_url(bob_ws, "/attack-paths"), params={"scan_id": scan_id}, headers=bob_headers).json()["total"] == 0
    assert client.get(ws_url(bob_ws, "/findings"), headers=bob_headers).json()["total"] == 0
    bob_events = client.get(ws_url(bob_ws, "/audit-events"), headers=bob_headers).json()["audit_events"]
    assert all(event["event_type"] != "scan.created" for event in bob_events)


def test_nonexistent_workspace_and_member_denial_look_identical(client):
    alice = register(client, "alice@example.com")
    bob = register(client, "bob@example.com")
    missing = client.get(ws_url("00000000-0000-0000-0000-000000000000", "/scans"), headers=auth(bob["access_token"]))
    foreign = client.get(ws_url(alice["workspace_id"], "/scans"), headers=auth(bob["access_token"]))
    assert missing.status_code == foreign.status_code == 403
    assert missing.json() == foreign.json()


def test_workspace_routes_require_authentication(client):
    alice = register(client, "alice@example.com")
    for suffix in ["/scans", "/findings", "/attack-paths", "/inventory", "/audit-events"]:
        assert client.get(ws_url(alice["workspace_id"], suffix)).status_code == 401
    assert client.post(ws_url(alice["workspace_id"], "/scans"), json=SCAN_BODY).status_code == 401


def test_minimum_role_is_enforced_for_viewers(client, db_sessionmaker):
    alice = register(client, "alice@example.com")
    viewer = register(client, "viewer@example.com")
    with db_sessionmaker() as session:
        session.add(WorkspaceMembership(workspace_id=alice["workspace_id"], user_id=viewer["user_id"], role="viewer"))
        session.commit()
    headers, ws = auth(viewer["access_token"]), alice["workspace_id"]

    assert client.get(ws_url(ws, "/scans"), headers=headers).status_code == 200
    assert client.get(ws_url(ws, "/findings"), headers=headers).status_code == 200
    assert client.post(ws_url(ws, "/scans"), json=SCAN_BODY, headers=headers).status_code == 403
    assert client.get(ws_url(ws, "/audit-events"), headers=headers).status_code == 403


def test_scan_input_validation(client):
    alice = register(client, "alice@example.com")
    headers, ws = auth(alice["access_token"]), alice["workspace_id"]
    oversized = {"policies": [{"name": "big.json", "document": {"Statement": [{"Effect": "Allow", "Action": "s3:GetObject", "Resource": "x" * 70000}]}}]}
    no_statement = {"policies": [{"name": "empty.json", "document": {"Version": "2012-10-17"}}]}
    bad_source = {**SCAN_BODY, "source": "aws-live"}
    for body in (oversized, no_statement, bad_source, {"policies": []}):
        assert client.post(ws_url(ws, "/scans"), json=body, headers=headers).status_code == 422
    assert client.get(ws_url(ws, "/scans"), params={"limit": 10000}, headers=headers).status_code == 422


def test_summary_reports_latest_scan_counts(client):
    alice = register(client, "alice@example.com")
    headers, ws = auth(alice["access_token"]), alice["workspace_id"]
    empty = client.get(ws_url(ws, "/summary"), headers=headers).json()
    assert empty["scan_count"] == 0 and empty["latest_scan"] is None and empty["latest_severity_counts"] == {}

    client.post(ws_url(ws, "/scans"), json=SCAN_BODY, headers=headers)
    summary = client.get(ws_url(ws, "/summary"), headers=headers).json()
    assert summary["scan_count"] == 1
    assert summary["policy_document_count"] == 1
    assert summary["latest_severity_counts"] == {"high": 1, "medium": 1}
    assert sum(summary["latest_path_status_counts"].values()) == 1

    finding = client.get(ws_url(ws, "/findings"), headers=headers).json()["findings"][0]
    assert finding["evidence"]["policy_name"] == "alice-policy.json"
