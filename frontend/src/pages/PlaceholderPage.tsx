import { Construction, LockKeyhole } from 'lucide-react'
import { SectionHeader } from '../components/ui/SectionHeader'

type PlaceholderPageProps = { eyebrow: string; title: string; description: string; milestone: string }

export function PlaceholderPage({ eyebrow, title, description, milestone }: PlaceholderPageProps) {
  return <div className="page"><SectionHeader eyebrow={eyebrow} title={title} description={description} /><div className="roadmap-card"><div className="roadmap-card__icon"><Construction size={22} /></div><div><span className="eyebrow">Next implementation slice</span><h2>{milestone}</h2><p>This route is intentionally not populated with fabricated data. It will connect to the real analysis and persistence services when that milestone is implemented.</p><div className="roadmap-card__boundary"><LockKeyhole size={14} /> No live cloud changes or remediation actions are available here.</div></div></div></div>
}
