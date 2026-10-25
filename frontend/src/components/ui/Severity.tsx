import { capitalize, normalizeSeverity } from '../../lib/format'

/** Severity is always a colored mark plus its text label, never color alone. */
export function Severity({ value }: { value: string }) {
  const level = normalizeSeverity(value)
  return (
    <span className={`severity severity--${level}`}>
      <span className="severity__mark" aria-hidden="true" />
      {capitalize(level)}
    </span>
  )
}

const STATUS_TONE: Record<string, string> = {
  potential: 'warning',
  conditional: 'info',
  blocked: 'good',
  unresolved: 'neutral',
  completed: 'good',
  running: 'info',
  failed: 'danger',
}

export function StatusDot({ value }: { value: string }) {
  const tone = STATUS_TONE[value] ?? 'neutral'
  return <span className={`status-dot status-dot--${tone}`}>{capitalize(value)}</span>
}
