/** Contracts for the authenticated, workspace-scoped backend routes (backend/api_routes.py). */

export type WorkspaceRole = 'viewer' | 'analyst' | 'admin'
export type Severity = 'critical' | 'high' | 'medium' | 'low'
export type PathStatus = 'potential' | 'conditional' | 'blocked' | 'unresolved'

export interface AuthResult {
  access_token: string
  token_type: 'bearer'
  expires_in: number
  user_id: string
  workspace_id: string
}

export interface WorkspaceMembership {
  workspace_id: string
  name: string
  role: WorkspaceRole
}

export interface CurrentUser {
  id: string
  email: string
  workspaces: WorkspaceMembership[]
}

export interface Page {
  total: number
  limit: number
  offset: number
}

export interface ScanSummary {
  source: string
  policy_count: number
  finding_count?: number
  path_count?: number
  graph?: {
    nodes_analyzed: number
    relationships_analyzed: number
    paths_found: number
  }
}

export interface Scan {
  id: string
  status: string
  source: string
  summary: ScanSummary
  created_at: string | null
}

export interface ScanPage extends Page {
  scans: Scan[]
}

export interface Finding {
  id: string
  scan_id: string
  rule_id: string
  severity: string
  title: string
  status: string
  evidence: {
    policy_document_id?: string
    policy_name?: string
    detail?: string
  }
  created_at: string | null
}

export interface FindingPage extends Page {
  findings: Finding[]
}

export interface AttackPathStep {
  order: number
  from_id: string
  to_id: string
  relationship: string
  status: string
  evidence: Record<string, unknown>
}

export interface AttackPath {
  id: string
  scan_id: string
  status: string
  target_id: string
  explanation: string
  evidence: { path?: string[] }
  steps: AttackPathStep[]
  created_at: string | null
}

export interface AttackPathPage extends Page {
  attack_paths: AttackPath[]
}

export interface PolicyDocumentSummary {
  id: string
  name: string
  sha256: string
  source: string
  created_at: string | null
}

export interface Inventory {
  policy_documents: PolicyDocumentSummary[]
  identities: { id: string; arn: string; name: string; type: string; sensitive: boolean }[]
  roles: { id: string; arn: string; name: string; sensitive: boolean }[]
  resources: { id: string; arn: string; name: string; type: string; sensitive: boolean }[]
  limit: number
}

export interface AuditEvent {
  id: string
  event_type: string
  actor_user_id: string | null
  metadata: Record<string, unknown>
  created_at: string | null
}

export interface AuditEventPage extends Page {
  audit_events: AuditEvent[]
}

export interface WorkspaceSummary {
  scan_count: number
  policy_document_count: number
  latest_scan: Scan | null
  latest_severity_counts: Partial<Record<string, number>>
  latest_path_status_counts: Partial<Record<string, number>>
}

export interface ScanImportPolicy {
  name: string
  document: Record<string, unknown>
}

export interface ScanImportRequest {
  policies: ScanImportPolicy[]
  graph?: Record<string, unknown>
}

export interface ScanImportResult {
  scan_id: string
  policy_document_ids: string[]
  finding_count: number
  path_count: number
  summary: ScanSummary
}
