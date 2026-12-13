import { useState } from 'react'
import { LogOut } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

import { useAuth } from '../../lib/auth/authContext'
import type { AuthUser } from '../../lib/auth/types'
import { Button } from '../ui/Button'

type AlreadySignedInProps = {
  user: AuthUser
}

export function AlreadySignedIn({ user }: AlreadySignedInProps) {
  const { logout } = useAuth()
  const navigate = useNavigate()
  const [isSigningOut, setIsSigningOut] = useState(false)

  async function handleLogout() {
    if (isSigningOut) return
    setIsSigningOut(true)

    try {
      await logout()
    } finally {
      setIsSigningOut(false)
    }
  }

  return (
    <div className="rounded-3xl border border-ink/10 bg-white/70 p-6 shadow-[0_20px_60px_-40px_rgb(10_31_22/0.45)] backdrop-blur">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-moss">
        Signed in
      </p>
      <p className="mt-2 font-display text-2xl font-bold tracking-[-0.02em] text-ink">
        {user.name} {user.last_name}
      </p>
      <p className="mt-1 text-sm text-stone">{user.phone_number}</p>
      <p className="mt-4 text-sm leading-relaxed text-stone">
        You already have an active session. Continue to the homepage, or sign
        out to use another account.
      </p>

      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <Button
          type="button"
          className="flex-1"
          onClick={() => navigate('/')}
        >
          Back to homepage
        </Button>
        <Button
          type="button"
          variant="outline"
          className="flex-1 disabled:pointer-events-none disabled:opacity-60"
          onClick={handleLogout}
          disabled={isSigningOut}
        >
          <LogOut className="size-4" aria-hidden="true" />
          {isSigningOut ? 'Signing out…' : 'Log out'}
        </Button>
      </div>
    </div>
  )
}
