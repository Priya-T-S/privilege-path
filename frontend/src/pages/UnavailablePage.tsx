import type { LucideIcon } from 'lucide-react'
import { EmptyState } from '../components/ui/EmptyState'
import { PageHeader } from '../components/ui/PageHeader'

interface UnavailablePageProps {
  title: string
  icon: LucideIcon
  summary: string
}

/** A feature that is planned but not built. Shows no sample data. */
export function UnavailablePage({ title, icon, summary }: UnavailablePageProps) {
  return (
    <>
      <PageHeader title={title} />
      <div className="card">
        <EmptyState icon={icon} title={`${title} isn’t available yet`} description={summary} />
      </div>
    </>
  )
}
