import { ArrowUpRight, MapPin } from 'lucide-react'
import { Link } from 'react-router-dom'

import type { CustomerVenue } from '../../lib/api/discovery'
import { DiscoveryImage } from './DiscoveryImage'

export function VenueCard({ venue }: { venue: CustomerVenue }) {
  return (
    <Link
      to={`/venues/${venue.id}`}
      className="group flex flex-col overflow-hidden rounded-3xl border border-ink/10 bg-white/75 shadow-[0_20px_60px_-45px_rgb(10_31_22/0.55)] transition-colors hover:border-moss/40 focus-visible:border-moss"
    >
      <DiscoveryImage
        src={venue.cover_image_url}
        alt={`${venue.venue_name} cover`}
        fallbackLabel="No venue photo yet"
        className="aspect-[16/10] w-full object-cover"
      />
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-display text-lg font-extrabold tracking-[-0.02em] text-ink group-hover:text-moss">
            {venue.venue_name}
          </h3>
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-cream text-moss transition-colors group-hover:bg-lime group-hover:text-ink">
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </span>
        </div>

        {venue.address ? (
          <p className="mt-2 inline-flex items-start gap-1.5 text-sm text-stone">
            <MapPin className="mt-0.5 size-4 shrink-0 text-moss" aria-hidden="true" />
            <span>{venue.address}</span>
          </p>
        ) : null}

        {venue.description ? (
          <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-stone/90">
            {venue.description}
          </p>
        ) : null}

        <p className="mt-auto pt-4 text-xs font-semibold uppercase tracking-[0.14em] text-moss">
          View venue
        </p>
      </div>
    </Link>
  )
}
