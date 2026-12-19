import { ArrowUpRight } from 'lucide-react'

import { sports } from '../../data/landing'
import { Container } from '../ui/Container'
import { SectionHeading } from '../ui/SectionHeading'

export function SportsSection() {
  return (
    <section id="sports" className="scroll-mt-24 border-t border-ink/5 bg-white py-20 lg:py-28">
      <Container>
        <div className="mb-10 flex flex-col gap-6 md:mb-14 md:flex-row md:items-end md:justify-between">
          <SectionHeading
            eyebrow="Pick your sport"
            title="Every game has a home."
            description="Five sports, one place to play. Find the right surface, the right size, and the right slot for your crew."
            className="max-w-2xl"
          />
          <div className="inline-flex items-center gap-2 self-start rounded-full border border-ink/10 bg-cream px-4 py-2 text-xs font-medium text-stone md:self-auto">
            <span className="size-1.5 rounded-full bg-leaf" aria-hidden="true" />
            150+ pitches across 24 cities
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:auto-rows-[14.5rem] lg:grid-cols-4 lg:grid-rows-2 lg:gap-5">
          {sports.map((sport) => (
            <a
              key={sport.slug}
              href={`/venues?sport=${sport.slug}`}
              className={`group relative isolate flex min-h-[14.5rem] overflow-hidden rounded-[1.75rem] bg-forest ring-1 ring-ink/5 ${
                sport.featured
                  ? 'min-h-[20rem] sm:col-span-2 lg:col-span-2 lg:row-span-2 lg:min-h-0'
                  : ''
              }`}
            >
              <img
                src={sport.image}
                alt={sport.alt}
                loading="lazy"
                decoding="async"
                className="absolute inset-0 -z-10 size-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 -z-10 bg-gradient-to-t from-ink via-ink/35 to-ink/5"
              />

              <div className="flex size-full flex-col justify-between p-5 sm:p-6">
                <div className="flex items-start justify-between gap-3">
                  {sport.featured ? (
                    <span className="rounded-full border border-cream/20 bg-ink/30 px-3 py-1 text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-cream backdrop-blur">
                      Most booked
                    </span>
                  ) : (
                    <span />
                  )}
                  <span className="grid size-9 shrink-0 place-items-center rounded-full border border-cream/15 bg-ink/25 text-cream backdrop-blur transition-colors duration-300 group-hover:bg-lime group-hover:text-ink">
                    <ArrowUpRight className="size-4" />
                  </span>
                </div>

                <div>
                  <p className="text-xs font-medium text-cream/65">{sport.count}</p>
                  <h3
                    className={`mt-1 font-display font-extrabold tracking-[-0.03em] text-cream ${
                      sport.featured ? 'text-4xl sm:text-5xl' : 'text-2xl'
                    }`}
                  >
                    {sport.name}
                  </h3>
                  {sport.featured ? (
                    <p className="mt-3 max-w-sm text-sm leading-relaxed text-cream/65">
                      {sport.description}
                    </p>
                  ) : null}
                </div>
              </div>
            </a>
          ))}
        </div>
      </Container>
    </section>
  )
}
