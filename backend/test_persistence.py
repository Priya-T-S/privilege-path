from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import Session

from models import Base, User, Workspace, WorkspaceMembership


def test_metadata_creates_workspace_owned_schema_in_isolated_sqlite():
    engine = create_engine("sqlite+pysqlite:///:memory:", future=True)
    Base.metadata.create_all(engine)

    tables = set(inspect(engine).get_table_names())
    assert {"users", "workspaces", "workspace_memberships", "scans", "findings", "attack_paths", "audit_events"}.issubset(tables)

    with Session(engine) as session:
        user = User(email="analyst@example.test", password_hash="not-a-password")
        session.add(user)
        session.flush()
        workspace = Workspace(name="Local Workspace", owner_id=user.id)
        session.add(workspace)
        session.flush()
        session.add(WorkspaceMembership(workspace_id=workspace.id, user_id=user.id, role="admin"))
        session.commit()

        assert session.query(User).count() == 1
        assert session.query(Workspace).count() == 1
        assert session.query(WorkspaceMembership).count() == 1
