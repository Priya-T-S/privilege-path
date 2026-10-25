import { X } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { FindingsTable } from '../components/findings/FindingsTable'
import type { SeverityFilter } from '../components/findings/FindingsTable'
import { PageHeader } from '../components/ui/PageHeader'
import { shortId } from '../lib/format'

const SEVERITIES: SeverityFilter[] = ['all', 'critical', 'high', 'medium', 'low']

export function FindingsPage() {
  const [params, setParams] = useSearchParams()
  const rawSeverity = params.get('severity') as SeverityFilter | null
  const severity: SeverityFilter = rawSeverity && SEVERITIES.includes(rawSeverity) ? rawSeverity : 'all'
  const scanId = params.get('scan') ?? undefined

  const update = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) next.delete(key)
      else next.set(key, value)
    }
    setParams(next, { replace: true })
  }

  return (
    <>
      <PageHeader title="Findings" description="Risky grants detected across every scan in this workspace. Severity reflects priority, not proven exploitability." />
      <FindingsTable
        scanId={scanId}
        severity={severity}
        onSeverityChange={(value) => update({ severity: value === 'all' ? null : value })}
        toolbarEnd={
          scanId ? (
            <button type="button" className="badge" style={{ cursor: 'pointer' }} onClick={() => update({ scan: null })}>
              Scan <span className="mono">{shortId(scanId)}</span>
              <X size={12} aria-label="Clear scan filter" />
            </button>
          ) : null
        }
      />
    </>
  )
}
