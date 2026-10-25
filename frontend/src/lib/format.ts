/** Backend timestamps without an explicit offset are UTC (SQLite stores them naive). */
export function parseTimestamp(value: string | null | undefined): Date | null {
  if (!value) return null
  const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(value)
  const date = new Date(hasZone ? value : `${value.replace(' ', 'T')}Z`)
  return Number.isNaN(date.getTime()) ? null : date
}

const dateTimeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const shortDateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
const relativeFormat = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })

export function formatDateTime(value: string | null | undefined): string {
  const date = parseTimestamp(value)
  return date ? dateTimeFormat.format(date) : '—'
}

export function formatShortDate(value: string | null | undefined): string {
  const date = parseTimestamp(value)
  return date ? shortDateFormat.format(date) : '—'
}

export function formatRelative(value: string | null | undefined): string {
  const date = parseTimestamp(value)
  if (!date) return '—'
  const seconds = Math.round((date.getTime() - Date.now()) / 1000)
  const abs = Math.abs(seconds)
  if (abs < 45) return 'just now'
  if (abs < 3600) return relativeFormat.format(Math.round(seconds / 60), 'minute')
  if (abs < 86_400) return relativeFormat.format(Math.round(seconds / 3600), 'hour')
  if (abs < 7 * 86_400) return relativeFormat.format(Math.round(seconds / 86_400), 'day')
  return dateTimeFormat.format(date)
}

export function shortId(id: string): string {
  return id.slice(0, 8)
}

export function formatCount(value: number, singular: string, plural = `${singular}s`): string {
  return `${value.toLocaleString()} ${value === 1 ? singular : plural}`
}

export function initials(email: string): string {
  const local = email.split('@')[0] ?? ''
  const parts = local.split(/[._-]+/).filter(Boolean)
  const letters = parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}` : local.slice(0, 2)
  return letters.toUpperCase() || '?'
}

export const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low'] as const

export function normalizeSeverity(value: string): (typeof SEVERITY_ORDER)[number] {
  const lower = value.toLowerCase()
  return (SEVERITY_ORDER as readonly string[]).includes(lower) ? (lower as (typeof SEVERITY_ORDER)[number]) : 'low'
}

export function capitalize(value: string): string {
  return value ? value[0].toUpperCase() + value.slice(1) : value
}

const RELATIONSHIP_LABELS: Record<string, string> = { can_assume_role: 'sts:AssumeRole' }

export function relationshipLabel(value: string): string {
  return RELATIONSHIP_LABELS[value] ?? value
}

export function formatTime(value: string | null | undefined): string {
  const date = parseTimestamp(value)
  return date ? timeFormat.format(date) : '—'
}
