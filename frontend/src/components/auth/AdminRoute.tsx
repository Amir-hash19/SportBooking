import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'

import { useAuth } from '../../lib/auth/authContext'
import { AuthLoading } from './AuthLoading'
import { ButtonLink } from '../ui/Button'

type AdminRouteProps = {
  children: ReactNode
}

export function AdminRoute({ children }: AdminRouteProps) {
  const { user, status, isAuthenticated } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <AuthLoading />

  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}${location.hash}` }}
      />
    )
  }

  if (!user?.is_super_admin) return <AdminAccessDenied />

  return <>{children}</>
}

function AdminAccessDenied() {
  return (
    <main className="grid min-h-dvh place-items-center bg-cream px-5 py-16">
      <div className="w-full max-w-lg rounded-3xl border border-ink/10 bg-white/70 p-8 text-center shadow-[0_24px_80px_-50px_rgb(10_31_22/0.6)]">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-danger">
          Access denied
        </p>
        <h1 className="mt-4 font-display text-3xl font-extrabold tracking-[-0.03em] text-ink">
          Admin area is restricted
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-stone">
          Your account is not recognized as a SuperAdmin by the server, so the
          admin panel is unavailable.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <ButtonLink href="/dashboard">Back to dashboard</ButtonLink>
          <ButtonLink href="/profile" variant="outline">
            View profile
          </ButtonLink>
        </div>
      </div>
    </main>
  )
}
