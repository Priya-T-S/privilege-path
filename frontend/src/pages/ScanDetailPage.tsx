import { SearchX } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { FindingsTable } from '../components/findings/FindingsTable'
import { PathList } from '../components/paths/PathList'
import { QueryError } from '../components/ui/Alert'
import { CopyButton } from '../components/ui/CopyButton'
import { EmptyState } from '../components/ui/EmptyState'
import { PageHeader } from '../components/ui/PageHeader'
import { StatusDot } from '../components/ui/Severity'
import { useScan } from '../hooks/useWorkspaceData'
import { ApiError } from '../lib/api'
import { formatDateTime, shortId } from '../lib/format'

type Tab = 'findings' | 'paths'

export function ScanDetailPage() {
  const { scanId = '' } = useParams()
  const scan = useScan(scanId)
  const [tab, setTab] = useState<Tab>('findings')

  if (scan.error instanceof ApiError && scan.error.status === 404) {
    return (
      <div className="card">
        <EmptyState
          icon={SearchX}
          title="Scan not found"
          description="It may belong to a different workspace, or the link is incorrect."
          actions={
            <Link to="/scans" className="btn btn--secondary">
              Back to scans
            </Link>
          }
        />
      </div>
    )
  }
  if (scan.isError) return <QueryError error={scan.error} />

  const data = scan.data
  const summary = data?.summary

  return (
    <>
      <PageHeader
        back={{ to: '/scans', label: 'Scans' }}
        title={
          <>
            Scan <span className="mono">{shortId(scanId)}</span>
          </>
        }
        description={data ? `Completed ${formatDateTime(data.created_at)}` : undefined}
      />

      <div className="card" style={{ marginBottom: 24 }}>
        <dl className="dl">
          <dt>Status</dt>
          <dd>{data ? <StatusDot value={data.status} /> : <span className="skeleton" style={{ width: 80 }} />}</dd>
          <dt>Scan ID</dt>
          <dd>
            <span className="mono truncate">{scanId}</span>
            <CopyButton value={scanId} label="Copy scan ID" />
          </dd>
          <dt>Policies analyzed</dt>
          <dd className="tabular">{summary?.policy_count ?? '—'}</dd>
          <dt>Relationship graph</dt>
          <dd className="tabular">
            {summary?.graph
              ? `${summary.graph.nodes_analyzed} nodes, ${summary.graph.relationships_analyzed} relationships`
              : data
                ? 'Not included in this scan'
                : '—'}
          </dd>
        </dl>
      </div>

      <div className="tabs" role="tablist">
        <button type="button" role="tab" className="tabs__item" aria-selected={tab === 'findings'} onClick={() => setTab('findings')}>
          Findings <span className="muted tabular">{summary?.finding_count ?? ''}</span>
        </button>
        <button type="button" role="tab" className="tabs__item" aria-selected={tab === 'paths'} onClick={() => setTab('paths')}>
          Attack paths <span className="muted tabular">{summary?.path_count ?? ''}</span>
        </button>
      </div>

      {tab === 'findings' ? <FindingsTable scanId={scanId} showScanColumn={false} /> : <PathList scanId={scanId} />}
    </>
  )
}
