import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { Activity, Boxes, ChevronLeft, ChevronRight, FileSearch, GitCompareArrows, LayoutDashboard, Network, ScrollText, Settings2, ShieldCheck, Sparkles } from 'lucide-react'

const primaryNav = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/analyze', label: 'Analyze policy', icon: FileSearch },
  { to: '/paths', label: 'Attack paths', icon: Network },
  { to: '/findings', label: 'Findings', icon: ShieldCheck },
]

const inventoryNav = [
  { to: '/inventory', label: 'Identity inventory', icon: Boxes },
  { to: '/remediation', label: 'Remediation', icon: Sparkles },
  { to: '/drift', label: 'Permission drift', icon: GitCompareArrows },
  { to: '/reports', label: 'Reports', icon: ScrollText },
]

export function AppShell() {
  const [collapsed, setCollapsed] = useState(false)
  return (
    <div className={`app-shell ${collapsed ? 'app-shell--collapsed' : ''}`}>
      <aside className="sidebar">
        <div className="brand-lockup">
          <div className="brand-mark" aria-hidden="true"><span /><span /></div>
          <div className="brand-copy"><strong>PrivilegePath</strong><span>IAM risk analysis</span></div>
        </div>
        <button className="collapse-button" onClick={() => setCollapsed((value) => !value)} aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}>
          {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
        </button>
        <nav className="sidebar-nav" aria-label="Primary navigation">
          <div className="nav-group-label">Investigation</div>
          {primaryNav.map(({ to, label, icon: Icon, end }) => <NavLink key={to} to={to} end={end} className="nav-link"><Icon size={17} /><span>{label}</span></NavLink>)}
          <div className="nav-group-label">Posture</div>
          {inventoryNav.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} className="nav-link"><Icon size={17} /><span>{label}</span></NavLink>)}
        </nav>
        <div className="sidebar-footer"><NavLink to="/settings" className="nav-link"><Settings2 size={17} /><span>Workspace settings</span></NavLink><div className="sidebar-status"><span className="live-dot" /> <span>Local analysis mode</span></div></div>
      </aside>
      <main className="main-stage">
        <header className="topbar">
          <div className="breadcrumb"><Activity size={15} /><span>Workspace</span><span className="breadcrumb-divider">/</span><strong>Security posture</strong></div>
          <div className="topbar-actions"><span className="environment-badge"><span className="live-dot" /> LOCAL DATASET</span><button className="avatar-button" aria-label="Open user menu">PT</button></div>
        </header>
        <div className="content-scroll"><Outlet /></div>
      </main>
    </div>
  )
}
