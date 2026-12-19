import type { ReactNode } from 'react'
import { ArrowLeft, Check, Sparkles } from 'lucide-react'

import { images } from '../../data/landing'
import { Logo } from '../ui/Logo'

type AuthLayoutProps = {
  eyebrow: string
  title: string
  subtitle: ReactNode
  asideTitle?: string
  asideText?: string
  children: ReactNode
}

const currentYear = new Date().getFullYear()

const highlights = [
  'Verified venues',
  'Live availability',
  'Instant confirmation',
]

export function AuthLayout({
  eyebrow,
  title,
  subtitle,
  asideTitle = 'Find your pitch. Bring your game.',
  asideText = 'Book verified sports facilities with live availability and instant confirmation.',
  children,
}: AuthLayoutProps) {
  return (
    <div className="relative min-h-dvh overflow-hidden bg-cream">
      <div
        className="pointer-events-none absolute inset-0 grid-lines opacity-60"
        aria-hidden="true"
      />

      <div className="relative grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,0.95fr)]">
        <div className="flex min-h-dvh flex-col px-5 pb-8 pt-6 sm:px-8 lg:px-12 xl:px-16">
          <div className="flex items-center justify-between gap-4">
            <Logo href="/" />
            <a
              href="/"
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold text-ink/65 transition-colors hover:bg-ink/5 hover:text-ink"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to home
            </a>
          </div>

          <main
            id="auth-main"
            className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10 sm:py-14"
          >
            <p className="mb-3 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-moss">
              <span
                className="size-1.5 rounded-full bg-lime ring-4 ring-lime/25"
                aria-hidden="true"
              />
              {eyebrow}
            </p>

            <h1 className="font-display text-[2.1rem] font-extrabold leading-[1.08] tracking-[-0.035em] text-ink sm:text-[2.5rem]">
              {title}
            </h1>

            <p className="mt-3 text-[0.95rem] leading-relaxed text-stone">
              {subtitle}
            </p>

            <div className="mt-7">{children}</div>
          </main>

          <p className="mx-auto w-full max-w-md text-xs text-stone/80">
            © {currentYear} SportBooking · Token-based secure sign-in
          </p>
        </div>

        <aside
          className="relative hidden p-4 pl-0 lg:block"
          aria-label="SportBooking highlights"
        >
          <div className="relative h-[calc(100dvh-2rem)] overflow-hidden rounded-[2rem] bg-ink">
            <img
              src={images.hero}
              alt={images.heroAlt}
              className="absolute inset-0 size-full object-cover opacity-65"
            />
            <div
              className="absolute inset-0 bg-gradient-to-b from-ink/30 via-ink/40 to-ink/95"
              aria-hidden="true"
            />
            <div
              className="hero-glow absolute inset-0 opacity-70"
              aria-hidden="true"
            />
            <div
              className="absolute inset-0 grid-lines-light opacity-40"
              aria-hidden="true"
            />

            <div className="relative flex h-full flex-col justify-between p-10">
              <div className="flex items-center gap-2 self-start rounded-full border border-cream/15 bg-cream/10 px-3.5 py-1.5 text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-cream backdrop-blur">
                <Sparkles className="size-3.5 text-lime" aria-hidden="true" />
                Player access
              </div>

              <div className="max-w-sm">
                <h2 className="font-display text-4xl font-extrabold leading-[1.05] tracking-[-0.04em] text-cream">
                  {asideTitle}
                </h2>
                <p className="mt-4 text-sm leading-relaxed text-cream/70">
                  {asideText}
                </p>

                <ul className="mt-7 space-y-2.5">
                  {highlights.map((highlight) => (
                    <li
                      key={highlight}
                      className="flex items-center gap-2.5 text-sm font-medium text-cream/85"
                    >
                      <span className="grid size-5 place-items-center rounded-full bg-lime/15 text-lime">
                        <Check className="size-3" aria-hidden="true" />
                      </span>
                      {highlight}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
