import { Boxes } from 'lucide-react'
import { QueryError } from '../components/ui/Alert'
import { CopyButton } from '../components/ui/CopyButton'
import { EmptyState } from '../components/ui/EmptyState'
import { PageHeader } from '../components/ui/PageHeader'
import { TableSkeleton } from '../components/ui/Skeleton'
import { useInventory } from '../hooks/useWorkspaceData'
import { formatDateTime } from '../lib/format'

export function InventoryPage() {
  const inventory = useInventory()
  const data = inventory.data
  const principals = data ? [...data.identities.map((item) => ({ ...item, kind: item.type })), ...data.roles.map((item) => ({ ...item, kind: 'role' }))] : []

  return (
    <>
      <PageHeader title="Inventory" description="Everything this workspace has imported. Fingerprints identify identical documents across scans." />

      {inventory.isError ? <QueryError error={inventory.error} /> : null}

      <section className="card">
        <div className="card__header">
          <h2 className="card__title">Policy documents</h2>
          {data ? <span className="card__subtitle tabular">{data.policy_documents.length}{data.policy_documents.length === data.limit ? '+' : ''}</span> : null}
        </div>
        {inventory.isLoading ? <TableSkeleton columns={4} rows={4} /> : null}
        {data && data.policy_documents.length === 0 ? (
          <EmptyState compact icon={Boxes} title="No policy documents" description="Documents appear here after they are imported in a scan." />
        ) : null}
        {data && data.policy_documents.length > 0 ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>SHA-256</th>
                  <th>Source</th>
                  <th className="num">Imported</th>
                </tr>
              </thead>
              <tbody>
                {data.policy_documents.map((policy) => (
                  <tr key={policy.id}>
                    <td className="table__primary">{policy.name}</td>
                    <td>
                      <span className="copy">
                        <span className="mono muted" title={policy.sha256}>
                          {policy.sha256.slice(0, 12)}
                        </span>
                        <CopyButton value={policy.sha256} label="Copy fingerprint" />
                      </span>
                    </td>
                    <td className="muted">{policy.source === 'import' ? 'Manual import' : policy.source}</td>
                    <td className="num muted">{formatDateTime(policy.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      <section className="card">
        <div className="card__header">
          <h2 className="card__title">Identities and roles</h2>
        </div>
        {data && principals.length === 0 ? (
          <EmptyState
            compact
            icon={Boxes}
            title="No identities imported"
            description="Users, roles, and resources will be listed here once account inventory import is available. Scans currently store policy documents only."
          />
        ) : null}
        {principals.length > 0 ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Type</th>
                  <th>ARN</th>
                </tr>
              </thead>
              <tbody>
                {principals.map((item) => (
                  <tr key={item.id}>
                    <td className="table__primary">{item.name}</td>
                    <td className="muted">{item.kind}</td>
                    <td className="mono muted truncate" style={{ maxWidth: 420 }}>
                      {item.arn}
                    </td>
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
