import { Check, Star } from 'lucide-react'

import { features } from '../../data/landing'
import { Container } from '../ui/Container'
import { SectionHeading } from '../ui/SectionHeading'

const assurances = [
  'No booking fees or hidden charges',
  'Every venue independently verified',
  'Real-time slots, confirmed instantly',
]

export function FeaturesSection() {
  return (
    <section id="features" className="scroll-mt-24 bg-cream py-20 lg:py-28">
      <Container>
        <div className="grid gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
          <div>
            <SectionHeading
              eyebrow="Why SportBooking"
              title={
                <>
                  Built for players who&rsquo;d rather be{' '}
                  <span className="relative inline-block">
                    playing.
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
                </>
              }
              description="From “anyone up for a game?” to kick-off — without the group-chat chaos."
            />

            <ul className="mt-8 space-y-3.5">
              {assurances.map((item) => (
                <li key={item} className="flex items-start gap-3 text-sm font-medium text-ink/75">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-moss text-cream">
                    <Check className="size-3" strokeWidth={3} />
                  </span>
                  {item}
                </li>
              ))}
            </ul>

            <figure className="mt-10 rounded-[1.5rem] border border-ink/10 bg-white p-6">
              <div className="flex items-center gap-0.5 text-gold" role="img" aria-label="5 out of 5 stars">
                {Array.from({ length: 5 }).map((_, index) => (
                  <Star key={index} className="size-3.5 fill-current" />
                ))}
              </div>
              <blockquote className="mt-4 text-base leading-relaxed text-ink">
                “Booked a tennis court on my commute. Forty seconds, start to
                finish.”
              </blockquote>
              <figcaption className="mt-4 flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-full bg-sand text-xs font-bold text-ink">
                  SM
                </span>
                <div>
                  <p className="text-sm font-semibold text-ink">Sara M.</p>
                  <p className="text-xs text-stone">Plays twice a week</p>
                </div>
              </figcaption>
            </figure>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {features.map((feature) => {
              const Icon = feature.icon
              return (
                <article
                  key={feature.title}
                  className={`rounded-[1.5rem] border p-6 transition duration-300 hover:-translate-y-1 ${
                    feature.accent
                      ? 'border-forest bg-forest text-cream shadow-[0_24px_50px_-24px_rgba(13,53,39,0.55)]'
                      : 'border-ink/10 bg-white text-ink hover:shadow-[0_24px_50px_-30px_rgba(10,31,22,0.35)]'
                  }`}
                >
                  <div
                    className={`grid size-11 place-items-center rounded-2xl ${
                      feature.accent
                        ? 'bg-lime text-ink'
                        : 'bg-cream text-moss'
                    }`}
                  >
                    <Icon className="size-5" strokeWidth={2.1} />
                  </div>
                  <h3
                    className={`mt-6 font-display text-lg font-bold tracking-tight ${
                      feature.accent ? 'text-cream' : 'text-ink'
                    }`}
                  >
                    {feature.title}
                  </h3>
                  <p
                    className={`mt-2 text-sm leading-relaxed ${
                      feature.accent ? 'text-cream/65' : 'text-stone'
                    }`}
                  >
                    {feature.description}
                  </p>
                  {feature.accent ? (
                    <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-cream/10 px-3 py-1.5 text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-lime">
                      <span className="relative flex size-1.5">
                        <span className="absolute inline-flex size-full rounded-full bg-lime opacity-60 motion-safe:animate-ping" />
                        <span className="relative inline-flex size-1.5 rounded-full bg-lime" />
                      </span>
                      Live right now
                    </p>
                  ) : null}
                </article>
              )
            })}
          </div>
        </div>
      </Container>
    </section>
  )
}
