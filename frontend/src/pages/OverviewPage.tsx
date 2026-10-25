import { Plus, Radar } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { FindingsPerScan } from '../components/charts/FindingsPerScan'
import { SeverityBreakdown } from '../components/charts/SeverityBreakdown'
import { QueryError } from '../components/ui/Alert'
import { EmptyState } from '../components/ui/EmptyState'
import { PageHeader } from '../components/ui/PageHeader'
import { StatusDot } from '../components/ui/Severity'
import { TableSkeleton } from '../components/ui/Skeleton'
import { useScans, useSummary } from '../hooks/useWorkspaceData'
import { useWorkspace } from '../lib/auth'
import { formatRelative, shortId } from '../lib/format'

export function OverviewPage() {
  const { canWrite } = useWorkspace()
  const summary = useSummary()
  const scans = useScans({ limit: 12, offset: 0 })
  const navigate = useNavigate()

  const newScan = canWrite ? (
    <Link to="/scans/new" className="btn btn--primary">
      <Plus size={15} />
      New scan
    </Link>
  ) : null

  if (summary.isError) return <QueryError error={summary.error} />

  const data = summary.data
  const latest = data?.latest_scan ?? null
  const severity = data?.latest_severity_counts ?? {}
  const findingCount = Object.values(severity).reduce<number>((sum, value) => sum + (value ?? 0), 0)
  const highRisk = (severity.critical ?? 0) + (severity.high ?? 0)
  const pathCount = Object.values(data?.latest_path_status_counts ?? {}).reduce<number>((sum, value) => sum + (value ?? 0), 0)
  const recentScans = scans.data?.scans ?? []

  if (data && data.scan_count === 0) {
    return (
      <>
        <PageHeader title="Overview" />
        <div className="card">
          <EmptyState
            icon={Radar}
            title="No scans yet"
            description="Import IAM policy documents to see findings, severity, and potential privilege paths for this workspace."
            actions={newScan}
          />
        </div>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Overview"
        description={latest ? <>Showing the latest scan, completed {formatRelative(latest.created_at)}.</> : undefined}
        actions={newScan}
      />

      <section className="stat-row" aria-label="Latest scan">
        <Stat label="Findings" value={data ? findingCount : undefined} meta="In the latest scan" />
        <Stat label="Critical and high" value={data ? highRisk : undefined} meta="Prioritize these first" />
        <Stat label="Attack paths" value={data ? pathCount : undefined} meta="Potential, not proven" />
        <Stat label="Policies analyzed" value={data?.policy_document_count} meta={data ? `Across ${data.scan_count} ${data.scan_count === 1 ? 'scan' : 'scans'}` : undefined} />
      </section>

      <div className="overview-grid">
        <section className="card">
          <div className="card__header">
            <h2 className="card__title">Findings per scan</h2>
            <Link to="/scans" className="link">
              View scans
            </Link>
          </div>
          <div className="card__body">
            {scans.isLoading ? <span className="skeleton" style={{ height: 220 }} /> : null}
            {recentScans.length >= 2 ? <FindingsPerScan scans={recentScans} /> : null}
            {scans.data && recentScans.length < 2 ? (
              <EmptyState compact icon={Radar} title="Not enough history yet" description="A trend appears once this workspace has two or more scans." />
            ) : null}
          </div>
        </section>

        <section className="card">
          <div className="card__header">
            <h2 className="card__title">Severity</h2>
            <span className="card__subtitle">Latest scan</span>
          </div>
          <div className="card__body">{data ? <SeverityBreakdown counts={severity} scanId={latest?.id} /> : <span className="skeleton" style={{ height: 150 }} />}</div>
        </section>
      </div>

      <section className="card" style={{ marginTop: 16 }}>
        <div className="card__header">
          <h2 className="card__title">Recent scans</h2>
          <Link to="/scans" className="link">
            View all
          </Link>
        </div>
        {scans.isLoading ? <TableSkeleton rows={4} columns={5} /> : null}
        {scans.data ? (
          <div className="table-wrap">
            <table className="table table--interactive">
              <thead>
                <tr>
                  <th>Scan</th>
                  <th>Status</th>
                  <th className="num hide-sm">Policies</th>
                  <th className="num">Findings</th>
                  <th className="num hide-sm">Paths</th>
                  <th className="num hide-sm">Completed</th>
                </tr>
              </thead>
              <tbody>
                {recentScans.slice(0, 5).map((scan) => (
                  <tr key={scan.id} onClick={() => navigate(`/scans/${scan.id}`)}>
                    <td>
                      <Link to={`/scans/${scan.id}`} className="mono table__primary" onClick={(event) => event.stopPropagation()}>
                        {shortId(scan.id)}
                      </Link>
                    </td>
                    <td>
                      <StatusDot value={scan.status} />
                    </td>
                    <td className="num hide-sm">{scan.summary.policy_count}</td>
                    <td className="num">{scan.summary.finding_count ?? 0}</td>
                    <td className="num hide-sm">{scan.summary.path_count ?? 0}</td>
                    <td className="num muted hide-sm">{formatRelative(scan.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </>
  )
}

function Stat({ label, value, meta }: { label: string; value: number | undefined; meta?: string }) {
  return (
    <div className="stat">
      <div className="stat__label">{label}</div>
      <div className="stat__value">{value === undefined ? <span className="skeleton" style={{ width: 48, height: 24, marginTop: 4 }} /> : value.toLocaleString()}</div>
      {meta ? <div className="stat__meta">{meta}</div> : null}
    </div>
  )
}
