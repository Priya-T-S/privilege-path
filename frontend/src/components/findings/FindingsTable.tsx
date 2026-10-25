import { ChevronRight, ShieldCheck } from 'lucide-react'
import { Fragment, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useFindings } from '../../hooks/useWorkspaceData'
import { formatDateTime, shortId } from '../../lib/format'
import type { Finding } from '../../types/api'
import { QueryError } from '../ui/Alert'
import { EmptyState } from '../ui/EmptyState'
import { Pagination } from '../ui/Pagination'
import { Segmented } from '../ui/Segmented'
import { Severity } from '../ui/Severity'
import { TableSkeleton } from '../ui/Skeleton'

export type SeverityFilter = 'all' | 'critical' | 'high' | 'medium' | 'low'

const SEVERITY_OPTIONS: { value: SeverityFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'critical', label: 'Critical' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
]

const PAGE_SIZE = 50

interface FindingsTableProps {
  scanId?: string
  showScanColumn?: boolean
  severity?: SeverityFilter
  onSeverityChange?: (value: SeverityFilter) => void
  toolbarEnd?: React.ReactNode
}

export function FindingsTable({ scanId, showScanColumn = true, severity: controlledSeverity, onSeverityChange, toolbarEnd }: FindingsTableProps) {
  const [localSeverity, setLocalSeverity] = useState<SeverityFilter>('all')
  const severity = controlledSeverity ?? localSeverity
  const setSeverity = onSeverityChange ?? setLocalSeverity
  const [offset, setOffset] = useState(0)
  const [expanded, setExpanded] = useState<string | null>(null)

  useEffect(() => setOffset(0), [severity, scanId])

  const findings = useFindings({ scan_id: scanId, severity: severity === 'all' ? undefined : severity, limit: PAGE_SIZE, offset })
  const columnCount = showScanColumn ? 5 : 4

  return (
    <>
      <div className="toolbar">
        <Segmented label="Filter by severity" value={severity} options={SEVERITY_OPTIONS} onChange={setSeverity} />
        <div className="toolbar__spacer" />
        {toolbarEnd}
      </div>

      {findings.isError ? <QueryError error={findings.error} /> : null}

      <div className="card">
        {findings.isLoading ? <TableSkeleton columns={columnCount} /> : null}
        {findings.data && findings.data.total === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title={severity === 'all' ? 'No findings' : `No ${severity} findings`}
            description={severity === 'all' ? 'Nothing matched the supported analyzer rules.' : 'Try a different severity filter.'}
          />
        ) : null}
        {findings.data && findings.data.total > 0 ? (
          <>
            <div className="table-wrap">
              <table className="table table--interactive">
                <thead>
                  <tr>
                    <th className="shrink" aria-label="Expand" />
                    <th>Severity</th>
                    <th>Finding</th>
                    <th className="hide-sm">Policy</th>
                    {showScanColumn ? <th className="hide-sm">Scan</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {findings.data.findings.map((finding) => (
                    <FindingRow
                      key={finding.id}
                      finding={finding}
                      expanded={expanded === finding.id}
                      onToggle={() => setExpanded((current) => (current === finding.id ? null : finding.id))}
                      showScanColumn={showScanColumn}
                      columnCount={columnCount}
                    />
                  ))}
                </tbody>
              </table>
            </div>
            <div className="card__footer">
              <Pagination total={findings.data.total} limit={PAGE_SIZE} offset={offset} onChange={setOffset} />
            </div>
          </>
        ) : null}
      </div>
    </>
  )
}

interface FindingRowProps {
  finding: Finding
  expanded: boolean
  onToggle: () => void
  showScanColumn: boolean
  columnCount: number
}

function FindingRow({ finding, expanded, onToggle, showScanColumn, columnCount }: FindingRowProps) {
  return (
    <Fragment>
      <tr onClick={onToggle} aria-expanded={expanded}>
        <td className="shrink">
          <ChevronRight size={14} className="muted" style={{ transform: expanded ? 'rotate(90deg)' : undefined, transition: 'transform 120ms' }} />
        </td>
        <td className="shrink">
          <Severity value={finding.severity} />
        </td>
        <td>
          <div className="table__primary">{finding.title}</div>
          <div className="table__secondary mono">{finding.rule_id}</div>
        </td>
        <td className="muted hide-sm">{finding.evidence.policy_name ?? '—'}</td>
        {showScanColumn ? (
          <td className="hide-sm">
            <Link to={`/scans/${finding.scan_id}`} className="mono link" onClick={(event) => event.stopPropagation()}>
              {shortId(finding.scan_id)}
            </Link>
          </td>
        ) : null}
      </tr>
      {expanded ? (
        <tr className="table__detail-row">
          <td colSpan={columnCount}>
            <dl className="dl" style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)', background: 'var(--surface)' }}>
              <dt>Policy</dt>
              <dd>{finding.evidence.policy_name ?? '—'}</dd>
              <dt>Evidence</dt>
              <dd>{finding.evidence.detail ?? 'No statement-level detail was recorded.'}</dd>
              <dt>Rule</dt>
              <dd className="mono">{finding.rule_id}</dd>
              <dt>Status</dt>
              <dd>Potential. Static analysis flags risky grants; it does not prove effective access.</dd>
              <dt>Detected</dt>
              <dd>{formatDateTime(finding.created_at)}</dd>
            </dl>
          </td>
        </tr>
      ) : null}
    </Fragment>
  )
}
