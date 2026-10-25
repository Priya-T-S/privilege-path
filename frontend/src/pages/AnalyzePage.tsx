import { CheckCircle2, FileCode2, LoaderCircle } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert } from '../components/ui/Alert'
import { EmptyState } from '../components/ui/EmptyState'
import { PageHeader } from '../components/ui/PageHeader'
import { Severity } from '../components/ui/Severity'
import { useAnalyzePolicy, useCreateScan } from '../hooks/useWorkspaceData'
import { useWorkspace } from '../lib/auth'
import { EXAMPLE_POLICY } from '../types/iam'

function parsePolicy(text: string): { policy: Record<string, unknown> | null; error: string | null } {
  if (!text.trim()) return { policy: null, error: null }
  try {
    const parsed: unknown = JSON.parse(text)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return { policy: null, error: 'A policy document must be a JSON object.' }
    return { policy: parsed as Record<string, unknown>, error: null }
  } catch (error) {
    return { policy: null, error: (error as Error).message }
  }
}

export function AnalyzePage() {
  const { canWrite } = useWorkspace()
  const [text, setText] = useState('')
  const [name, setName] = useState('policy.json')
  const analyze = useAnalyzePolicy()
  const save = useCreateScan()
  const { policy, error } = useMemo(() => parsePolicy(text), [text])
  const lineCount = text ? text.split('\n').length : 0

  const run = () => {
    if (!policy) return
    save.reset()
    analyze.mutate(policy)
  }

  return (
    <>
      <PageHeader
        title="Policy analyzer"
        description="Check a single policy document without saving it. Results stay in this browser unless you save them as a scan."
      />

      <div className="split">
        <section className="card">
          <div className="card__header">
            <h2 className="card__title">Policy document</h2>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setText(JSON.stringify(EXAMPLE_POLICY, null, 2))}>
              Use an example
            </button>
          </div>
          <div className="card__body">
            <textarea
              className="textarea code-input"
              value={text}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') run()
              }}
              spellCheck={false}
              placeholder={'{\n  "Version": "2012-10-17",\n  "Statement": [ ... ]\n}'}
              aria-label="Policy document JSON"
              aria-invalid={Boolean(error)}
              style={{ minHeight: 420 }}
            />
            <div className="editor-meta">
              {error ? <span className="field__error">Invalid JSON: {error}</span> : <span className="tabular">{lineCount ? `${lineCount} lines` : 'Paste a policy to begin'}</span>}
              <span>Ctrl + Enter to analyze</span>
            </div>
          </div>
          <div className="card__footer" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn--primary" onClick={run} disabled={!policy || analyze.isPending}>
              {analyze.isPending ? <LoaderCircle size={15} className="spinner" /> : null}
              Analyze
            </button>
          </div>
        </section>

        <section className="card">
          <div className="card__header">
            <h2 className="card__title">Results</h2>
            {analyze.data ? <span className="card__subtitle tabular">{analyze.data.finding_count} findings</span> : null}
          </div>

          {analyze.isIdle ? <EmptyState icon={FileCode2} title="No results yet" description="Analyze a policy to see which statements grant broad actions or resources." /> : null}
          {analyze.isError ? (
            <div className="card__body">
              <Alert tone="danger" title="Analysis failed">
                {analyze.error.message}
              </Alert>
            </div>
          ) : null}
          {analyze.data && analyze.data.findings.length === 0 ? (
            <EmptyState icon={CheckCircle2} title="No findings" description="No statement matched the supported rules. This is a static check, not a full evaluation of effective access." />
          ) : null}
          {analyze.data && analyze.data.findings.length > 0 ? (
            <div className="result-list">
              {analyze.data.findings.map((finding, index) => (
                <div className="result-item" key={`${finding.rule_id}-${index}`}>
                  <Severity value={finding.severity} />
                  <div>
                    <div className="result-item__title">{finding.title}</div>
                    <div className="result-item__body">{finding.evidence}</div>
                    <div className="result-item__rule mono">{finding.rule_id}</div>
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {analyze.data && canWrite && policy ? (
            <div className="card__footer">
              {save.isSuccess ? (
                <span>
                  Saved.{' '}
                  <Link to={`/scans/${save.data.scan_id}`} className="link">
                    View scan
                  </Link>
                </span>
              ) : (
                <>
                  <input className="input" style={{ height: 28, maxWidth: 220 }} value={name} onChange={(event) => setName(event.target.value)} aria-label="Policy name for the saved scan" maxLength={255} />
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    disabled={save.isPending || !name.trim()}
                    onClick={() => save.mutate({ policies: [{ name: name.trim(), document: policy }] })}
                  >
                    {save.isPending ? <LoaderCircle size={14} className="spinner" /> : null}
                    Save as scan
                  </button>
                </>
              )}
            </div>
          ) : null}
          {save.isError ? (
            <div className="card__body">
              <Alert tone="danger">{save.error.message}</Alert>
            </div>
          ) : null}
        </section>
      </div>
    </>
  )
}
