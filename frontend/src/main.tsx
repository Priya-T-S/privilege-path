import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { AnalyzePage } from './pages/AnalyzePage'
import { FindingsPage } from './pages/FindingsPage'
import { OverviewPage } from './pages/OverviewPage'
import { PathsPage } from './pages/PathsPage'
import { PlaceholderPage } from './pages/PlaceholderPage'
import './index.css'

const queryClient = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false } } })

function App() {
  return <BrowserRouter><Routes><Route element={<AppShell />}><Route path="/" element={<OverviewPage />} /><Route path="/analyze" element={<AnalyzePage />} /><Route path="/paths" element={<PathsPage />} /><Route path="/findings" element={<FindingsPage />} /><Route path="/inventory" element={<PlaceholderPage eyebrow="Posture / inventory" title="Identity inventory" description="See users, roles, groups, resources, and attached policies with workspace-scoped evidence." milestone="Persist imported identity snapshots" />} /><Route path="/remediation" element={<PlaceholderPage eyebrow="Posture / remediation" title="Remediation proposals" description="Draft least-privilege changes and validate them locally before any operator chooses to apply them." milestone="Add policy-diff remediation simulation" />} /><Route path="/drift" element={<PlaceholderPage eyebrow="Posture / drift" title="Permission drift" description="Compare imported snapshots and surface newly granted actions, resources, and trust edges." milestone="Persist scan snapshots and compute diffs" />} /><Route path="/reports" element={<PlaceholderPage eyebrow="Operations / reports" title="Security reports" description="Export evidence-backed JSON and CSV reports from completed scans." milestone="Add report generation services" />} /><Route path="/settings" element={<PlaceholderPage eyebrow="Workspace / settings" title="Workspace settings" description="Manage data boundaries, analysis scope, and future workspace members." milestone="Add authentication and workspace isolation" />} /></Route></Routes></BrowserRouter>
}

createRoot(document.getElementById('root')!).render(<StrictMode><QueryClientProvider client={queryClient}><App /></QueryClientProvider></StrictMode>)
