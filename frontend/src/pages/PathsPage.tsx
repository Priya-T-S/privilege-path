import { useMemo, useState } from 'react'
import { ArrowUpRight, CircleAlert, GitBranch, LockKeyhole, MousePointer2, TriangleAlert } from 'lucide-react'
import { PathGraph } from '../components/paths/PathGraph'
import { SectionHeader } from '../components/ui/SectionHeader'
import { StatusPill } from '../components/ui/StatusPill'
import { usePolicyGraph } from '../hooks/useIamAnalysis'
import type { DemoPath, GraphPath } from '../types/iam'

function toViewPath(path: GraphPath, names: Map<string, string>): DemoPath {
  return {
    id: `${path.target}-${path.path.length}`,
    title: path.path.map((id) => names.get(id) ?? id).join(' → '),
    status: path.status,
    confidence: path.status === 'blocked' ? 'High' : path.status === 'conditional' ? 'Medium' : 'Review',
    note: path.note,
    steps: path.path.map((id, index) => {
      const edge = path.steps[index]
      const nodeName = names.get(id) ?? id
      return {
        id,
        label: nodeName,
        kind: index === 0 ? 'identity' : index === path.path.length - 1 ? 'target' : 'role',
        status: edge?.status ?? path.status,
        evidence: edge ? `Policy-backed edge: ${edge.relationship}` : 'Graph node from imported IAM data',
      }
    }),
  }
}

export function PathsPage() {
  const graph = usePolicyGraph()
  const [selectedIndex, setSelectedIndex] = useState(0)
  const names = useMemo(() => new Map((graph.data?.nodes ?? []).map((node) => [node.id, node.name])), [graph.data?.nodes])
  const viewPaths = useMemo(() => (graph.data?.paths ?? []).map((path) => toViewPath(path, names)), [graph.data?.paths, names])
  const selected = viewPaths[selectedIndex] ?? viewPaths[0]

  return (
    <div className="page">
      <SectionHeader eyebrow="Investigation / relationship graph" title="Attack paths" description="Review possible privilege transitions with status and evidence attached to every step. This view now derives paths from imported IAM identity and trust documents." action={<span className="read-only-badge"><GitBranch size={14} /> No live actions</span>} />
      <div className="caveat-banner"><CircleAlert size={18} /><div><strong>Potential connectivity is not exploitability</strong><p>Path construction is policy-backed, but effective AWS access still depends on controls outside the supported subset. No exploit path is executed.</p></div></div>
      {graph.isError ? <div className="empty-state empty-state--warning"><TriangleAlert size={18} /><div><strong>Policy-backed graph unavailable</strong><p>{graph.error.message}</p><span className="mono">Start the FastAPI service on 127.0.0.1:8000 and retry.</span></div></div> : null}
      {graph.isLoading ? <div className="empty-state"><GitBranch size={18} /><div><strong>Deriving relationship graph</strong><p>Evaluating identity policies and trust policies for bounded paths…</p></div></div> : null}
      {!graph.isLoading && !graph.isError && viewPaths.length === 0 ? <div className="empty-state empty-state--safe"><GitBranch size={18} /><div><strong>No sensitive target paths found</strong><p>The imported graph produced no bounded paths in the supported relationship subset.</p></div></div> : null}
      {selected ? <div className="paths-layout"><aside className="panel path-list-panel"><div className="panel-heading"><div><span className="eyebrow">Policy-backed queue</span><h2>Transitions</h2></div><span className="mono muted">{viewPaths.length} total</span></div><div className="path-list">{viewPaths.map((path, index) => <button key={path.id} className={`path-list-item ${index === selectedIndex ? 'path-list-item--active' : ''}`} onClick={() => setSelectedIndex(index)}><div><span className="mono path-id">{path.id}</span><strong>{path.title}</strong></div><StatusPill label={path.status} tone={path.status} /></button>)}</div></aside><section className="panel path-detail"><div className="panel-heading"><div><span className="eyebrow">Selected relationship</span><h2>{selected.title}</h2></div><div className="path-detail__badges"><StatusPill label={selected.status} tone={selected.status} /><span className="confidence-badge">{selected.confidence} confidence</span></div></div><PathGraph path={selected} /><div className="path-evidence-grid">{selected.steps.map((step, index) => <div className="evidence-step" key={step.id}><div className="evidence-step__number">0{index + 1}</div><div><span className="eyebrow">{step.kind}</span><strong>{step.label}</strong><p>{step.evidence}</p></div></div>)}</div><div className="path-note"><MousePointer2 size={15} /><span>{selected.note}</span><ArrowUpRight size={14} /></div>{graph.data?.limitations.length ? <div className="limitation-note">{graph.data.limitations.join(' ')}</div> : null}</section></div> : null}
      <div className="paths-footer"><LockKeyhole size={15} /><span>Execution is disabled. PrivilegePath only analyzes imported data and proposes evidence-backed next steps.</span></div>
    </div>
  )
}
