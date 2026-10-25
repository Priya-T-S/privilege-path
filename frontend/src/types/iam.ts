/** Contracts for the stateless analysis routes and example inputs offered in the UI. */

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

/** Example offered behind an explicit "Use an example" action; never shown as workspace data. */
export const EXAMPLE_POLICY: Record<string, unknown> = {
  Version: '2012-10-17',
  Statement: [
    {
      Sid: 'ReadEvidenceAndAssumeBuild',
      Effect: 'Allow',
      Action: ['s3:GetObject', 'sts:AssumeRole'],
      Resource: ['arn:aws:s3:::example-evidence/*', 'arn:aws:iam::111122223333:role/BuildRole'],
    },
    {
      Sid: 'BroadInventoryRead',
      Effect: 'Allow',
      Action: 'iam:*',
      Resource: '*',
    },
  ],
}

export const EXAMPLE_GRAPH_REQUEST = {
  identities: [
    {
      id: 'alice',
      arn: 'arn:aws:iam::111122223333:user/alice',
      name: 'alice',
      type: 'user',
      policies: [
        {
          Version: '2012-10-17',
          Statement: [{ Effect: 'Allow', Action: 'sts:AssumeRole', Resource: 'arn:aws:iam::111122223333:role/BuildRole' }],
        },
      ],
    },
  ],
  roles: [
    {
      id: 'build-role',
      arn: 'arn:aws:iam::111122223333:role/BuildRole',
      name: 'BuildRole',
      trust_policy: {
        Version: '2012-10-17',
        Statement: [{ Effect: 'Allow', Principal: { AWS: 'arn:aws:iam::111122223333:user/alice' }, Action: 'sts:AssumeRole' }],
      },
    },
  ],
  start_identity: 'alice',
}
