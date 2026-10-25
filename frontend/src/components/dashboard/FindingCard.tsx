import { ChevronRight, FileKey2 } from 'lucide-react'
import { StatusPill } from '../ui/StatusPill'
import type { PolicyFinding } from '../../types/iam'

type FindingCardProps = {
  finding: PolicyFinding
  index: number
}

export function FindingCard({ finding, index }: FindingCardProps) {
  const tone = finding.severity === 'high' || finding.severity === 'critical' ? 'high' : finding.severity === 'medium' ? 'medium' : 'low'
  return (
    <article className="finding-card">
      <div className="finding-card__index">{String(index + 1).padStart(2, '0')}</div>
      <div className="finding-card__body">
        <div className="finding-card__topline">
          <span className="mono finding-card__rule">{finding.rule_id}</span>
          <StatusPill label={finding.severity} tone={tone} />
        </div>
        <h3>{finding.title}</h3>
        <p>{finding.evidence}</p>
        <div className="finding-card__evidence"><FileKey2 size={14} /> <span>Policy evidence attached to statement analysis</span></div>
      </div>
      <ChevronRight size={17} className="muted-icon" aria-hidden="true" />
    </article>
  )
}
