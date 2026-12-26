import { ArrowRight } from 'lucide-react'

import { steps } from '../../data/landing'
import { ButtonLink } from '../ui/Button'
import { Container } from '../ui/Container'
import { SectionHeading } from '../ui/SectionHeading'

export function HowItWorks() {
  return (
    <section
      id="how-it-works"
      className="relative scroll-mt-20 overflow-hidden bg-forest py-20 text-cream lg:py-28"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 grid-lines-light opacity-40 [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 top-0 size-96 rounded-full bg-lime/10 blur-3xl"
      />

      <Container className="relative">
        <SectionHeading
          eyebrow="How it works"
          title="Three steps to game time."
          description="No phone tag, no last-minute surprises. Find a venue, claim your slot, and get on with the game."
          align="center"
          tone="light"
        />

        <div className="mt-14 grid gap-4 md:grid-cols-3 lg:mt-16 lg:gap-5">
          {steps.map((step) => {
            const Icon = step.icon
            return (
              <article
                key={step.number}
                className="group relative rounded-[1.75rem] border border-cream/10 bg-white/[0.04] p-7 backdrop-blur-sm transition duration-300 hover:border-lime/30 hover:bg-white/[0.06] sm:p-8"
              >
                <div className="flex items-center justify-between gap-4">
                  <span className="grid size-12 place-items-center rounded-2xl bg-lime text-ink">
                    <Icon className="size-5" strokeWidth={2.2} />
                  </span>
                  <span className="font-display text-xs font-bold tracking-[0.2em] text-cream/50">
                    STEP {step.number}
                  </span>
                </div>
                <h3 className="mt-7 font-display text-xl font-bold tracking-tight text-cream">
                  {step.title}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-cream/60">
                  {step.description}
                </p>
              </article>
            )
          })}
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-5 rounded-[1.5rem] border border-cream/10 bg-ink/25 px-6 py-5 backdrop-blur sm:flex-row sm:items-center lg:mt-12">
          <div className="flex items-center gap-3">
            <span className="relative flex size-2.5" aria-hidden="true">
              <span className="absolute inline-flex size-full rounded-full bg-lime opacity-60 motion-safe:animate-ping" />
              <span className="relative inline-flex size-2.5 rounded-full bg-lime" />
            </span>
            <p className="text-sm text-cream/70">
              <span className="font-semibold text-cream">1,200+ open slots</span>{' '}
              across the platform this week
            </p>
          </div>
          <ButtonLink href="#sports" variant="accent" size="sm" className="group">
            Find your pitch
            <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </ButtonLink>
        </div>
      </Container>
    </section>
  )
}
