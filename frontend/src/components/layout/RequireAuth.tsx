import { LoaderCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../lib/auth'

export function RequireAuth({ children }: { children: ReactNode }) {
  const { status, workspace } = useAuth()
  const location = useLocation()

  if (status === 'loading') {
    return (
      <div className="loading-screen" aria-busy="true">
        <LoaderCircle size={18} className="spinner" aria-label="Loading" />
      </div>
    )
  }

  if (status === 'anonymous' || !workspace) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }

  return <>{children}</>
}

/** Keeps signed-in users away from the login and registration screens. */
export function RedirectIfAuthenticated({ children }: { children: ReactNode }) {
  const { status } = useAuth()
  if (status === 'authenticated') return <Navigate to="/" replace />
  return <>{children}</>
}
