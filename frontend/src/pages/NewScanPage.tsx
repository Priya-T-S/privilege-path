import { ChevronDown, ChevronRight, FileUp, LoaderCircle, Plus, Trash2 } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import type { DragEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Alert } from '../components/ui/Alert'
import { PageHeader } from '../components/ui/PageHeader'
import { useCreateScan } from '../hooks/useWorkspaceData'
import { useWorkspace } from '../lib/auth'
import { EXAMPLE_GRAPH_REQUEST, EXAMPLE_POLICY } from '../types/iam'

// Mirrors backend limits (scan_service.py) so problems surface before upload.
const MAX_POLICIES = 100
const MAX_POLICY_BYTES = 64 * 1024
const MAX_FILE_BYTES = 256 * 1024

interface PolicyDraft {
  key: string
  name: string
  text: string
}

let draftCounter = 0
const newDraft = (name: string, text: string): PolicyDraft => ({ key: `draft-${++draftCounter}`, name, text })

function validatePolicy(text: string): string | null {
  if (!text.trim()) return 'Paste or upload a policy document.'
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch (error) {
    return `Invalid JSON: ${(error as Error).message}`
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return 'A policy document must be a JSON object.'
  const statement = (parsed as { Statement?: unknown }).Statement
  if (!statement || (typeof statement !== 'object') || (Array.isArray(statement) && statement.length === 0)) {
    return 'The document needs a non-empty "Statement".'
  }
  if (new TextEncoder().encode(JSON.stringify(parsed)).length > MAX_POLICY_BYTES) return 'The document is larger than 64 KB.'
  return null
}

function validateGraph(text: string): string | null {
  try {
    const parsed: unknown = JSON.parse(text)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return 'Relationship data must be a JSON object.'
    if (typeof (parsed as { start_identity?: unknown }).start_identity !== 'string') return 'Relationship data needs a "start_identity".'
    return null
  } catch (error) {
    return `Invalid JSON: ${(error as Error).message}`
  }
}

export function NewScanPage() {
  const { canWrite } = useWorkspace()
  const navigate = useNavigate()
  const createScan = useCreateScan()
  const fileInput = useRef<HTMLInputElement>(null)
  const graphId = useId()

  const [drafts, setDrafts] = useState<PolicyDraft[]>([])
  const [fileErrors, setFileErrors] = useState<string[]>([])
  const [dragging, setDragging] = useState(false)
  const [showGraph, setShowGraph] = useState(false)
  const [graphText, setGraphText] = useState('')
  const [submitted, setSubmitted] = useState(false)

  if (!canWrite) return <Navigate to="/scans" replace />

  const addFiles = async (files: FileList | File[]) => {
    const errors: string[] = []
    const added: PolicyDraft[] = []
    for (const file of Array.from(files)) {
      if (!file.name.toLowerCase().endsWith('.json')) {
        errors.push(`${file.name}: only .json files are supported.`)
      } else if (file.size > MAX_FILE_BYTES) {
        errors.push(`${file.name}: file is too large.`)
      } else {
        const text = await file.text()
        let pretty = text
        try {
          pretty = JSON.stringify(JSON.parse(text), null, 2)
        } catch {
          // Keep the original text so the inline validation can point at the problem.
        }
        added.push(newDraft(file.name, pretty))
      }
    }
    setFileErrors(errors)
    setDrafts((current) => [...current, ...added].slice(0, MAX_POLICIES))
  }

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    if (event.dataTransfer.files.length) void addFiles(event.dataTransfer.files)
  }

  const update = (key: string, patch: Partial<PolicyDraft>) => setDrafts((current) => current.map((draft) => (draft.key === key ? { ...draft, ...patch } : draft)))
  const remove = (key: string) => setDrafts((current) => current.filter((draft) => draft.key !== key))

  const policyErrors = new Map(drafts.map((draft) => [draft.key, validatePolicy(draft.text) ?? (draft.name.trim() ? null : 'Give this policy a name.')]))
  const graphError = showGraph && graphText.trim() ? validateGraph(graphText) : null
  const hasErrors = [...policyErrors.values()].some(Boolean) || Boolean(graphError)

  const submit = () => {
    setSubmitted(true)
    if (drafts.length === 0 || hasErrors) return
    createScan.mutate(
      {
        policies: drafts.map((draft) => ({ name: draft.name.trim(), document: JSON.parse(draft.text) as Record<string, unknown> })),
        graph: showGraph && graphText.trim() ? (JSON.parse(graphText) as Record<string, unknown>) : undefined,
      },
      { onSuccess: (result) => navigate(`/scans/${result.scan_id}`) },
    )
  }

  return (
    <>
      <PageHeader back={{ to: '/scans', label: 'Scans' }} title="New scan" description="Import IAM policy documents exported from your account. Nothing is read from or written to AWS." />

      <section className="form-section">
        <div>
          <h2 className="form-section__title">Policy documents</h2>
          <p className="form-section__description">Identity or resource policies as JSON. Up to {MAX_POLICIES} documents, 64 KB each.</p>
        </div>
        <div>
          <div
            className={`dropzone${dragging ? ' dropzone--active' : ''}`}
            onDragOver={(event) => {
              event.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
          >
            <FileUp size={20} strokeWidth={1.75} />
            <span>
              Drop .json files here, or{' '}
              <button type="button" className="link" style={{ border: 0, background: 'none', padding: 0 }} onClick={() => fileInput.current?.click()}>
                browse
              </button>
            </span>
            <input
              ref={fileInput}
              type="file"
              accept=".json,application/json"
              multiple
              hidden
              onChange={(event) => {
                if (event.target.files) void addFiles(event.target.files)
                event.target.value = ''
              }}
            />
          </div>

          {fileErrors.length ? (
            <div style={{ marginTop: 12 }}>
              <Alert tone="warning" title="Some files were skipped">
                {fileErrors.join('\n')}
              </Alert>
            </div>
          ) : null}

          <div style={{ marginTop: 12 }}>
            {drafts.map((draft) => {
              const error = policyErrors.get(draft.key)
              return (
                <div className="policy-entry" key={draft.key}>
                  <div className="policy-entry__header">
                    <input
                      className="policy-entry__name"
                      value={draft.name}
                      onChange={(event) => update(draft.key, { name: event.target.value })}
                      aria-label="Policy name"
                      maxLength={255}
                    />
                    <button type="button" className="icon-btn icon-btn--sm" onClick={() => remove(draft.key)} aria-label={`Remove ${draft.name}`}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <textarea
                    className="textarea code-input"
                    value={draft.text}
                    onChange={(event) => update(draft.key, { text: event.target.value })}
                    spellCheck={false}
                    aria-label={`${draft.name} document`}
                    aria-invalid={Boolean(error && submitted)}
                  />
                  {error && (submitted || draft.text.trim()) ? <div className="policy-entry__error">{error}</div> : null}
                </div>
              )
            })}
          </div>

          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => setDrafts((current) => [...current, newDraft(`policy-${current.length + 1}.json`, '')])}
              disabled={drafts.length >= MAX_POLICIES}
            >
              <Plus size={14} />
              Paste a policy
            </button>
            {drafts.length === 0 ? (
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setDrafts([newDraft('example-policy.json', JSON.stringify(EXAMPLE_POLICY, null, 2))])}>
                Use an example
              </button>
            ) : null}
          </div>
          {submitted && drafts.length === 0 ? (
            <p className="field__error" style={{ marginTop: 8 }}>
              Add at least one policy document.
            </p>
          ) : null}
        </div>
      </section>

      <section className="form-section">
        <div>
          <h2 className="form-section__title">Relationships</h2>
          <p className="form-section__description">Optional. Identities and role trust policies used to derive attack paths.</p>
        </div>
        <div>
          <button type="button" className="disclosure" onClick={() => setShowGraph((value) => !value)} aria-expanded={showGraph} aria-controls={graphId}>
            {showGraph ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
            Include relationship data
          </button>
          {showGraph ? (
            <div id={graphId} className="field" style={{ marginTop: 12 }}>
              <textarea
                className="textarea code-input"
                value={graphText}
                onChange={(event) => setGraphText(event.target.value)}
                spellCheck={false}
                placeholder='{ "identities": [...], "roles": [...], "start_identity": "..." }'
                aria-label="Relationship data"
                aria-invalid={Boolean(graphError)}
              />
              <div className="editor-meta">
                {graphError ? <span className="field__error">{graphError}</span> : <span>Same format as the graph API: identities, roles, start_identity.</span>}
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setGraphText(JSON.stringify(EXAMPLE_GRAPH_REQUEST, null, 2))}>
                  Insert example
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </section>

      {createScan.isError ? (
        <div style={{ marginBottom: 16 }}>
          <Alert tone="danger" title="The scan could not be created">
            {createScan.error.message}
          </Alert>
        </div>
      ) : null}

      <div className="form-actions">
        <Link to="/scans" className="btn btn--secondary">
          Cancel
        </Link>
        <button type="button" className="btn btn--primary" onClick={submit} disabled={createScan.isPending || (submitted && hasErrors)}>
          {createScan.isPending ? <LoaderCircle size={15} className="spinner" /> : null}
          {drafts.length > 1 ? `Run scan on ${drafts.length} policies` : 'Run scan'}
        </button>
      </div>
    </>
  )
}
