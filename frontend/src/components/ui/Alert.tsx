import { CircleAlert, Info, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'

interface AlertProps {
  tone?: 'info' | 'warning' | 'danger'
  title?: string
  children?: ReactNode
}

const ICONS = { info: Info, warning: TriangleAlert, danger: CircleAlert }

export function Alert({ tone = 'info', title, children }: AlertProps) {
  const Icon = ICONS[tone]
  return (
    <div className={`alert${tone === 'info' ? '' : ` alert--${tone}`}`} role={tone === 'danger' ? 'alert' : 'status'}>
      <Icon size={15} />
      <div>
        {title ? <p className="alert__title">{title}</p> : null}
        {children ? <div style={{ whiteSpace: 'pre-line' }}>{children}</div> : null}
      </div>
    </div>
  )
}

export function QueryError({ error, title = 'Couldn’t load this data' }: { error: Error; title?: string }) {
  return (
    <Alert tone="danger" title={title}>
      {error.message}
    </Alert>
  )
}
