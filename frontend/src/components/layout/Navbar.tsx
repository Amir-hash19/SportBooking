import { useEffect, useState } from 'react'
import { ArrowUpRight, LogOut, Menu, X } from 'lucide-react'
import { NavLink } from 'react-router-dom'

import { navLinks } from '../../data/landing'
import { useAuth } from '../../lib/auth/authContext'
import { Button, ButtonLink } from '../ui/Button'
import { Container } from '../ui/Container'
import { Logo } from '../ui/Logo'

export function Navbar() {
  const { user, status, logout } = useAuth()
  const [isScrolled, setIsScrolled] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  const [isSigningOut, setIsSigningOut] = useState(false)

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 12)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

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

  const closeMenu = () => setIsOpen(false)

  async function handleLogout() {
    if (isSigningOut) return
    setIsSigningOut(true)

    try {
      await logout()
    } finally {
      setIsSigningOut(false)
      closeMenu()
    }
  }

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 border-b transition-colors duration-300 ${
        isScrolled || isOpen
          ? 'border-ink/10 bg-cream/90 backdrop-blur-xl'
          : 'border-transparent bg-transparent'
      }`}
    >
      <Container>
        <div className="flex h-20 items-center justify-between gap-6">
          <Logo />

          <nav aria-label="Primary" className="hidden items-center gap-8 lg:flex">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="group relative text-sm font-medium text-ink/65 transition-colors hover:text-ink"
              >
                {link.label}
                <span className="absolute -bottom-1.5 left-0 h-px w-full origin-left scale-x-0 bg-moss transition-transform duration-300 group-hover:scale-x-100" />
              </a>
            ))}
            {status === 'authenticated' ? (
              <>
                <NavLink
                  to="/venues"
                  className={({ isActive }) =>
                    `group relative text-sm font-medium transition-colors ${
                      isActive ? 'text-moss' : 'text-ink/65 hover:text-ink'
                    }`
                  }
                >
                  Venues
                  <span className="absolute -bottom-1.5 left-0 h-px w-full origin-left scale-x-0 bg-moss transition-transform duration-300 group-hover:scale-x-100" />
                </NavLink>
                <NavLink
                  to="/dashboard"
                  className={({ isActive }) =>
                    `group relative text-sm font-medium transition-colors ${
                      isActive ? 'text-moss' : 'text-ink/65 hover:text-ink'
                    }`
                  }
                >
                  Dashboard
                  <span className="absolute -bottom-1.5 left-0 h-px w-full origin-left scale-x-0 bg-moss transition-transform duration-300 group-hover:scale-x-100" />
                </NavLink>
                <NavLink
                  to="/profile"
                  className={({ isActive }) =>
                    `group relative text-sm font-medium transition-colors ${
                      isActive ? 'text-moss' : 'text-ink/65 hover:text-ink'
                    }`
                  }
                >
                  Profile
                  <span className="absolute -bottom-1.5 left-0 h-px w-full origin-left scale-x-0 bg-moss transition-transform duration-300 group-hover:scale-x-100" />
                </NavLink>
              </>
            ) : null}
          </nav>

          <div className="hidden items-center gap-2 lg:flex">
            {status === 'authenticated' && user ? (
              <>
                <span className="max-w-[12rem] truncate text-sm font-medium text-ink/65">
                  Hi, {user.name}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleLogout}
                  disabled={isSigningOut}
                  className="disabled:pointer-events-none disabled:opacity-60"
                >
                  <LogOut className="size-4" aria-hidden="true" />
                  {isSigningOut ? 'Signing out…' : 'Log out'}
                </Button>
              </>
            ) : status === 'loading' ? (
              <div
                className="h-10 w-40 animate-pulse rounded-full bg-ink/5"
                aria-hidden="true"
              />
            ) : (
              <>
                <a
                  href="/login"
                  className="rounded-full px-4 py-2 text-sm font-semibold text-ink/70 transition-colors hover:text-ink"
                >
                  Log in
                </a>
                <ButtonLink href="/signup" size="sm" className="group">
                  Sign up
                  <ArrowUpRight className="size-4 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </ButtonLink>
              </>
            )}
          </div>

          <button
            type="button"
            className="grid size-11 place-items-center rounded-full border border-ink/10 bg-white/60 text-ink transition-colors hover:bg-white lg:hidden"
            aria-label={isOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={isOpen}
            aria-controls="mobile-menu"
            onClick={() => setIsOpen((open) => !open)}
          >
            {isOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </Container>

      <div
        id="mobile-menu"
        className={`max-h-[calc(100dvh-5rem)] overflow-y-auto border-t border-ink/10 bg-cream/95 backdrop-blur-xl lg:hidden ${
          isOpen ? 'block' : 'hidden'
        }`}
      >
        <Container className="py-5">
          <nav aria-label="Mobile" className="flex flex-col gap-1">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={closeMenu}
                className="rounded-xl px-3 py-3 text-base font-medium text-ink/80 transition-colors hover:bg-ink/5 hover:text-ink"
              >
                {link.label}
              </a>
            ))}
            {status === 'authenticated' ? (
              <>
                <NavLink
                  to="/venues"
                  onClick={closeMenu}
                  className={({ isActive }) =>
                    `rounded-xl px-3 py-3 text-base font-medium transition-colors ${
                      isActive
                        ? 'bg-moss/10 text-moss'
                        : 'text-ink/80 hover:bg-ink/5 hover:text-ink'
                    }`
                  }
                >
                  Venues
                </NavLink>
                <NavLink
                  to="/dashboard"
                  onClick={closeMenu}
                  className={({ isActive }) =>
                    `rounded-xl px-3 py-3 text-base font-medium transition-colors ${
                      isActive
                        ? 'bg-moss/10 text-moss'
                        : 'text-ink/80 hover:bg-ink/5 hover:text-ink'
                    }`
                  }
                >
                  Dashboard
                </NavLink>
                <NavLink
                  to="/profile"
                  onClick={closeMenu}
                  className={({ isActive }) =>
                    `rounded-xl px-3 py-3 text-base font-medium transition-colors ${
                      isActive
                        ? 'bg-moss/10 text-moss'
                        : 'text-ink/80 hover:bg-ink/5 hover:text-ink'
                    }`
                  }
                >
                  Profile
                </NavLink>
              </>
            ) : null}
          </nav>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {status === 'authenticated' && user ? (
              <div className="col-span-2 rounded-2xl border border-ink/10 bg-white/60 p-4">
                <p className="text-sm text-ink/70">
                  Signed in as{' '}
                  <span className="font-semibold text-ink">{user.name}</span>
                </p>
                <Button
                  variant="outline"
                  className="mt-3 w-full disabled:pointer-events-none disabled:opacity-60"
                  onClick={handleLogout}
                  disabled={isSigningOut}
                >
                  <LogOut className="size-4" aria-hidden="true" />
                  {isSigningOut ? 'Signing out…' : 'Log out'}
                </Button>
              </div>
            ) : status === 'loading' ? (
              <div
                className="col-span-2 h-12 animate-pulse rounded-full bg-ink/5"
                aria-hidden="true"
              />
            ) : (
              <>
                <ButtonLink href="/login" variant="outline" onClick={closeMenu}>
                  Log in
                </ButtonLink>
                <ButtonLink href="/signup" onClick={closeMenu}>
                  Sign up
                </ButtonLink>
              </>
            )}
          </div>
        </Container>
      </div>
    </header>
  )
}
