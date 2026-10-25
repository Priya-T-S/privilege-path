import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from models import AttackPath, Base, Finding, PolicyDocument, Scan, User, Workspace
from scan_service import ScanImportRequest, persist_scan

IDENTITY_ARN = "arn:aws:iam::111122223333:user/alice"
ROLE_ARN = "arn:aws:iam::111122223333:role/BuildRole"


def make_session():
    engine = create_engine("sqlite+pysqlite:///:memory:", future=True)
    Base.metadata.create_all(engine)
    return engine, Session(engine)


def make_request(workspace_id: str) -> ScanImportRequest:
    return ScanImportRequest(
        workspace_id=workspace_id,
        policies=[{
            "name": "alice-policy.json",
            "document": {"Statement": [{"Effect": "Allow", "Action": "s3:*", "Resource": "*"}]},
        }],
        graph={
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
    )


def test_persist_scan_writes_policy_findings_and_paths_atomically():
    engine, session = make_session()
    user = User(email="owner@example.test", password_hash="hash")
    session.add(user)
    session.flush()
    workspace = Workspace(name="Security workspace", owner_id=user.id)
    session.add(workspace)
    session.commit()

    result = persist_scan(session, make_request(workspace.id))

    assert result.finding_count == 2
    assert result.path_count == 1
    assert session.scalar(select(Scan).where(Scan.id == result.scan_id)).status == "completed"
    assert session.scalar(select(PolicyDocument).where(PolicyDocument.workspace_id == workspace.id)) is not None
    assert len(session.scalars(select(Finding).where(Finding.scan_id == result.scan_id)).all()) == 2
    assert len(session.scalars(select(AttackPath).where(AttackPath.scan_id == result.scan_id)).all()) == 1

    # Read back from a fresh session: the stored summary must include the final counts.
    with Session(engine) as fresh:
        stored = fresh.get(Scan, result.scan_id).summary
    assert stored["finding_count"] == 2
    assert stored["path_count"] == 1
    session.close()
    engine.dispose()


def test_persist_scan_rejects_unknown_workspace_without_writes():
    _, session = make_session()

    with pytest.raises(ValueError, match="Workspace does not exist"):
        persist_scan(session, make_request("missing-workspace"))

    assert session.scalar(select(Scan).where(Scan.workspace_id == "missing-workspace")) is None
