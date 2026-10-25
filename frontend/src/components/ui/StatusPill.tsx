import type { FindingStatus, Severity } from '../../types/iam'

type StatusPillProps = {
  label: string
  tone?: FindingStatus | Severity | 'neutral'
}

export function StatusPill({ label, tone = 'neutral' }: StatusPillProps) {
  return <span className={`status-pill status-pill--${tone}`}>{label}</span>
}
