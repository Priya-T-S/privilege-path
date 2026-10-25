import {
  Boxes,
  ChevronsUpDown,
  FileCode2,
  FileText,
  GitCompareArrows,
  LayoutGrid,
  ListChecks,
  LogOut,
  Menu,
  Moon,
  Network,
  Radar,
  Settings,
  Sun,
  Wrench,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Suspense, useCallback, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useDismiss } from '../../hooks/useDismiss'
import { useAuth, useWorkspace } from '../../lib/auth'
import { capitalize, initials } from '../../lib/format'
import { useTheme } from '../../lib/theme'
import { Logo } from '../ui/Logo'

interface NavEntry {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
}

const NAV_SECTIONS: { label?: string; items: NavEntry[] }[] = [
  {
    items: [
      { to: '/', label: 'Overview', icon: LayoutGrid, end: true },
      { to: '/scans', label: 'Scans', icon: Radar },
      { to: '/findings', label: 'Findings', icon: ListChecks },
      { to: '/paths', label: 'Attack paths', icon: Network },
    ],
  },
  {
    label: 'Tools',
    items: [{ to: '/analyze', label: 'Policy analyzer', icon: FileCode2 }],
  },
  {
    label: 'Posture',
    items: [
      { to: '/inventory', label: 'Inventory', icon: Boxes },
      { to: '/remediation', label: 'Remediation', icon: Wrench },
      { to: '/drift', label: 'Drift', icon: GitCompareArrows },
      { to: '/reports', label: 'Reports', icon: FileText },
    ],
  },
]

const PAGE_TITLES: [prefix: string, title: string][] = [
  ['/scans/new', 'New scan'],
  ['/scans/', 'Scan'],
  ['/scans', 'Scans'],
  ['/findings', 'Findings'],
  ['/paths', 'Attack paths'],
  ['/analyze', 'Policy analyzer'],
  ['/inventory', 'Inventory'],
  ['/remediation', 'Remediation'],
  ['/drift', 'Drift'],
  ['/reports', 'Reports'],
  ['/settings', 'Settings'],
]

function pageTitle(pathname: string): string {
  if (pathname === '/') return 'Overview'
  return PAGE_TITLES.find(([prefix]) => pathname.startsWith(prefix))?.[1] ?? 'Not found'
}

export function AppShell() {
  const location = useLocation()
  const [navOpen, setNavOpen] = useState(false)
  const { workspaceName } = useWorkspace()
  const title = pageTitle(location.pathname)

  useEffect(() => setNavOpen(false), [location.pathname])

  useEffect(() => {
    document.title = `${title} · ${workspaceName} · PrivilegePath`
  }, [title, workspaceName])

  return (
    <div className={`shell${navOpen ? ' shell--nav-open' : ''}`}>
      <Sidebar />
      <div className="scrim" onClick={() => setNavOpen(false)} aria-hidden="true" />
      <div className="main">
        <header className="topbar">
          <button type="button" className="icon-btn topbar__menu" onClick={() => setNavOpen(true)} aria-label="Open navigation">
            <Menu size={17} />
          </button>
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            <span className="breadcrumbs__workspace truncate">{workspaceName}</span>
            <span className="breadcrumbs__sep">/</span>
            <span className="breadcrumbs__current truncate" aria-current="page">
              {title}
            </span>
          </nav>
          <div className="topbar__actions">
            <ThemeToggle />
            <UserMenu />
          </div>
        </header>
        <main className="content" id="main">
          <Suspense fallback={null}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  )
}

function Sidebar() {
  return (
    <aside className="sidebar" aria-label="Main navigation">
      <div className="sidebar__header">
        <WorkspaceSwitcher />
      </div>
      {NAV_SECTIONS.map((section, index) => (
        <div className="sidebar__section" key={section.label ?? index}>
          {section.label ? <div className="sidebar__label">{section.label}</div> : null}
          {section.items.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className="nav-item">
              <Icon size={16} strokeWidth={1.75} />
              {label}
            </NavLink>
          ))}
        </div>
      ))}
      <div className="sidebar__footer">
        <NavLink to="/settings" className="nav-item">
          <Settings size={16} strokeWidth={1.75} />
          Settings
        </NavLink>
      </div>
    </aside>
  )
}

function WorkspaceSwitcher() {
  const { user, selectWorkspace } = useAuth()
  const { workspaceId, workspaceName } = useWorkspace()
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const ref = useDismiss<HTMLDivElement>(open, close)
  const workspaces = user?.workspaces ?? []
  const switchable = workspaces.length > 1

  return (
    <div className="menu-anchor" ref={ref}>
      <button
        type="button"
        className="workspace-switch"
        onClick={() => setOpen((value) => !value)}
        disabled={!switchable}
        aria-haspopup={switchable ? 'menu' : undefined}
        aria-expanded={switchable ? open : undefined}
      >
        <Logo />
        <span className="workspace-switch__name truncate">{workspaceName}</span>
        {switchable ? <ChevronsUpDown size={14} className="workspace-switch__chevron" /> : null}
      </button>
      {open ? (
        <div className="menu menu--below" role="menu">
          {workspaces.map((item) => (
            <button
              key={item.workspace_id}
              type="button"
              role="menuitemradio"
              aria-checked={item.workspace_id === workspaceId}
              className="menu__item"
              onClick={() => {
                selectWorkspace(item.workspace_id)
                close()
              }}
            >
              <span className="truncate" style={{ flex: 1 }}>
                {item.name}
              </span>
              <span className="muted">{capitalize(item.role)}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function ThemeToggle() {
  const { theme, toggle } = useTheme()
  const label = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
  return (
    <button type="button" className="icon-btn" onClick={toggle} aria-label={label} title={label}>
      {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
    </button>
  )
}

function UserMenu() {
  const { user, signOut } = useAuth()
  const { role } = useWorkspace()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const ref = useDismiss<HTMLDivElement>(open, close)
  if (!user) return null

  return (
    <div className="menu-anchor" ref={ref}>
      <button type="button" className="avatar-btn" onClick={() => setOpen((value) => !value)} aria-haspopup="menu" aria-expanded={open} aria-label="Account menu">
        <span className="avatar">{initials(user.email)}</span>
      </button>
      {open ? (
        <div className="menu menu--right" role="menu">
          <div className="menu__header">
            <div className="truncate" style={{ fontWeight: 500 }}>
              {user.email}
            </div>
            <div className="muted" style={{ fontSize: 'var(--text-sm)' }}>
              {capitalize(role)}
            </div>
          </div>
          <Link to="/settings" role="menuitem" className="menu__item" onClick={close}>
            <Settings size={15} />
            Settings
          </Link>
          <div className="menu__separator" />
          <button
            type="button"
            role="menuitem"
            className="menu__item"
            onClick={() => {
              signOut('manual')
              navigate('/login', { replace: true })
            }}
          >
            <LogOut size={15} />
            Sign out
          </button>
        </div>
      ) : null}
    </div>
  )
}
