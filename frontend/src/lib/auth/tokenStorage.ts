import type { AuthTokens } from './types'

const STORAGE_KEY = 'sportbooking.auth.session'

export type StoredSession = AuthTokens & {
  remember: boolean
}

/**
 * Storage can be unavailable in private browsing or when the browser blocks
 * third-party storage. Keep an in-memory copy so the current tab still works.
 */
let memorySession: StoredSession | null = null

function safeGet(storage: Storage): string | null {
  try {
    return storage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

function safeSet(storage: Storage, value: string): void {
  try {
    storage.setItem(STORAGE_KEY, value)
  } catch {
    // Fall back to the in-memory session.
  }
}

function safeRemove(storage: Storage): void {
  try {
    storage.removeItem(STORAGE_KEY)
  } catch {
    // Nothing to do.
  }
}

function parseSession(raw: string | null): StoredSession | null {
  if (!raw) return null

  try {
    const value: unknown = JSON.parse(raw)
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null

    const candidate = value as Record<string, unknown>
    if (typeof candidate.access !== 'string' || !candidate.access) return null
    if (typeof candidate.refresh !== 'string' || !candidate.refresh) return null

    return {
      access: candidate.access,
      refresh: candidate.refresh,
      remember: candidate.remember === true,
    }
  } catch {
    return null
  }
}

export function readSession(): StoredSession | null {
  if (typeof window === 'undefined') return memorySession

  const persistent = parseSession(safeGet(window.localStorage))
  if (persistent) {
    memorySession = persistent
    return persistent
  }

  const tabOnly = parseSession(safeGet(window.sessionStorage))
  if (tabOnly) {
    memorySession = tabOnly
    return tabOnly
  }

  return memorySession
}

export function hasSession(): boolean {
  return readSession() !== null
}

export function getAccessToken(): string | null {
  return readSession()?.access ?? null
}

export function getRefreshToken(): string | null {
  return readSession()?.refresh ?? null
}

/**
 * Persists a token pair. When `remember` is omitted, the previous choice is
 * kept — important for rotating refresh tokens, which must stay in the same
 * storage area as the session they replace.
 */
export function saveSession(
  tokens: AuthTokens,
  remember?: boolean,
): StoredSession {
  const existing = readSession()
  const shouldRemember = remember ?? existing?.remember ?? true
  const session: StoredSession = {
    access: tokens.access,
    refresh: tokens.refresh,
    remember: shouldRemember,
  }

  memorySession = session

  if (typeof window !== 'undefined') {
    const target = shouldRemember ? window.localStorage : window.sessionStorage
    const other = shouldRemember ? window.sessionStorage : window.localStorage
    safeSet(target, JSON.stringify(session))
    safeRemove(other)
  }

  return session
}

export function clearSession(): boolean {
  const hadSession = readSession() !== null
  memorySession = null

  if (typeof window !== 'undefined') {
    safeRemove(window.localStorage)
    safeRemove(window.sessionStorage)
  }

  return hadSession
}
