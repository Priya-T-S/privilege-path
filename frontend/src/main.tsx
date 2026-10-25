import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { FileText, GitCompareArrows, Wrench } from 'lucide-react'
import { lazy, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { RedirectIfAuthenticated, RequireAuth } from './components/layout/RequireAuth'
import { ApiError } from './lib/api'
import { AuthProvider } from './lib/auth'
import { ThemeProvider } from './lib/theme'
import { LoginPage } from './pages/auth/LoginPage'
import { RegisterPage } from './pages/auth/RegisterPage'
import './index.css'

// Workspace pages are split per route so the sign-in screen doesn't download the chart and graph libraries.
const page = <K extends string>(load: () => Promise<Record<K, React.ComponentType<never>>>, name: K) =>
  lazy(async () => ({ default: (await load())[name] as React.ComponentType }))
const AnalyzePage = page(() => import('./pages/AnalyzePage'), 'AnalyzePage')
const FindingsPage = page(() => import('./pages/FindingsPage'), 'FindingsPage')
const InventoryPage = page(() => import('./pages/InventoryPage'), 'InventoryPage')
const NewScanPage = page(() => import('./pages/NewScanPage'), 'NewScanPage')
const NotFoundPage = page(() => import('./pages/NotFoundPage'), 'NotFoundPage')
const OverviewPage = page(() => import('./pages/OverviewPage'), 'OverviewPage')
const PathsPage = page(() => import('./pages/PathsPage'), 'PathsPage')
const ScanDetailPage = page(() => import('./pages/ScanDetailPage'), 'ScanDetailPage')
const ScansPage = page(() => import('./pages/ScansPage'), 'ScansPage')
const SettingsPage = page(() => import('./pages/SettingsPage'), 'SettingsPage')
const UnavailablePage = lazy(async () => ({ default: (await import('./pages/UnavailablePage')).UnavailablePage }))

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 30_000,
      // Client errors (auth, not found, validation) will not succeed on retry.
      retry: (failureCount, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && failureCount < 2,
    },
  },
})

function App() {
  return (
    <Routes>
      <Route path="/login" element={<RedirectIfAuthenticated><LoginPage /></RedirectIfAuthenticated>} />
      <Route path="/register" element={<RedirectIfAuthenticated><RegisterPage /></RedirectIfAuthenticated>} />
      <Route element={<RequireAuth><AppShell /></RequireAuth>}>
        <Route path="/" element={<OverviewPage />} />
        <Route path="/scans" element={<ScansPage />} />
        <Route path="/scans/new" element={<NewScanPage />} />
        <Route path="/scans/:scanId" element={<ScanDetailPage />} />
        <Route path="/findings" element={<FindingsPage />} />
        <Route path="/paths" element={<PathsPage />} />
        <Route path="/analyze" element={<AnalyzePage />} />
        <Route path="/inventory" element={<InventoryPage />} />
        <Route
          path="/remediation"
          element={<UnavailablePage title="Remediation" icon={Wrench} summary="Least-privilege policy changes, simulated against your imported data before anyone applies them." />}
        />
        <Route path="/drift" element={<UnavailablePage title="Drift" icon={GitCompareArrows} summary="Compare two scans to see newly granted actions, resources, and trust relationships." />} />
        <Route path="/reports" element={<UnavailablePage title="Reports" icon={FileText} summary="Export a scan’s findings and paths as JSON or CSV for audits and ticketing." />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <BrowserRouter>
          <AuthProvider>
            <App />
          </AuthProvider>
        </BrowserRouter>
      </ThemeProvider>
    </QueryClientProvider>
  </StrictMode>,
)
