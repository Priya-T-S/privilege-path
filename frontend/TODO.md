# PrivilegePath outcome checklist

## IAM analysis foundation

- [x] The existing backend preserves `GET /health`, `POST /api/v1/analyze`, `POST /api/v1/paths`, and `POST /api/v1/iam/relationships`.
  - Evidence: backend route smoke tests and 12 passing parser tests.
- [x] The supported IAM subset distinguishes relevant explicit denies from unrelated denies and reports conditional or unsupported evaluation as unresolved/reviewable.
  - Evidence: `backend/policy_evaluator.py`, `backend/iam_parser.py`, and deny/condition regressions.
- [ ] The policy evaluation response exposes a stable decision, confidence, evidence, applicable allows and denies, missing context, unsupported semantics, and explanations for supported identity/trust, boundary, SCP, session, and resource-policy inputs.
- [ ] Malformed-policy, cross-account, permission-boundary, organization-restriction, unsupported-operator, and missing-context tests cover safe, unsafe, conditional, and unresolved results.

## Policy-backed graph analysis

- [ ] Imported users, roles, groups, policies, resources, accounts, and trust relationships become graph entities with evidence-backed edges.
- [ ] Graph traversal has node/edge/input limits, cycle detection, configurable depth, target filtering, risk prioritization, and explicit confirmed/potential/conditional/blocked/unresolved path statuses.
- [ ] The graph never represents connectivity alone as confirmed exploitability.

## Functional web application

- [ ] The managed React/Vite frontend has a responsive dark enterprise security shell with a collapsible sidebar, top navigation, workspace context, accessible contrast, and status language.
- [ ] Dashboard metrics and findings derive from live backend responses or are explicitly labelled synthetic demo data.
- [ ] Policy import/analysis provides JSON validation, loading/error states, returned findings, statement evidence, and a clear limitation notice.
- [ ] Attack-path visualization is interactive and labels synthetic demo edges until policy-backed graph ingestion is available.
- [ ] Findings, identities, policies, attack paths, remediations, drift, reports, scan history, and audit views are routed and incrementally wired to real services.

## Persistence, security, and delivery

- [ ] PostgreSQL persistence uses SQLAlchemy 2 and Alembic with workspace-owned records, constraints, indexes, scan history, evidence, and audit events.
- [ ] Authentication includes secure password storage or an approved managed provider, sessions, logout, current-user, workspace membership, RBAC, isolation, rate limiting, and audit logging.
- [ ] Remediation is proposed and simulated locally; it never automatically changes live AWS resources.
- [ ] JSON and CSV reports, permission drift, and identity hygiene operate from persisted analysis snapshots.
- [ ] Docker, environment variables, linting, type checks, frontend/backend tests, and CI are documented and run in clean local workflows.
- [ ] No live AWS integration, deployment, commit, or push occurs without explicit user approval.
