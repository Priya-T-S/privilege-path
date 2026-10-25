import { Network } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAttackPaths } from '../../hooks/useWorkspaceData'
import { QueryError } from '../ui/Alert'
import { EmptyState } from '../ui/EmptyState'
import { StatusDot } from '../ui/Severity'
import { TableSkeleton } from '../ui/Skeleton'
import { pathNodeIds } from './PathGraph'

/** Compact attack-path table for a single scan; rows open the full path view. */
export function PathList({ scanId }: { scanId: string }) {
  const paths = useAttackPaths({ scan_id: scanId, limit: 100, offset: 0 })
  const navigate = useNavigate()

  if (paths.isError) return <QueryError error={paths.error} />

  return (
    <div className="card">
      {paths.isLoading ? <TableSkeleton columns={3} rows={3} /> : null}
      {paths.data && paths.data.total === 0 ? (
        <EmptyState
          icon={Network}
          title="No attack paths in this scan"
          description="Paths are derived only when a scan includes identities and role trust policies."
        />
      ) : null}
      {paths.data && paths.data.total > 0 ? (
        <div className="table-wrap">
          <table className="table table--interactive">
            <thead>
              <tr>
                <th>Route</th>
                <th>Status</th>
                <th className="num">Hops</th>
              </tr>
            </thead>
            <tbody>
              {paths.data.attack_paths.map((path) => {
                const href = `/paths?scan=${scanId}&path=${path.id}`
                return (
                  <tr key={path.id} onClick={() => navigate(href)}>
                    <td>
                      <Link to={href} className="mono" onClick={(event) => event.stopPropagation()}>
                        {pathNodeIds(path).join(' → ')}
                      </Link>
                    </td>
                    <td>
                      <StatusDot value={path.status} />
                    </td>
                    <td className="num">{path.steps.length}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  )
}
