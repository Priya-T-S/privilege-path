# PrivilegePath task tracker

## Immediate frontend milestone

- [x] Create the strict React/Vite/Tailwind-style frontend package and install justified dependencies.
- [x] Add typed API service and runtime-safe domain contracts for health and policy analysis.
- [x] Build the responsive Forensic Command Center shell with collapsible sidebar and top bar.
- [x] Add a live dashboard that renders backend-derived findings and clearly labels synthetic demo graph data.
- [x] Add the Analyze Policy route with JSON validation, submit/error/loading/result states, and evidence display.
- [x] Add the Attack Paths route with interactive React Flow visualization and explicit potential/synthetic status.
- [x] Add `public/manus-routes.json`, verify the manifest, and configure the local runtime port.
- [x] Run frontend typecheck/build and verify the local Preview HTTP response.

## Backend foundation

- [x] Stabilize IAM parser explicit-deny and condition handling.
- [x] Extract a stable policy-evaluation result schema with decision, confidence, evidence, missing context, unsupported semantics, and explanations.
- [x] Add safe input limits and malformed-policy regression coverage for the supported evaluation and graph inputs.
- [x] Derive policy-backed graph edges and integrate them with the attack-path view.

## Product foundation

- [x] Add PostgreSQL-first SQLAlchemy persistence models and an Alembic migration foundation; validate the migration in an isolated SQLite smoke database.
- [x] Add authentication, workspace isolation, RBAC, and audit events before exposing persisted multi-tenant routes.
- [x] Expose authenticated workspace-scoped scan, findings, attack-path, inventory, and audit-event routes with cross-workspace regression tests.
- [x] Add a workspace-scoped scan service that persists imported policy documents, findings, graph evidence, and scan summaries transactionally.
- [x] Add frontend login/session handling and wire Dashboard, Findings, Inventory, and scan import to persisted routes.
- [x] Redesign the frontend as a professional product UI with light/dark themes and remove synthetic fixtures.
- [ ] Add workspace member management (invite, change role, remove) with admin-only audit events.
- [ ] Add login rate limiting / lockout and token revocation (logout, password change).
- [ ] Add remediation simulation, drift, hygiene, and report (JSON/CSV) APIs.
- [x] Wire each frontend route to real backend data and label unavailable capabilities honestly.
- [ ] Move the access token to an httpOnly, SameSite cookie with CSRF protection (currently sessionStorage).
- [ ] Persist identities, roles, and resources from relationship data so Inventory lists principals.
- [ ] Add Docker, CI, linting, and security-focused integration tests.
- [ ] Review and test optional read-only AWS import without changing live resources.
