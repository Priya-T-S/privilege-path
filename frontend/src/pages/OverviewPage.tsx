import { AlertTriangle, ArrowUpRight, CheckCircle2, Crosshair, Database, FileSearch, Network, ShieldAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { FindingCard } from '../components/dashboard/FindingCard'
import { MetricCard } from '../components/dashboard/MetricCard'
import { RiskTrend } from '../components/dashboard/RiskTrend'
import { StatusPill } from '../components/ui/StatusPill'
import { useDefaultAnalysis, useHealth } from '../hooks/useIamAnalysis'

export function OverviewPage() {
  const analysis = useDefaultAnalysis()
  const health = useHealth()
  const findings = analysis.data?.findings ?? []
  const highRiskCount = findings.filter((finding) => finding.severity === 'high' || finding.severity === 'critical').length

  return (
    <div className="page page--overview">
      <div className="hero-strip">
        <div><span className="eyebrow">Security posture / local scan</span><h1>Trace the permission, not the assumption.</h1><p>PrivilegePath turns imported IAM policy data into explainable risk signals, with uncertainty kept visible from the first statement to the last path.</p></div>
        <Link to="/analyze" className="button button--primary"><FileSearch size={16} /> Analyze a policy <ArrowUpRight size={15} /></Link>
      </div>

      <div className="status-line"><span className={`connection-dot ${health.isSuccess ? 'connection-dot--ok' : 'connection-dot--warn'}`} /><span>Analyzer API {health.isSuccess ? 'connected' : 'not connected'}</span><span className="status-line__divider" /><span className="mono">POST /api/v1/analyze</span>{analysis.isFetching ? <span className="status-line__loading">Refreshing analysis…</span> : null}</div>

      <section className="metric-grid" aria-label="Security metrics">
        <MetricCard label="High-risk findings" value={analysis.isLoading ? '—' : String(highRiskCount)} detail="From the current imported policy" icon={ShieldAlert} tone="red" />
        <MetricCard label="Policy statements" value={analysis.isLoading ? '—' : '02'} detail="Static scan fixture, live analysis" icon={Database} tone="cyan" />
        <MetricCard label="Potential paths" value="02" detail="Synthetic graph fixture · review status" icon={Network} tone="amber" />
        <MetricCard label="Resolved checks" value="04" detail="Evidence-backed local validations" icon={CheckCircle2} tone="green" />
      </section>

      <div className="dashboard-grid">
        <section className="panel panel--findings">
          <div className="panel-heading"><div><span className="eyebrow">Live analysis output</span><h2>Priority findings</h2></div><Link to="/findings" className="text-link">View all <ArrowUpRight size={14} /></Link></div>
          {analysis.isError ? <div className="empty-state empty-state--warning"><AlertTriangle size={18} /><div><strong>Analysis API unavailable</strong><p>Start the FastAPI service on port 8000 to render live findings.</p></div></div> : null}
          {!analysis.isError && findings.length === 0 && !analysis.isLoading ? <div className="empty-state"><CheckCircle2 size={18} /><div><strong>No broad permissions found</strong><p>The current policy produced no findings in the supported static rules.</p></div></div> : null}
          <div className="finding-list">{findings.map((finding, index) => <FindingCard key={`${finding.rule_id}-${index}`} finding={finding} index={index} />)}</div>
          {analysis.isLoading ? <div className="loading-line">Running statement-level analysis…</div> : null}
        </section>
        <section className="panel panel--trend">
          <div className="panel-heading"><div><span className="eyebrow">Snapshot posture</span><h2>Risk trend</h2></div><StatusPill label="Demo snapshots" tone="potential" /></div>
          <div className="trend-legend"><span><i className="legend-dot legend-dot--cyan" />Risk index</span><span><i className="legend-dot legend-dot--amber" />Unresolved</span></div>
          <RiskTrend />
          <p className="panel-footnote">Trend data is synthetic until scan history persistence is enabled. It is never presented as a live AWS measurement.</p>
        </section>
      </div>

      <section className="signal-row">
        <div className="signal-card"><Crosshair size={18} /><div><span className="eyebrow">Investigation cue</span><strong>1 conditional transition needs context</strong><p>Review trust conditions before escalating this relationship.</p></div><Link to="/paths" className="icon-link" aria-label="Review attack paths"><ArrowUpRight size={16} /></Link></div>
        <div className="signal-card signal-card--muted"><Database size={18} /><div><span className="eyebrow">Dataset boundary</span><strong>Local imported data only</strong><p>No AWS credentials or live account mutations are active.</p></div></div>
      </section>
    </div>
  )
}
