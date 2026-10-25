import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { FindingCard } from '../components/dashboard/FindingCard'
import { SectionHeader } from '../components/ui/SectionHeader'
import { useDefaultAnalysis } from '../hooks/useIamAnalysis'

export function FindingsPage() {
  const analysis = useDefaultAnalysis()
  const findings = analysis.data?.findings ?? []
  return <div className="page"><SectionHeader eyebrow="Posture / findings" title="Evidence-backed findings" description="Every finding below is returned by the current policy analyzer. Severity is a prioritization signal, not a claim of exploitability." />{analysis.isError ? <div className="empty-state empty-state--warning"><AlertTriangle size={18} /><div><strong>Findings are unavailable</strong><p>{analysis.error.message}</p></div></div> : null}{!analysis.isLoading && !analysis.isError && findings.length === 0 ? <div className="empty-state empty-state--safe"><CheckCircle2 size={18} /><div><strong>No findings returned</strong><p>The imported policy has no matches in the supported static rules.</p></div></div> : null}<div className="finding-list finding-list--wide">{findings.map((finding, index) => <FindingCard key={`${finding.rule_id}-${index}`} finding={finding} index={index} />)}</div></div>
}
