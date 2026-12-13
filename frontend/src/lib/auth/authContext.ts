import { createContext, useContext } from 'react'

import type {
  AuthStatus,
  AuthUser,
  LoginFormValues,
  SignUpFormValues,
} from './types'

export type AuthContextValue = {
  user: AuthUser | null
  status: AuthStatus
  isAuthenticated: boolean
  login: (values: LoginFormValues, remember: boolean) => Promise<AuthUser>
  signUp: (values: SignUpFormValues) => Promise<AuthUser>
  logout: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth must be used inside <AuthProvider>')
  }

  return context
}
