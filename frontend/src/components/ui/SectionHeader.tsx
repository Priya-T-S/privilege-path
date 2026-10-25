type SectionHeaderProps = {
  eyebrow: string
  title: string
  description: string
  action?: React.ReactNode
}

export function SectionHeader({ eyebrow, title, description, action }: SectionHeaderProps) {
  return (
    <div className="section-header">
      <div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>
      {action ? <div className="section-header__action">{action}</div> : null}
    </div>
  )
}
