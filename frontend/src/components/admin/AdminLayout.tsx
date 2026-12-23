import { Suspense, useEffect, useState } from 'react'
import {
  BarChart3,
  CalendarDays,
  CircleDot,
  ClipboardCheck,
  LayoutGrid,
  Loader2,
  LogOut,
  Menu,
  Users,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'

import { useAuth } from '../../lib/auth/authContext'
import { Button } from '../ui/Button'
import { Logo } from '../ui/Logo'

type AdminNavItem = {
  label: string
  icon: LucideIcon
  to?: string
  end?: boolean
  hint?: string
}

const adminNavItems: AdminNavItem[] = [
  { label: 'Overview', icon: LayoutGrid, to: '/admin', end: true },
  { label: 'Applications', icon: ClipboardCheck, to: '/admin/applications' },
  { label: 'Users', icon: Users, to: '/admin/users' },
  { label: 'Venues', icon: BarChart3, to: '/admin/venues' },
  { label: 'Pitches', icon: CircleDot, to: '/admin/pitches' },
  { label: 'Bookings', icon: CalendarDays, to: '/admin/bookings' },
]

export function AdminLayout() {
  const { user, logout } = useAuth()
  const [isOpen, setIsOpen] = useState(false)
  const [isSigningOut, setIsSigningOut] = useState(false)

  useEffect(() => {
    if (!isOpen) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false)
    }
    const previousOverflow = document.body.style.overflow

    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [isOpen])

  async function handleLogout() {
    if (isSigningOut) return
    setIsSigningOut(true)
    try {
      await logout()
    } finally {
      setIsSigningOut(false)
      setIsOpen(false)
    }
  }

  return (
    <div className="min-h-dvh bg-cream">
      <a
        href="#admin-main"
        className="sr-only z-[80] rounded-full bg-ink px-4 py-2 text-sm font-semibold text-cream focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to admin content
      </a>

      {isOpen ? (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-ink/45 backdrop-blur-sm lg:hidden"
          onClick={() => setIsOpen(false)}
        />
      ) : null}

      <aside
        id="admin-sidebar"
        aria-label="Admin navigation"
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-ink/10 bg-forest text-cream transition-transform duration-300 lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-20 items-center justify-between border-b border-cream/10 px-6">
          <Logo tone="light" href="/admin" />
          <button
            type="button"
            className="grid size-9 place-items-center rounded-full text-cream/70 transition-colors hover:bg-cream/10 hover:text-cream lg:hidden"
            aria-label="Close navigation"
            onClick={() => setIsOpen(false)}
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        <div className="px-6 py-6">
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-cream/45">
            Admin panel
          </p>
          <nav aria-label="Admin sections" className="mt-4 space-y-1.5">
            {adminNavItems.map((item) =>
              item.to ? (
                <NavLink
                  key={item.label}
                  to={item.to}
                  end={item.end}
                  onClick={() => setIsOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold transition-colors ${
                      isActive
                        ? 'bg-lime text-ink'
                        : 'text-cream/70 hover:bg-cream/10 hover:text-cream'
                    }`
                  }
                >
                  <item.icon className="size-4.5 shrink-0" aria-hidden="true" />
                  {item.label}
                </NavLink>
              ) : (
                <span
                  key={item.label}
                  aria-disabled="true"
                  title="Not implemented yet"
                  className="flex cursor-not-allowed items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-cream/35"
                >
                  <item.icon className="size-4.5 shrink-0" aria-hidden="true" />
                  <span className="flex-1">{item.label}</span>
                  <span className="rounded-full border border-cream/15 px-2 py-0.5 text-[0.62rem] uppercase tracking-wide">
                    {item.hint ?? 'Soon'}
                  </span>
                </span>
              ),
            )}
          </nav>
        </div>

        <div className="mt-auto border-t border-cream/10 px-6 py-5">
          <p className="text-xs text-cream/50">Signed in as</p>
          <p className="mt-1 truncate text-sm font-semibold text-cream">
            {user?.name ?? 'Administrator'}
          </p>
          <p className="truncate text-xs text-cream/50">
            {user?.phone_number ?? ''}
          </p>
          <Button
            type="button"
            variant="outline-light"
            size="sm"
            className="mt-4 w-full disabled:pointer-events-none disabled:opacity-60"
            onClick={handleLogout}
            disabled={isSigningOut}
          >
            <LogOut className="size-4" aria-hidden="true" />
            {isSigningOut ? 'Signing out…' : 'Log out'}
          </Button>
        </div>
      </aside>

      <div className="lg:pl-72">
        <header className="sticky top-0 z-30 border-b border-ink/10 bg-cream/90 backdrop-blur-xl">
          <div className="mx-auto flex h-20 w-full max-w-7xl items-center gap-4 px-5 sm:px-8 lg:px-10">
            <button
              type="button"
              className="grid size-10 shrink-0 place-items-center rounded-full border border-ink/10 bg-white/70 text-ink lg:hidden"
              aria-label="Open navigation"
              aria-expanded={isOpen}
              aria-controls="admin-sidebar"
              onClick={() => setIsOpen(true)}
            >
              <Menu className="size-5" aria-hidden="true" />
            </button>

            <div className="min-w-0 flex-1">
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-moss">
                SportBooking administration
              </p>
              <p className="mt-1 truncate text-sm font-semibold text-ink">
                {user ? `${user.name} ${user.last_name}`.trim() : 'Administrator'}
              </p>
            </div>

            <span className="hidden rounded-full border border-moss/20 bg-lime/20 px-3 py-1 text-xs font-semibold text-forest sm:inline-flex">
              SuperAdmin
            </span>
          </div>
        </header>

        <main id="admin-main" className="mx-auto w-full max-w-7xl px-5 py-8 sm:px-8 sm:py-10 lg:px-10">
          <Suspense fallback={<AdminPageLoading />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  )
}

function AdminPageLoading() {
  return (
    <div
      className="grid min-h-[50vh] place-items-center"
      role="status"
      aria-label="Loading admin page"
    >
      <Loader2 className="size-6 animate-spin text-moss" aria-hidden="true" />
    </div>
  )
}
