import { Plus, Radar } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { QueryError } from '../components/ui/Alert'
import { EmptyState } from '../components/ui/EmptyState'
import { PageHeader } from '../components/ui/PageHeader'
import { Pagination } from '../components/ui/Pagination'
import { StatusDot } from '../components/ui/Severity'
import { TableSkeleton } from '../components/ui/Skeleton'
import { useScans } from '../hooks/useWorkspaceData'
import { useWorkspace } from '../lib/auth'
import { formatDateTime, shortId } from '../lib/format'

const PAGE_SIZE = 25

export function ScansPage() {
  const { canWrite } = useWorkspace()
  const [offset, setOffset] = useState(0)
  const scans = useScans({ limit: PAGE_SIZE, offset })
  const navigate = useNavigate()

  const newScan = canWrite ? (
    <Link to="/scans/new" className="btn btn--primary">
      <Plus size={15} />
      New scan
    </Link>
  ) : null

  return (
    <>
      <PageHeader title="Scans" description="Each scan is an immutable snapshot of the policies you imported and what the analyzer found in them." actions={newScan} />

      {scans.isError ? <QueryError error={scans.error} /> : null}

      <div className="card">
        {scans.isLoading ? <TableSkeleton columns={6} /> : null}
        {scans.data && scans.data.total === 0 ? (
          <EmptyState
            icon={Radar}
            title="No scans yet"
            description={canWrite ? 'Import one or more IAM policy documents to run your first scan.' : 'Scans run by analysts in this workspace will appear here.'}
            actions={newScan}
          />
        ) : null}
        {scans.data && scans.data.total > 0 ? (
          <>
            <div className="table-wrap">
              <table className="table table--interactive">
                <thead>
                  <tr>
                    <th>Scan</th>
                    <th>Status</th>
                    <th className="hide-sm">Source</th>
                    <th className="num hide-sm">Policies</th>
                    <th className="num">Findings</th>
                    <th className="num hide-sm">Paths</th>
                    <th className="num hide-sm">Completed</th>
                  </tr>
                </thead>
                <tbody>
                  {scans.data.scans.map((scan) => (
                    <tr key={scan.id} onClick={() => navigate(`/scans/${scan.id}`)}>
                      <td>
                        <Link to={`/scans/${scan.id}`} className="mono table__primary" onClick={(event) => event.stopPropagation()}>
                          {shortId(scan.id)}
                        </Link>
                      </td>
                      <td>
                        <StatusDot value={scan.status} />
                      </td>
                      <td className="muted hide-sm">{scan.source === 'import' ? 'Manual import' : scan.source}</td>
                      <td className="num hide-sm">{scan.summary.policy_count}</td>
                      <td className="num">{scan.summary.finding_count ?? 0}</td>
                      <td className="num hide-sm">{scan.summary.path_count ?? 0}</td>
                      <td className="num muted hide-sm">{formatDateTime(scan.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="card__footer">
              <Pagination total={scans.data.total} limit={PAGE_SIZE} offset={offset} onChange={setOffset} />
            </div>
          </>
        ) : null}
      </div>
    </>
  )
}
