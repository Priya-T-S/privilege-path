import type {
  AttackPathPage,
  AuditEventPage,
  AuthResult,
  CurrentUser,
  FindingPage,
  Inventory,
  Scan,
  ScanImportRequest,
  ScanImportResult,
  ScanPage,
  WorkspaceSummary,
} from '../types/api'
import type { AnalyzeResponse, HealthResponse } from '../types/iam'

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

let accessToken: string | null = null
let onUnauthorized: (() => void) | null = null

export function setAccessToken(token: string | null): void {
  accessToken = token
}

/** Registered by the auth provider so an expired or revoked token signs the user out everywhere. */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler
}

type QueryValue = string | number | undefined | null

interface RequestOptions {
  method?: 'GET' | 'POST'
  body?: unknown
  query?: Record<string, QueryValue>
  signal?: AbortSignal
  authenticated?: boolean
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, signal, authenticated = true } = options
  const url = new URL(path, window.location.origin)
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value))
  }

  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (authenticated && accessToken) headers.Authorization = `Bearer ${accessToken}`

  let response: Response
  try {
    response = await fetch(url, { method, headers, signal, body: body === undefined ? undefined : JSON.stringify(body) })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError(0, 'Could not reach the PrivilegePath API. Check that the backend is running.')
  }

  if (response.status === 401 && authenticated && accessToken) onUnauthorized?.()
  if (!response.ok) throw new ApiError(response.status, await readErrorMessage(response))
  return (await response.json()) as T
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as { detail?: unknown }
    const { detail } = payload
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail)) {
      return detail
        .map((item: { msg?: string; loc?: unknown[] }) => {
          const field = Array.isArray(item.loc) ? item.loc.filter((part) => part !== 'body').join(' › ') : ''
          return field ? `${field}: ${item.msg ?? 'invalid value'}` : (item.msg ?? 'Invalid value')
        })
        .join('\n')
    }
  } catch {
    // Fall through to the generic message.
  }
  if (response.status >= 500) return 'The server ran into a problem. Try again in a moment.'
  return `Request failed (${response.status}).`
}

const workspacePath = (workspaceId: string, suffix = '') => `/api/v1/workspaces/${encodeURIComponent(workspaceId)}${suffix}`

export const api = {
  health: () => request<HealthResponse>('/health', { authenticated: false }),

  register: (body: { email: string; password: string; workspace_name?: string }) =>
    request<AuthResult>('/api/v1/auth/register', { method: 'POST', body, authenticated: false }),
  login: (body: { email: string; password: string }) =>
    request<AuthResult>('/api/v1/auth/login', { method: 'POST', body, authenticated: false }),
  me: (signal?: AbortSignal) => request<CurrentUser>('/api/v1/auth/me', { signal }),

  summary: (workspaceId: string, signal?: AbortSignal) => request<WorkspaceSummary>(workspacePath(workspaceId, '/summary'), { signal }),
  scans: (workspaceId: string, query: { limit?: number; offset?: number }, signal?: AbortSignal) =>
    request<ScanPage>(workspacePath(workspaceId, '/scans'), { query, signal }),
  scan: (workspaceId: string, scanId: string, signal?: AbortSignal) =>
    request<Scan>(workspacePath(workspaceId, `/scans/${encodeURIComponent(scanId)}`), { signal }),
  createScan: (workspaceId: string, body: ScanImportRequest) =>
    request<ScanImportResult>(workspacePath(workspaceId, '/scans'), { method: 'POST', body: { ...body, source: 'import' } }),
  findings: (workspaceId: string, query: { scan_id?: string; severity?: string; limit?: number; offset?: number }, signal?: AbortSignal) =>
    request<FindingPage>(workspacePath(workspaceId, '/findings'), { query, signal }),
  attackPaths: (workspaceId: string, query: { scan_id?: string; limit?: number; offset?: number }, signal?: AbortSignal) =>
    request<AttackPathPage>(workspacePath(workspaceId, '/attack-paths'), { query, signal }),
  inventory: (workspaceId: string, signal?: AbortSignal) => request<Inventory>(workspacePath(workspaceId, '/inventory'), { signal }),
  auditEvents: (workspaceId: string, query: { limit?: number; offset?: number }, signal?: AbortSignal) =>
    request<AuditEventPage>(workspacePath(workspaceId, '/audit-events'), { query, signal }),

  analyzePolicy: (policy: Record<string, unknown>) =>
    request<AnalyzeResponse>('/api/v1/analyze', { method: 'POST', body: { policy }, authenticated: false }),
}
