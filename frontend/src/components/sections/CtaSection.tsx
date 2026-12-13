import { ArrowRight, ArrowUpRight } from 'lucide-react'

import { ButtonLink } from '../ui/Button'
import { Container } from '../ui/Container'

export function CtaSection() {
  return (
    <section className="bg-cream pb-20 lg:pb-28">
      <Container>
        <div className="relative overflow-hidden rounded-[2rem] bg-ink px-6 py-14 text-cream sm:rounded-[2.5rem] sm:px-10 lg:px-16 lg:py-20">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 grid-lines-light opacity-35 [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-20 -top-24 size-80 rounded-full bg-lime/15 blur-3xl"
          />

          <div className="relative grid items-center gap-9 lg:grid-cols-[1fr_auto] lg:gap-12">
            <div>
              <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-lime">
                <span className="size-1.5 rounded-full bg-lime" aria-hidden="true" />
                Game on
              </p>
              <h2 className="mt-4 max-w-2xl font-display text-3xl font-extrabold leading-[1.06] tracking-[-0.03em] text-balance text-cream sm:text-4xl lg:text-5xl">
                Your next game is one tap away.
              </h2>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-cream/60">
                Find a verified pitch near you, grab a slot, and get back to the
                good part — playing.
              </p>
              <p className="mt-5 text-xs font-medium text-cream/55">
                Free to browse · No booking fees · Instant confirmation
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row lg:flex-col lg:items-stretch">
              <ButtonLink href="#sports" variant="accent" size="lg" className="group">
                Find a pitch
                <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </ButtonLink>
              <ButtonLink href="/partners" variant="outline-light" size="lg" className="group">
                List your venue
                <ArrowUpRight className="size-4 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </ButtonLink>
            </div>
          </div>
        </div>
      </Container>
    </section>
  )
}
