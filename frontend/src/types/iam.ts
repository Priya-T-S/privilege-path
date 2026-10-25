export type Severity = 'critical' | 'high' | 'medium' | 'low'
export type FindingStatus = 'verified' | 'potential' | 'conditional' | 'blocked' | 'unresolved'

export interface HealthResponse {
  status: string
  service: string
}

export interface PolicyFinding {
  rule_id: string
  severity: string
  title: string
  evidence: string
}

export interface AnalyzeResponse {
  finding_count: number
  findings: PolicyFinding[]
  note: string
}

export interface GraphEdge {
  from_id: string
  to_id: string
  relationship: string
  status: FindingStatus
  evidence: Record<string, unknown>
}

export interface GraphPath {
  path: string[]
  steps: GraphEdge[]
  target: string
  status: FindingStatus
  note: string
}

export interface GraphNode {
  id: string
  name: string
  arn: string | null
  type: 'user' | 'role' | 'group' | 'resource' | 'account'
  sensitive: boolean
}

export interface GraphResponse {
  start_identity: string
  nodes_analyzed: number
  relationships_analyzed: number
  paths_found: number
  nodes: GraphNode[]
  relationships: GraphEdge[]
  paths: GraphPath[]
  analysis_type: 'policy_backed_relationship_graph'
  limitations: string[]
}

export const DEFAULT_GRAPH_REQUEST = {
  identities: [{
    id: 'alice',
    arn: 'arn:aws:iam::111122223333:user/alice',
    name: 'Alice',
    type: 'user' as const,
    policies: [{
      Version: '2012-10-17',
      Statement: [{
        Effect: 'Allow',
        Action: 'sts:AssumeRole',
        Resource: 'arn:aws:iam::111122223333:role/BuildRole',
      }],
    }],
  }],
  roles: [{
    id: 'build-role',
    arn: 'arn:aws:iam::111122223333:role/BuildRole',
    name: 'BuildRole',
    trust_policy: {
      Version: '2012-10-17',
      Statement: [{
        Effect: 'Allow',
        Principal: { AWS: 'arn:aws:iam::111122223333:user/alice' },
        Action: 'sts:AssumeRole',
      }],
    },
  }],
  start_identity: 'alice',
  max_depth: 5,
  max_paths: 20,
}

export interface DemoPathStep {
  id: string
  label: string
  kind: 'identity' | 'role' | 'target'
  status: FindingStatus
  evidence: string
}

export interface DemoPath {
  id: string
  title: string
  status: FindingStatus
  confidence: string
  note: string
  steps: DemoPathStep[]
}

export const DEFAULT_POLICY: Record<string, unknown> = {
  Version: '2012-10-17',
  Statement: [
    {
      Sid: 'ReadAndAssume',
      Effect: 'Allow',
      Action: ['s3:GetObject', 'sts:AssumeRole'],
      Resource: [
        'arn:aws:s3:::privilegepath-evidence/*',
        'arn:aws:iam::111122223333:role/BuildRole',
      ],
    },
    {
      Sid: 'BroadInventoryRead',
      Effect: 'Allow',
      Action: 'iam:Get*',
      Resource: '*',
    },
  ],
}

export const DEMO_PATHS: DemoPath[] = [
  {
    id: 'path-01',
    title: 'Alice → BuildRole → deployment account',
    status: 'potential',
    confidence: 'Medium',
    note: 'Synthetic relationship fixture. Connectivity is not proof of effective access.',
    steps: [
      { id: 'alice', label: 'alice', kind: 'identity', status: 'verified', evidence: 'Identity inventory fixture' },
      { id: 'build-role', label: 'BuildRole', kind: 'role', status: 'conditional', evidence: 'sts:AssumeRole + trust principal' },
      { id: 'deploy-account', label: 'Deployment account', kind: 'target', status: 'potential', evidence: 'Sensitive target fixture' },
    ],
  },
  {
    id: 'path-02',
    title: 'CI runner → ArtifactReadRole',
    status: 'blocked',
    confidence: 'High',
    note: 'Synthetic deny fixture showing a blocked transition.',
    steps: [
      { id: 'ci-runner', label: 'ci-runner', kind: 'identity', status: 'verified', evidence: 'Identity inventory fixture' },
      { id: 'artifact-role', label: 'ArtifactReadRole', kind: 'role', status: 'blocked', evidence: 'Relevant explicit deny fixture' },
      { id: 'artifact-store', label: 'Artifact store', kind: 'target', status: 'blocked', evidence: 'Sensitive target fixture' },
    ],
  },
]
