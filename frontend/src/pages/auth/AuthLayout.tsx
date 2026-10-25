import type { ReactNode } from 'react'
import { useEffect } from 'react'
import { Logo } from '../../components/ui/Logo'

interface AuthLayoutProps {
  title: string
  subtitle: string
  children: ReactNode
  footer: ReactNode
}

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  useEffect(() => {
    document.title = `${title} · PrivilegePath`
  }, [title])

  return (
    <div className="auth">
      <div className="auth__brand">
        <Logo size={26} />
        PrivilegePath
      </div>
      <main className="auth__panel">
        <h1 className="auth__title">{title}</h1>
        <p className="auth__subtitle">{subtitle}</p>
        {children}
        <p className="auth__switch">{footer}</p>
      </main>
      <p className="auth__footnote">PrivilegePath analyzes imported IAM data. It never changes your cloud resources.</p>
    </div>
  )
}
