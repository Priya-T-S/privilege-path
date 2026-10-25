import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description?: ReactNode
  actions?: ReactNode
  compact?: boolean
}

export function EmptyState({ icon: Icon, title, description, actions, compact }: EmptyStateProps) {
  return (
    <div className={`empty${compact ? ' empty--compact' : ''}`}>
      <div className="empty__icon">
        <Icon size={18} strokeWidth={1.75} />
      </div>
      <p className="empty__title">{title}</p>
      {description ? <p className="empty__description">{description}</p> : null}
      {actions ? <div className="empty__actions">{actions}</div> : null}
    </div>
  )
}
