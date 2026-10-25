import { ScrollText } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { QueryError } from '../components/ui/Alert'
import { CopyButton } from '../components/ui/CopyButton'
import { EmptyState } from '../components/ui/EmptyState'
import { PageHeader } from '../components/ui/PageHeader'
import { Pagination } from '../components/ui/Pagination'
import { TableSkeleton } from '../components/ui/Skeleton'
import { useAuditEvents } from '../hooks/useWorkspaceData'
import { useAuth, useWorkspace } from '../lib/auth'
import { capitalize, formatDateTime, shortId } from '../lib/format'
import type { AuditEvent } from '../types/api'

const ROLE_DESCRIPTIONS = {
  viewer: 'Can view scans, findings, and paths.',
  analyst: 'Can view everything and run new scans.',
  admin: 'Full access, including the audit log.',
}

const EVENT_LABELS: Record<string, string> = {
  'auth.registered': 'Workspace created',
  'auth.login': 'Signed in',
  'scan.created': 'Scan created',
}

const PAGE_SIZE = 25

export function SettingsPage() {
  const { user, signOut } = useAuth()
  const { workspaceId, workspaceName, role, isAdmin } = useWorkspace()
  const navigate = useNavigate()

  return (
    <>
      <PageHeader title="Settings" />

      <section className="settings-section">
        <div className="settings-section__header">
          <h2 className="settings-section__title">Workspace</h2>
        </div>
        <div className="card">
          <dl className="dl">
            <dt>Name</dt>
            <dd>{workspaceName}</dd>
            <dt>Workspace ID</dt>
            <dd>
              <span className="mono truncate">{workspaceId}</span>
              <CopyButton value={workspaceId} label="Copy workspace ID" />
            </dd>
            <dt>Your role</dt>
            <dd>
              <span className="badge">{capitalize(role)}</span>
              <span className="muted">{ROLE_DESCRIPTIONS[role]}</span>
            </dd>
            <dt>Members</dt>
            <dd className="muted">Inviting members isn’t available yet.</dd>
          </dl>
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section__header">
          <h2 className="settings-section__title">Account</h2>
        </div>
        <div className="card">
          <dl className="dl">
            <dt>Email</dt>
            <dd>{user?.email}</dd>
            <dt>Session</dt>
            <dd style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <span className="muted">Ends when you close this tab or after 8 hours.</span>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => {
                  signOut('manual')
                  navigate('/login', { replace: true })
                }}
              >
                Sign out
              </button>
            </dd>
          </dl>
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section__header">
          <h2 className="settings-section__title">Audit log</h2>
          <p className="settings-section__description">Sign-ins and scans in this workspace, newest first.</p>
        </div>
        {isAdmin ? (
          <AuditLog currentUserId={user?.id ?? ''} currentUserEmail={user?.email ?? ''} />
        ) : (
          <div className="card">
            <EmptyState compact icon={ScrollText} title="Admins only" description="Ask a workspace admin if you need to review activity." />
          </div>
        )}
      </section>
    </>
  )
}

function AuditLog({ currentUserId, currentUserEmail }: { currentUserId: string; currentUserEmail: string }) {
  const [offset, setOffset] = useState(0)
  const events = useAuditEvents({ limit: PAGE_SIZE, offset }, true)

  if (events.isError) return <QueryError error={events.error} />

  return (
    <div className="card">
      {events.isLoading ? <TableSkeleton columns={4} rows={5} /> : null}
      {events.data && events.data.total === 0 ? <EmptyState compact icon={ScrollText} title="No activity yet" /> : null}
      {events.data && events.data.total > 0 ? (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Actor</th>
                  <th className="hide-sm">Details</th>
                  <th className="num">Time</th>
                </tr>
              </thead>
              <tbody>
                {events.data.audit_events.map((event) => (
                  <tr key={event.id}>
                    <td className="table__primary">{EVENT_LABELS[event.event_type] ?? event.event_type}</td>
                    <td className="muted">
                      {event.actor_user_id === currentUserId ? currentUserEmail : event.actor_user_id ? <span className="mono">{shortId(event.actor_user_id)}</span> : 'System'}
                    </td>
                    <td className="muted hide-sm">{describe(event)}</td>
                    <td className="num muted">{formatDateTime(event.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card__footer">
            <Pagination total={events.data.total} limit={PAGE_SIZE} offset={offset} onChange={setOffset} />
          </div>
        </>
      ) : null}
    </div>
  )
}

function describe(event: AuditEvent): string {
  const meta = event.metadata
  if (event.event_type === 'scan.created') {
    const policies = Number(meta.policy_count ?? 0)
    const findings = Number(meta.finding_count ?? 0)
    return `${policies} ${policies === 1 ? 'policy' : 'policies'}, ${findings} ${findings === 1 ? 'finding' : 'findings'}`
  }
  return '—'
}
