import { ArrowUpRight, Lightbulb, ParkingCircle, Shirt, UtensilsCrossed } from 'lucide-react'
import { Link } from 'react-router-dom'

import type { CustomerPitch } from '../../lib/api/discovery'
import { formatAmount, formatSportType } from '../../lib/format/dashboard'
import { DiscoveryImage } from './DiscoveryImage'

const amenityLabels = [
  { key: 'has_lighting', label: 'Lighting', icon: Lightbulb },
  { key: 'has_changing_room', label: 'Changing room', icon: Shirt },
  { key: 'has_parking', label: 'Parking', icon: ParkingCircle },
  { key: 'has_cafeteria', label: 'Cafeteria', icon: UtensilsCrossed },
] as const

export function PitchCard({ pitch }: { pitch: CustomerPitch }) {
  const hasAmenities = amenityLabels.some(({ key }) => pitch[key])

  return (
    <Link
      to={`/pitches/${pitch.id}`}
      className="group flex flex-col overflow-hidden rounded-3xl border border-ink/10 bg-white/75 shadow-[0_20px_60px_-45px_rgb(10_31_22/0.55)] transition-colors hover:border-moss/40 focus-visible:border-moss"
    >
      <DiscoveryImage
        src={pitch.image_url}
        alt={`${pitch.pitch_name} photo`}
        fallbackLabel="No pitch photo yet"
        className="aspect-[16/10] w-full object-cover"
      />
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-display text-lg font-extrabold tracking-[-0.02em] text-ink group-hover:text-moss">
            {pitch.pitch_name}
          </h3>
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-cream text-moss transition-colors group-hover:bg-lime group-hover:text-ink">
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </span>
        </div>

        <div className="mt-2 flex flex-wrap gap-2 text-xs font-medium text-stone">
          <span className="rounded-full bg-sand/70 px-2.5 py-1 capitalize text-forest">
            {formatSportType(pitch.sport_type)}
          </span>
          {pitch.surface_type ? (
            <span className="rounded-full bg-ink/5 px-2.5 py-1 capitalize">
              {pitch.surface_type}
            </span>
          ) : null}
          {pitch.capacity > 0 ? (
            <span className="rounded-full bg-ink/5 px-2.5 py-1">
              Capacity {pitch.capacity}
            </span>
          ) : null}
        </div>

        {pitch.price_per_hour ? (
          <div className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="font-display text-xl font-extrabold text-ink">
              {formatAmount(pitch.price_per_hour)}
            </span>
            <span className="text-xs font-medium text-stone">per hour</span>
            {pitch.weekend_price ? (
              <span className="text-xs text-stone">
                · Weekend {formatAmount(pitch.weekend_price)}
              </span>
            ) : null}
          </div>
        ) : null}

        {hasAmenities ? (
          <ul className="mt-4 flex flex-wrap gap-x-3 gap-y-1.5 text-xs text-stone">
            {amenityLabels.map(({ key, label, icon: Icon }) =>
              pitch[key] ? (
                <li key={key} className="inline-flex items-center gap-1">
                  <Icon className="size-3.5 text-moss" aria-hidden="true" />
                  {label}
                </li>
              ) : null,
            )}
          </ul>
        ) : null}

        <p className="mt-auto pt-4 text-xs font-semibold uppercase tracking-[0.14em] text-moss">
          View pitch
        </p>
      </div>
    </Link>
  )
}
