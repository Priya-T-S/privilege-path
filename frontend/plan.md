# PrivilegePath implementation plan

## Objective

Turn the existing FastAPI IAM-analysis prototype into a locally runnable, evidence-first security product without breaking the existing backend contracts. The first web milestone delivers a real dashboard shell and live policy-analysis workflow; later milestones add policy-backed graph construction, persistence, authentication, remediation, drift, reporting, and optional AWS read-only import.

## Current architecture

- `../backend/` remains the Python FastAPI service and the source of truth for IAM policy analysis.
- `frontend/src/app/` owns routing, query state, and application composition.
- `frontend/src/components/` owns reusable navigation, metrics, findings, and visualization primitives.
- `frontend/src/pages/` owns route-level investigation workflows.
- `frontend/src/services/` owns typed HTTP calls to the FastAPI API.
- `frontend/src/types/` owns API and domain contracts shared by views.
- `frontend/public/manus-routes.json` declares all user-facing routes for Preview tooling.
- `frontend/vite.config.ts` proxies `/api` and `/health` to the local FastAPI service on port 8000.

## First implementation slice

1. Add a strict TypeScript/Vite React application with React Router, TanStack Query, Recharts, React Flow, React Hook Form, Zod, and Lucide icons.
2. Build a dark enterprise security shell with a collapsible sidebar, top bar, responsive layout, and evidence/status language.
3. Make the dashboard live: call `/health`, analyze a representative imported policy through `/api/v1/analyze`, and render returned findings rather than hardcoded security findings.
4. Add an Analyze Policy route with a JSON editor, Zod-backed request validation, submit state, error state, and API result evidence.
5. Add an Attack Paths route backed by a typed local fixture explicitly labelled as synthetic demo data until policy-backed graph ingestion is implemented; preserve the distinction between potential graph connectivity and proven exploitability.
6. Keep route and API contracts documented and test the production build plus route manifest.

## Design direction

Three possible directions considered:

- Forensic Command Center — 0.07: dense investigation workspace with disciplined slate surfaces, cyan evidence accents, and sharp severity signals.
- Quiet Compliance Ledger — 0.05: restrained paper-like hierarchy with muted navy, amber annotations, and audit-first tables.
- Midnight Network Atlas — 0.08: map-inspired dark canvas with electric blue links and sparse graph overlays.

Chosen: **Forensic Command Center**.

- **Design movement:** modern cloud-security posture management with an editorial SOC investigation rhythm.
- **Core principles:** evidence before decoration; status is always explicit; dense information remains scannable; safe, conditional, and unresolved results never share ambiguous colors.
- **Color philosophy:** near-black charcoal and cool slate reduce glare; cyan is reserved for verified data and active navigation; amber flags review; red signals material risk; green means a check resolved safely.
- **Layout paradigm:** a persistent left investigation rail, a narrow command header, and offset content bands instead of a centered marketing grid.
- **Signature elements:** vertical cyan evidence rail, compact status chips, and numbered finding cards with statement-level provenance.
- **Interaction philosophy:** every action exposes what was sent, what was returned, and what remains unresolved; no control implies live AWS mutation.
- **Animation:** short opacity and translate transitions only for route changes, loading skeletons, and expanding evidence; no looping glow or decorative motion.
- **Typography system:** Inter for UI and IBM Plex Mono for ARNs, policy JSON, rule IDs, and evidence indexes; high-contrast numerical metrics with restrained labels.
- **Brand essence:** evidence-backed IAM risk analysis for security teams who need to move from a policy document to an explainable decision; precise, candid, operational.
- **Brand voice:** headlines state the investigation outcome; CTAs state the safe next action. Examples: “Trace the permission, not the assumption.” and “Review unresolved context before calling this a path.”
- **Wordmark & logo:** a compact split-path mark: two cyan vertical bars converge into a single white chevron beside the PrivilegePath wordmark.
- **Signature brand color:** `#22D3EE`, used sparingly for verified evidence and focus states.

## Serving and validation

The frontend uses Vite on the Webdev-managed session port. It binds to `127.0.0.1` with strict port behavior and keeps the temporary port out of package configuration. A separate FastAPI process serves the existing backend on `127.0.0.1:8000`; Vite proxies API requests in development. Production build output is `dist/`.

No live AWS credentials, cloud account mutations, fabricated findings, or automatic remediation are introduced in this slice.
