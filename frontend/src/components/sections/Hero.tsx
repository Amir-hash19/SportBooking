import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Check,
  MapPin,
  Play,
  ShieldCheck,
  Star,
} from 'lucide-react'

import { heroStats, images } from '../../data/landing'
import { ButtonLink } from '../ui/Button'
import { Container } from '../ui/Container'

const avatarStyles = [
  'bg-lime text-ink',
  'bg-moss text-cream',
  'bg-[#f0cfae] text-ink',
  'bg-forest text-lime',
]

export function Hero() {
  return (
    <section
      id="top"
      className="relative overflow-hidden pb-16 pt-28 sm:pt-32 lg:pb-24 lg:pt-36"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 grid-lines opacity-60 [mask-image:linear-gradient(to_bottom,black_15%,transparent_85%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[44rem] hero-glow"
      />

      <Container className="relative">
        <div className="grid items-center gap-14 lg:grid-cols-[1.02fr_0.98fr] lg:gap-8 xl:gap-16">
          <div className="motion-safe:animate-fade-up">
            <div className="inline-flex items-center gap-2.5 rounded-full border border-ink/10 bg-white/60 px-3.5 py-2 text-xs font-semibold text-ink/70 backdrop-blur">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full rounded-full bg-leaf opacity-60 motion-safe:animate-ping" />
                <span className="relative inline-flex size-2 rounded-full bg-leaf" />
              </span>
              Now booking in 24 cities
            </div>

            <h1 className="mt-6 font-display text-[2.9rem] font-extrabold leading-[0.98] tracking-[-0.045em] sm:text-6xl xl:text-[4.65rem]">
              Find your pitch.
              <span className="mt-2 block">
                Bring your{' '}
                <span className="relative inline-block">
                  game.
                  <svg
                    viewBox="0 0 200 10"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                    className="absolute -bottom-1 left-0 h-2 w-full text-lime"
                  >
                    <path
                      d="M2 7C45 2 110 1 198 5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="6"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </span>
            </h1>

            <p className="mt-7 max-w-xl text-base leading-relaxed text-stone sm:text-lg">
              Book verified football, basketball, tennis, and more — with live
              availability, transparent prices, and instant confirmation. Your
              next game is closer than you think.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <ButtonLink href="#sports" size="lg" variant="accent" className="group">
                Find a pitch
                <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </ButtonLink>
              <ButtonLink href="#how-it-works" size="lg" variant="outline">
                <Play className="size-4" />
                See how it works
              </ButtonLink>
            </div>

            <div className="mt-9 flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-6">
              <div className="flex items-center gap-3">
                <div className="flex -space-x-3" aria-hidden="true">
                  {['AM', 'JK', 'SR', 'LT'].map((initials, index) => (
                    <span
                      key={initials}
                      className={`grid size-10 place-items-center rounded-full border-2 border-cream text-[0.65rem] font-bold ${avatarStyles[index]}`}
                    >
                      {initials}
                    </span>
                  ))}
                </div>
                <div>
                  <div className="flex items-center gap-0.5 text-gold" aria-hidden="true">
                    {Array.from({ length: 5 }).map((_, index) => (
                      <Star key={index} className="size-3.5 fill-current" />
                    ))}
                  </div>
                  <p className="mt-1 text-sm font-semibold text-ink">
                    4.9 <span className="font-normal text-stone">from 2,400+ players</span>
                  </p>
                </div>
              </div>
              <span className="hidden h-8 w-px bg-ink/10 sm:block" aria-hidden="true" />
              <p className="inline-flex items-center gap-2 text-sm font-medium text-stone">
                <ShieldCheck className="size-4 text-moss" />
                No booking fees. Ever.
              </p>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-lg motion-safe:animate-fade-up motion-safe:[animation-delay:150ms] lg:max-w-none">
            <div
              aria-hidden="true"
              className="absolute -right-10 -top-10 size-44 rounded-full bg-lime/60 blur-3xl"
            />

            <div className="relative rounded-[2.25rem] border border-ink/10 bg-white/50 p-2.5 shadow-[0_30px_80px_-30px_rgba(10,31,22,0.4)] backdrop-blur">
              <div className="relative aspect-[4/5] overflow-hidden rounded-[1.8rem] bg-sand">
                <img
                  src={images.hero}
                  alt={images.heroAlt}
                  className="absolute inset-0 size-full object-cover"
                  fetchPriority="high"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-ink/90 via-ink/15 to-ink/5" />

                <div className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-ink/40 px-3 py-1.5 text-xs font-medium text-cream backdrop-blur-md">
                  <BadgeCheck className="size-3.5 text-lime" />
                  Verified venue
                </div>

                <div className="absolute inset-x-5 bottom-5 hidden items-end justify-between gap-3 sm:flex">
                  <div>
                    <p className="text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-cream/55">
                      Featured venue
                    </p>
                    <p className="mt-1 font-display text-lg font-bold text-cream">
                      Riverside Arena
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1 text-xs text-cream/60">
                      <MapPin className="size-3" />
                      Austin, TX · 4.9
                    </p>
                  </div>
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-cream/15 text-cream backdrop-blur">
                    <ArrowUpRight className="size-4" />
                  </span>
                </div>
              </div>
            </div>

            <div className="absolute left-2 top-16 w-48 rounded-2xl border border-ink/5 bg-white/95 p-4 shadow-[0_18px_50px_-18px_rgba(10,31,22,0.45)] backdrop-blur motion-safe:animate-fade-up motion-safe:[animation-delay:350ms] sm:-left-6 sm:top-20 sm:w-52">
              <div className="flex items-center justify-between text-[0.7rem] font-medium text-stone">
                <span>Tonight</span>
                <span className="inline-flex items-center gap-1 text-moss">
                  <span className="relative flex size-1.5">
                    <span className="absolute inline-flex size-full rounded-full bg-leaf opacity-60 motion-safe:animate-ping" />
                    <span className="relative inline-flex size-1.5 rounded-full bg-leaf" />
                  </span>
                  Live
                </span>
              </div>
              <p className="mt-2 font-display text-xl font-extrabold tracking-tight text-ink">
                19:00 – 20:00
              </p>
              <p className="mt-1 text-xs text-stone">3 slots left · Football</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <span className="rounded-full bg-ink/5 px-2 py-1 text-[0.65rem] font-semibold text-ink/60">
                  7-a-side
                </span>
                <span className="rounded-full bg-ink/5 px-2 py-1 text-[0.65rem] font-semibold text-ink/60">
                  Floodlit
                </span>
              </div>
            </div>

            <div className="absolute bottom-8 right-2 w-56 rounded-2xl border border-ink/5 bg-white/95 p-4 shadow-[0_18px_50px_-18px_rgba(10,31,22,0.45)] backdrop-blur motion-safe:animate-fade-up motion-safe:[animation-delay:500ms] sm:-right-5 sm:bottom-12">
              <div className="flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-lime text-ink">
                  <Check className="size-4" strokeWidth={2.5} />
                </span>
                <div>
                  <p className="text-sm font-semibold text-ink">Booking confirmed</p>
                  <p className="mt-0.5 text-xs text-stone">Thu · 19:00 – 20:00</p>
                  <p className="mt-2 text-[0.7rem] font-medium text-moss">
                    Riverside Arena
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-16 grid grid-cols-2 gap-x-6 gap-y-8 border-t border-ink/10 pt-8 sm:mt-20 md:grid-cols-4 md:gap-0">
          {heroStats.map((stat, index) => (
            <div
              key={stat.label}
              className={`md:px-8 ${
                index === 0
                  ? 'md:pl-0'
                  : 'md:border-l md:border-ink/10'
              } ${index === heroStats.length - 1 ? 'md:pr-0' : ''}`}
            >
              <p className="font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
                {stat.value}
              </p>
              <p className="mt-1.5 text-sm text-stone">{stat.label}</p>
            </div>
          ))}
        </div>
      </Container>
    </section>
  )
}
