import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { AuthResult, CurrentUser, WorkspaceMembership, WorkspaceRole } from '../types/api'
import { api, setAccessToken, setUnauthorizedHandler } from './api'
import { clearSession, readPreference, readSession, writePreference, writeSession } from './session'

type SignOutReason = 'manual' | 'expired'

interface AuthContextValue {
  status: 'anonymous' | 'loading' | 'authenticated'
  user: CurrentUser | null
  workspace: WorkspaceMembership | null
  signOutReason: SignOutReason | null
  completeSignIn: (result: AuthResult) => void
  signOut: (reason?: SignOutReason) => void
  selectWorkspace: (workspaceId: string) => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

const ROLE_RANK: Record<WorkspaceRole, number> = { viewer: 1, analyst: 2, admin: 3 }

function initialToken(): string | null {
  const session = readSession()
  // Set synchronously so the first render's queries already carry the header.
  setAccessToken(session?.token ?? null)
  return session?.token ?? null
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [token, setToken] = useState<string | null>(initialToken)
  const [signOutReason, setSignOutReason] = useState<SignOutReason | null>(null)
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string | null>(() => readPreference('workspace'))

  const meQuery = useQuery({
    queryKey: ['me', token],
    queryFn: ({ signal }) => api.me(signal),
    enabled: token !== null,
    staleTime: 5 * 60_000,
    retry: false,
  })

  const signOut = useCallback(
    (reason: SignOutReason = 'manual') => {
      clearSession()
      setAccessToken(null)
      setToken(null)
      setSignOutReason(reason)
      queryClient.clear()
    },
    [queryClient],
  )

  useEffect(() => {
    setUnauthorizedHandler(() => signOut('expired'))
    return () => setUnauthorizedHandler(null)
  }, [signOut])

  // Expire the session client-side at the token's expiry instead of waiting for the next 401.
  useEffect(() => {
    const session = readSession()
    if (!token || !session) return
    const timer = window.setTimeout(() => signOut('expired'), Math.max(0, session.expiresAt - Date.now()))
    return () => window.clearTimeout(timer)
  }, [token, signOut])

  const completeSignIn = useCallback((result: AuthResult) => {
    writeSession(result.access_token, result.expires_in)
    setAccessToken(result.access_token)
    setSignOutReason(null)
    setSelectedWorkspaceId((current) => current ?? result.workspace_id)
    setToken(result.access_token)
  }, [])

  const selectWorkspace = useCallback(
    (workspaceId: string) => {
      writePreference('workspace', workspaceId)
      setSelectedWorkspaceId(workspaceId)
      queryClient.removeQueries({ queryKey: ['workspace'] })
    },
    [queryClient],
  )

  const value = useMemo<AuthContextValue>(() => {
    const user = meQuery.data ?? null
    const memberships = user?.workspaces ?? []
    // A stored preference is only a hint; it must match a membership the server returned.
    const workspace = memberships.find((item) => item.workspace_id === selectedWorkspaceId) ?? memberships[0] ?? null
    const status = token === null || meQuery.isError ? 'anonymous' : user ? 'authenticated' : 'loading'
    return { status, user, workspace, signOutReason, completeSignIn, signOut, selectWorkspace }
  }, [meQuery.data, meQuery.isError, selectedWorkspaceId, token, signOutReason, completeSignIn, signOut, selectWorkspace])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>.')
  return context
}

/** The active workspace. Only call from routes rendered behind <RequireAuth>. */
export function useWorkspace() {
  const { workspace, user } = useAuth()
  if (!workspace || !user) throw new Error('useWorkspace requires an authenticated session with a workspace.')
  const rank = ROLE_RANK[workspace.role] ?? 0
  return {
    workspaceId: workspace.workspace_id,
    workspaceName: workspace.name,
    role: workspace.role,
    userId: user.id,
    canWrite: rank >= ROLE_RANK.analyst,
    isAdmin: rank >= ROLE_RANK.admin,
  }
}
