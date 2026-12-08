# PrivilegePath

PrivilegePath is an IAM security analysis tool that parses AWS-style identity and resource policies, evaluates privilege paths, detects over-permissive access, and surfaces attack paths across roles and principals. It runs entirely on-premises — no data leaves your machine.

---

## Features

- **Policy evaluation** — decision engine with explicit-deny precedence, condition handling, permission boundaries, trust policies, and SCPs
- **Attack path graph** — derives AssumeRole edges from identity and trust policies; classifies paths as potential, conditional, or blocked
- **Scan persistence** — stores policy documents (SHA-256 fingerprinted), findings, and graph evidence per workspace in a transactional scan record
- **Multi-tenant workspaces** — workspace isolation with RBAC (viewer / analyst / admin), JWT authentication, and audit events
- **Frontend UI** — React dashboard with scan history, severity meters, findings table, attack-path visualization, inventory, and audit log; light/dark theme

---

## Tech stack

| Layer | Technology |
|---|---|
| Backend | Python 3.12, FastAPI, SQLAlchemy 2, Alembic, NetworkX |
| Database | PostgreSQL (SQLite for local dev/tests) |
| Frontend | React 19, Vite, TypeScript, Tailwind CSS 4, React Query, React Flow, Recharts |
| Auth | scrypt password hashing, JWT (HS256) |
| Tests | pytest (62 tests) |

---

## Project structure

```
PrivilegePath/
├── backend/
│   ├── main.py                  # FastAPI app entry point
│   ├── api_routes.py            # All authenticated routes
│   ├── auth_service.py          # Registration, login, JWT
│   ├── auth_dependencies.py     # FastAPI dependency injectors (RBAC)
│   ├── analysis_service.py      # Static IAM policy analyzer
│   ├── scan_service.py          # Scan persistence (documents, findings, paths)
│   ├── policy_service.py        # Policy evaluation result schema
│   ├── graph_engine.py          # Attack path graph derivation
│   ├── iam_parser.py            # IAM policy parser
│   ├── policy_evaluator.py      # Core allow/deny evaluation logic
│   ├── models.py                # SQLAlchemy ORM models
│   ├── db.py                    # Database configuration
│   ├── migrations/              # Alembic revisions
│   ├── requirements.txt
│   └── test_*.py                # 62 pytest tests
└── frontend/
    ├── src/
    │   ├── lib/                 # API client, auth context, session, theme
    │   └── routes/              # One file per page route
    ├── index.html
    ├── vite.config.ts
    └── package.json
```

---

## Getting started

### Prerequisites

- Python 3.12+
- Node.js 20+ and [pnpm](https://pnpm.io/)
- PostgreSQL (or use SQLite for local development)

### Backend setup

```bash
cd backend

# Create and activate a virtual environment
python -m venv .venv
.venv\Scripts\activate        # Windows
# source .venv/bin/activate   # macOS / Linux

# Install dependencies
pip install -r requirements.txt

# Configure environment
cp .env.example .env
# Edit .env — set DATABASE_URL and AUTH_SECRET (minimum 32 random characters)
# Generate a secret: python -c "import secrets; print(secrets.token_urlsafe(48))"

# Run database migrations
alembic upgrade head

# Start the API server
uvicorn main:app --reload --port 8000
```

The API will be available at `http://127.0.0.1:8000`. Interactive docs at `/docs`.

### Frontend setup

```bash
cd frontend
pnpm install
pnpm run dev -- --host 127.0.0.1 --strictPort
```

The frontend runs at `http://127.0.0.1:5173` and proxies `/api` requests to the backend on port 8000.

### Running tests

```bash
cd backend
.venv\Scripts\python.exe -m pytest -q
```

---

## API overview

| Method | Route | Description |
|---|---|---|
| POST | `/api/v1/auth/register` | Create an account |
| POST | `/api/v1/auth/login` | Obtain a JWT |
| GET | `/api/v1/auth/me` | Current user |
| GET | `/api/v1/workspaces/{id}` | Workspace detail |
| POST | `/api/v1/workspaces/{id}/scans` | Run and persist a scan |
| GET | `/api/v1/workspaces/{id}/scans` | Scan history |
| GET | `/api/v1/workspaces/{id}/findings` | Findings (filterable by severity) |
| GET | `/api/v1/workspaces/{id}/attack-paths` | Persisted attack paths |
| GET | `/api/v1/workspaces/{id}/inventory` | Policy document inventory |
| GET | `/api/v1/workspaces/{id}/audit-events` | Audit log (admin only) |
| POST | `/api/v1/analyze` | Stateless policy analysis (no auth required) |
| POST | `/api/v1/iam/evaluate` | Detailed evaluation with evidence |
| POST | `/api/v1/iam/graph` | Attack path graph from policy documents |

---

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Yes | SQLAlchemy connection string, e.g. `postgresql+psycopg://user:pass@localhost/privilegepath` |
| `AUTH_SECRET` | Yes | JWT signing secret, minimum 32 characters |

For local SQLite testing only: `sqlite:///path/to/file.db` works but is not recommended for production.

---

## Roadmap

- [ ] Workspace member management (invite, role change, remove)
- [ ] Login rate limiting and token revocation
- [ ] Remediation simulation and drift detection
- [ ] JSON / CSV report exports
- [ ] Move auth token to httpOnly SameSite cookie with CSRF protection
- [ ] Principal inventory from relationship data
- [ ] Docker and CI pipeline
- [ ] Read-only AWS IAM import

---

## License

MIT
