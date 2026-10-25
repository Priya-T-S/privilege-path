# PrivilegePath project progress

## Completed milestones

- Repository inspection completed. The project began as a Python FastAPI prototype with an empty frontend.
- Backend IAM stabilization completed: policy evaluator added, relevant explicit-deny handling corrected, condition/unresolved semantics introduced, and regression suite expanded from 6 to 12 tests.
- All 12 backend tests pass; backend modules compile; direct route-handler smoke tests pass.
- Frontend directory adopted as a Manus-managed website with server and database capabilities enabled. Managed project resource: `wdp_ac74f8251bb8e940626c489a`.
- Frontend plan and outcome checklist created in `frontend/plan.md` and `frontend/TODO.md`.

## Current milestone

Milestone 7: wire the frontend to authenticated, persisted workspace data (login, scan import, scan history, findings) and replace placeholder pages with real backend data.

## Files created or modified this milestone

- `frontend/manus-webdev.json` created by Webdev initialization.
- `frontend/plan.md`
- `frontend/TODO.md`
- `PROJECT_PROGRESS.md`
- `TASKS.md`
- Frontend source files under `frontend/src/` and managed dependency manifests.
- `backend/policy_service.py`, `backend/graph_engine.py`, `backend/test_policy_service.py`, and `backend/test_graph_engine.py`.

## Architecture decisions

- Preserve backend API contracts and use FastAPI as the analysis source of truth.
- Keep frontend routes typed and service calls centralized.
- Use live backend-derived metrics and findings; synthetic graph fixtures must be explicitly labelled.
- Use Vite proxying for local FastAPI access rather than embedding absolute internal host URLs.
- Managed website development is enabled, but no publication or live cloud changes are authorized.

## Tests and results

- Backend: `backend\\.venv\\Scripts\\python.exe -m pytest -q` -> 12 passed.
- Backend compile: `backend\\.venv\\Scripts\\python.exe -m py_compile ...` -> passed.
- Route handlers: direct smoke test -> passed.
- Frontend strict TypeScript and production build pass.
- Frontend Preview verification passed: FastAPI health 200, Vite HTML 200 on port 5173, route manifest 200 with 9 routes, and `/api/v1/analyze` proxy returned live findings.

## Known bugs and limitations

- Starlette `TestClient` now runs via `httpx` (pinned in `requirements.txt`); Starlette emits a deprecation warning recommending `httpx2`.
- Backend is still a supported IAM subset, not complete AWS authorization equivalence.
- `/api/v1/paths` still accepts manually supplied relationships for backward compatibility; `/api/v1/iam/graph` now derives supported AssumeRole edges from policy documents.
- Authentication and workspace isolation are implemented in the backend (see milestone below); the frontend does not yet log in or call persisted routes.
- No remediation simulation, drift, reports, or AWS import yet.

## Completed next milestone

Formalized the backend evaluation result schema in `backend/policy_service.py` and exposed the non-breaking `POST /api/v1/iam/evaluate` route. The response includes decision, confidence, applicable allow/deny evidence, unresolved statements, missing context, unsupported semantics, explanations, and policy sources evaluated. Supported combination checks cover identity policies, trust policies, permission boundaries, organization policies, session policies, and resource-policy limitations. Backend coverage is now 20 passing tests.

The new route was smoke-tested directly on port 8000 and through the Vite proxy on port 5173 with an `allowed` result and structured evidence.

## Completed graph milestone

Added `backend/graph_engine.py` and `POST /api/v1/iam/graph`. The bounded graph derives AssumeRole edges from identity policies and role trust policies, preserves candidate evidence and warnings, classifies potential/conditional/blocked paths, limits node/path input, and returns explicit limitations. The Attack Paths frontend route now consumes this endpoint through the Vite proxy. Backend coverage is 24 passing tests; frontend typecheck and production build pass; all 9 frontend routes return 200 from Vite.

## Completed persistence milestone

Added SQLAlchemy 2 models in `backend/models.py`, PostgreSQL-first configuration in `backend/db.py`, dependency pins in `backend/requirements.txt`, `.env.example`, Alembic configuration and environment, and revision `0001_initial_schema`. The metadata covers users, workspaces, memberships, cloud accounts, IAM inventory, policy documents, scans, findings, attack paths, remediation proposals, snapshots, and audit events. The isolated persistence test passes, and a temporary SQLite migration smoke test upgraded to `head` and created 17 tables with no missing required tables. No production database was created or modified.

## Next milestone

Implement secure local authentication primitives, membership-aware workspace dependencies, and audit event recording. Keep persisted scan routes inaccessible until those dependencies are enforced.

## Completed scan persistence milestone

Extracted the static analyzer into `backend/analysis_service.py` and added `backend/scan_service.py`. `persist_scan()` verifies the workspace, stores imported policy documents with canonical SHA-256 fingerprints, persists analyzer findings and policy-backed graph paths in one transaction, and returns a durable scan summary. The service remains internal until authentication and membership authorization are in place. Backend coverage is now 27 passing tests.

## Completed authentication and workspace isolation milestone

`email-validator==2.3.0` is installed in `backend/.venv`. The three original auth test failures were caused by test fixtures using the reserved `.test` TLD (rejected by `email-validator`) and by a test inserting a duplicate membership row that violates `uq_workspace_membership`; both were fixed in the tests.

Hardening in `backend/auth_service.py`:
- `AUTH_SECRET` (>= 32 chars) is required from the environment; a missing or weak secret raises `AuthConfigurationError`, registration fails before any write, and routes return 503.
- Login verifies against a dummy scrypt hash for unknown emails to avoid timing-based account enumeration; all login failures return an identical 401.
- Token payloads must contain a string `sub` and integer `exp`; `iat` added. Stored hashes with unexpected scrypt parameters are rejected.
- Registration writes an `auth.registered` audit event in the same transaction.

New modules:
- `backend/auth_dependencies.py`: `get_current_user`, `require_workspace_role(minimum_role)`, `get_workspace_membership`. Non-member and non-existent workspaces return the same 403.
- `backend/api_routes.py`: `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, and workspace routes under `/api/v1/workspaces/{workspace_id}`: `GET ""`, `POST /scans` (analyst+), `GET /scans`, `GET /scans/{scan_id}`, `GET /findings`, `GET /attack-paths`, `GET /inventory`, `GET /audit-events` (admin). Every query filters by the membership-resolved workspace; findings and paths are joined through `Scan`. Any `workspace_id` in a request body is ignored. Pagination is bounded (max 200).
- `backend/scan_service.py`: policy documents capped at 64 KiB canonical JSON and must contain a non-empty `Statement`; `persist_scan()` accepts `actor_user_id` and writes a `scan.created` audit event in the scan transaction. `source` on authenticated routes is restricted to `import`.

Verification:
- `pytest -q`: 60 passed (1 Starlette `httpx` deprecation warning).
- Isolation tests were mutation-checked: removing the workspace filter from scan/finding queries makes `test_scan_ids_from_another_workspace_are_not_resolvable` fail.
- `py_compile` on all backend modules and migrations: passed.
- Frontend `pnpm run typecheck`: passed. `pnpm run build`: passed (existing >500 kB chunk warning).
- Live smoke test (uvicorn + Alembic-migrated throwaway SQLite DB, real HTTP): 21/21 checks passed, covering health, analyze, register, duplicate register, login, bad login, `/me`, scan create/list, findings, audit events, cross-workspace 403s on every route, and cross-workspace scan-ID 404.

No PostgreSQL instance was available locally, so PostgreSQL was not exercised; SQLite was used only for isolated tests and the smoke run. No schema change was required, so no new Alembic revision was added.

## Remaining tasks

See `TASKS.md` for the full sequence. The immediate next task is frontend authentication and wiring the dashboard, findings, and inventory pages to persisted workspace routes.

## Resume commands

```powershell
cd C:\Users\priya\OneDrive\Desktop\cyber2\PrivilegePath\backend
.\\.venv\\Scripts\\python.exe -m pytest -q
cd ..\\frontend
pnpm install
pnpm run build
pnpm run dev -- --host 127.0.0.1 --strictPort
```

To run the API with authentication, install `requirements.txt`, set `DATABASE_URL` and `AUTH_SECRET` (>= 32 random characters, e.g. `python -c "import secrets; print(secrets.token_urlsafe(48))"`), then run `alembic upgrade head` before starting uvicorn.
