import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'

import {
  getCurrentUser,
  login as loginRequest,
  logout as logoutRequest,
  signUp as signUpRequest,
} from '../api/auth'
import { AUTH_EXPIRED_EVENT } from '../api/client'
import { AuthContext } from './authContext'
import type { AuthContextValue } from './authContext'
import {
  clearSession,
  getRefreshToken,
  hasSession,
  saveSession,
} from './tokenStorage'
import type {
  AuthStatus,
  AuthUser,
  LoginFormValues,
  SignUpFormValues,
} from './types'

type AuthProviderProps = {
  children: ReactNode
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [status, setStatus] = useState<AuthStatus>(() =>
    hasSession() ? 'loading' : 'guest',
  )

  useEffect(() => {
    if (!hasSession()) return

    let cancelled = false

    void getCurrentUser()
      .then((currentUser) => {
        if (cancelled) return
        setUser(currentUser)
        setStatus('authenticated')
      })
      .catch(() => {
        if (cancelled) return
        setUser(null)
        setStatus('guest')
      })

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const handleExpired = () => {
      setUser(null)
      setStatus('guest')
    }

    window.addEventListener(AUTH_EXPIRED_EVENT, handleExpired)
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleExpired)
  }, [])

  const login = useCallback(
    async (
      values: LoginFormValues,
      remember: boolean,
    ): Promise<AuthUser> => {
      const result = await loginRequest(values)
      saveSession(result.tokens, remember)
      setUser(result.user)
      setStatus('authenticated')
      return result.user
    },
    [],
  )

  const signUp = useCallback(
    async (values: SignUpFormValues): Promise<AuthUser> => {
      const result = await signUpRequest(values)
      // Sign-up has no remember-me control; keep the new session persistent.
      saveSession(result.tokens, true)
      setUser(result.user)
      setStatus('authenticated')
      return result.user
    },
    [],
  )

  const logout = useCallback(async (): Promise<void> => {
    const refresh = getRefreshToken()

    try {
      if (refresh) await logoutRequest(refresh)
    } catch {
      // The local session is cleared even if the server cannot be reached.
    } finally {
      clearSession()
      setUser(null)
      setStatus('guest')
    }
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      isAuthenticated: status === 'authenticated',
      login,
      signUp,
      logout,
    }),
    [user, status, login, signUp, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
