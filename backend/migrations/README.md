# PrivilegePath database migrations

The application default is PostgreSQL through `DATABASE_URL`. The initial revision creates workspace-owned users, memberships, cloud accounts, IAM inventory, policy documents, scans, findings, attack paths, remediation proposals, snapshots, and audit events.

Run locally from `backend/` after setting a PostgreSQL URL:

```powershell
$env:DATABASE_URL = "postgresql+psycopg://user:password@127.0.0.1:5432/privilegepath"
.\.venv\Scripts\python.exe -m alembic upgrade head
```

Unit tests may use a temporary SQLite engine through `create_database_engine("sqlite+pysqlite:///:memory:")`; SQLite is not the application default.
