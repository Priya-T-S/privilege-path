/**
 * Access-token storage.
 *
 * The backend issues bearer tokens (no cookies yet), so the token has to live in
 * script-readable storage. sessionStorage keeps it scoped to the tab and clears it
 * when the tab closes. Moving to an httpOnly cookie is tracked in TASKS.md.
 */

const SESSION_KEY = 'privilegepath.session'

export interface StoredSession {
  token: string
  expiresAt: number
}

export function readSession(): StoredSession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredSession>
    if (typeof parsed.token !== 'string' || typeof parsed.expiresAt !== 'number') return null
    if (parsed.expiresAt <= Date.now()) {
      clearSession()
      return null
    }
    return { token: parsed.token, expiresAt: parsed.expiresAt }
  } catch {
    return null
  }
}

export function writeSession(token: string, expiresInSeconds: number): StoredSession {
  const session = { token, expiresAt: Date.now() + expiresInSeconds * 1000 }
  try {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
  } catch {
    // Storage can be unavailable (private mode, blocked site data). The session then lasts until reload.
  }
  return session
}

export function clearSession(): void {
  try {
    window.sessionStorage.removeItem(SESSION_KEY)
  } catch {
    // Nothing to clear.
  }
}

export function readPreference(key: string): string | null {
  try {
    return window.localStorage.getItem(`privilegepath.${key}`)
  } catch {
    return null
  }
}

export function writePreference(key: string, value: string): void {
  try {
    window.localStorage.setItem(`privilegepath.${key}`, value)
  } catch {
    // Preferences are best-effort.
  }
}
