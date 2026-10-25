import { Info, Network, Plus, X } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { PathGraph, pathNodeIds } from '../components/paths/PathGraph'
import { QueryError } from '../components/ui/Alert'
import { EmptyState } from '../components/ui/EmptyState'
import { PageHeader } from '../components/ui/PageHeader'
import { StatusDot } from '../components/ui/Severity'
import { useAttackPaths } from '../hooks/useWorkspaceData'
import { useWorkspace } from '../lib/auth'
import { formatRelative, relationshipLabel, shortId } from '../lib/format'

const STATUS_HELP: Record<string, string> = {
  potential: 'Every hop is allowed by the supplied identity and trust policies.',
  conditional: 'At least one hop depends on a condition that could not be evaluated from the imported data.',
  blocked: 'An explicit deny or missing trust stops this path. Kept for context.',
  unresolved: 'The analyzer could not determine whether at least one hop is allowed.',
}

export function PathsPage() {
  const { canWrite } = useWorkspace()
  const [params, setParams] = useSearchParams()
  const scanId = params.get('scan') ?? undefined
  const paths = useAttackPaths({ scan_id: scanId, limit: 100, offset: 0 })
  const list = paths.data?.attack_paths ?? []
  const selected = list.find((path) => path.id === params.get('path')) ?? list[0]

  const select = (pathId: string) => {
    const next = new URLSearchParams(params)
    next.set('path', pathId)
    setParams(next, { replace: true })
  }

  const clearScan = () => setParams(new URLSearchParams(), { replace: true })

  return (
    <>
      <PageHeader
        title="Attack paths"
        description="Chains of sts:AssumeRole relationships from an identity to a sensitive role, derived from imported identity and trust policies."
        actions={
          scanId ? (
            <button type="button" className="badge" style={{ cursor: 'pointer', height: 28 }} onClick={clearScan}>
              Scan <span className="mono">{shortId(scanId)}</span>
              <X size={12} aria-label="Clear scan filter" />
            </button>
          ) : null
        }
      />

      {paths.isError ? <QueryError error={paths.error} /> : null}

      {paths.isLoading ? (
        <div className="paths">
          <div className="card" style={{ height: 320 }} />
          <div className="card" style={{ height: 420 }} />
        </div>
      ) : null}

      {paths.data && list.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Network}
            title="No attack paths found"
            description="Paths are derived when a scan includes identities with their policies and the trust policies of the roles they may assume."
            actions={
              canWrite ? (
                <Link to="/scans/new" className="btn btn--secondary">
                  <Plus size={15} />
                  New scan with relationships
                </Link>
              ) : null
            }
          />
        </div>
      ) : null}

      {selected ? (
        <div className="paths">
          <section className="card">
            <div className="card__header">
              <h2 className="card__title">Paths</h2>
              <span className="card__subtitle tabular">{paths.data?.total}</span>
            </div>
            <div className="path-list" role="list">
              {list.map((path) => (
                <button
                  key={path.id}
                  type="button"
                  role="listitem"
                  className="path-list__item"
                  aria-current={path.id === selected.id}
                  onClick={() => select(path.id)}
                >
                  <span className="path-list__route truncate" style={{ maxWidth: '100%' }}>
                    {pathNodeIds(path).join(' → ')}
                  </span>
                  <span className="path-list__meta">
                    <StatusDot value={path.status} />
                    <span>·</span>
                    <span>{formatRelative(path.created_at)}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section className="card">
            <div className="card__header">
              <div style={{ minWidth: 0 }}>
                <h2 className="card__title mono truncate">{pathNodeIds(selected).join(' → ')}</h2>
              </div>
              <StatusDot value={selected.status} />
            </div>
            <PathGraph path={selected} />
            <ol className="steps">
              {[...selected.steps]
                .sort((a, b) => a.order - b.order)
                .map((step, index) => (
                  <li className="step" key={`${step.from_id}-${step.to_id}`}>
                    <span className="step__index">{index + 1}</span>
                    <div style={{ minWidth: 0 }}>
                      <div className="step__route">
                        {step.from_id} → {step.to_id}
                      </div>
                      <div className="step__relationship mono">{relationshipLabel(step.relationship)}</div>
                    </div>
                    <StatusDot value={step.status} />
                  </li>
                ))}
            </ol>
            <div className="note">
              <Info size={14} />
              <span>
                {STATUS_HELP[selected.status] ?? selected.explanation} Found in scan{' '}
                <Link to={`/scans/${selected.scan_id}`} className="link mono">
                  {shortId(selected.scan_id)}
                </Link>
                .
              </span>
            </div>
          </section>
        </div>
      ) : null}
    </>
  )
}
