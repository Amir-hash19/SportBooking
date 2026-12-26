import {
  ArrowLeft,
  Clock,
  Lightbulb,
  MapPin,
  ParkingCircle,
  Shirt,
  Users,
  UtensilsCrossed,
} from 'lucide-react'
import { useParams, useSearchParams } from 'react-router-dom'

import { AvailabilitySection } from '../components/availability/AvailabilitySection'
import { DiscoveryImage } from '../components/discovery/DiscoveryImage'
import { DiscoveryPageLayout } from '../components/discovery/DiscoveryPageLayout'
import { DiscoveryErrorState } from '../components/discovery/DiscoveryStates'
import { ButtonLink } from '../components/ui/Button'
import { useDiscoveryDetail } from '../hooks/useDiscoveryDetail'
import { usePageTitle } from '../hooks/usePageTitle'
import { getPitch } from '../lib/api/discovery'
import type { CustomerPitchDetail } from '../lib/api/discovery'
import { formatAmount, formatSportType, formatTime } from '../lib/format/dashboard'

const amenityLabels = [
  { key: 'has_lighting', label: 'Lighting', icon: Lightbulb },
  { key: 'has_changing_room', label: 'Changing room', icon: Shirt },
  { key: 'has_parking', label: 'Parking', icon: ParkingCircle },
  { key: 'has_cafeteria', label: 'Cafeteria', icon: UtensilsCrossed },
] as const

const dayOrder = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
]

function DetailField({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-ink/5 bg-cream/60 p-4">
      <p className="text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-stone">
        {label}
      </p>
      <p className="mt-1.5 text-sm font-semibold text-ink">{value}</p>
    </div>
  )
}

type PitchContentProps = {
  pitch: CustomerPitchDetail
  activeBookingId: number | null
  onBookingCreated: (bookingId: number) => void
  onClearBooking: () => void
}

function PitchContent({
  pitch,
  activeBookingId,
  onBookingCreated,
  onClearBooking,
}: PitchContentProps) {
  const amenities = amenityLabels.filter(({ key }) => pitch[key])
  const schedules = [...pitch.schedules].sort(
    (a, b) => dayOrder.indexOf(a.day_of_week) - dayOrder.indexOf(b.day_of_week),
  )

  return (
    <div className="space-y-8">
      <section className="overflow-hidden rounded-3xl border border-ink/10 bg-white/70 p-5 shadow-[0_20px_60px_-45px_rgb(10_31_22/0.55)] sm:p-6">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start">
          <DiscoveryImage
            src={pitch.image_url}
            alt={`${pitch.pitch_name} photo`}
            fallbackLabel="No pitch photo yet"
            className="aspect-[16/10] w-full rounded-2xl border border-ink/10 object-cover"
          />
          <div>
            <p className="text-[0.7rem] font-semibold uppercase tracking-[0.18em] text-moss">
              {formatSportType(pitch.sport_type)}
            </p>
            <h1 className="mt-2 font-display text-3xl font-extrabold leading-[1.08] tracking-[-0.03em] text-ink sm:text-4xl">
              {pitch.pitch_name}
            </h1>

            {pitch.venue_address ? (
              <p className="mt-4 inline-flex items-start gap-2 text-sm text-stone">
                <MapPin
                  className="mt-0.5 size-4 shrink-0 text-moss"
                  aria-hidden="true"
                />
                <span>{pitch.venue_address}</span>
              </p>
            ) : null}

            {pitch.price_per_hour ? (
              <div className="mt-5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="font-display text-2xl font-extrabold text-ink">
                  {formatAmount(pitch.price_per_hour)}
                </span>
                <span className="text-sm font-medium text-stone">per hour</span>
                {pitch.weekend_price ? (
                  <span className="text-sm text-stone">
                    · Weekend {formatAmount(pitch.weekend_price)}
                  </span>
                ) : null}
              </div>
            ) : null}

            {pitch.venue_id ? (
              <ButtonLink
                href={`/venues/${pitch.venue_id}`}
                variant="outline"
                size="sm"
                className="mt-6"
              >
                View {pitch.venue_name || 'venue'} details
              </ButtonLink>
            ) : null}
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <DetailField label="Sport" value={formatSportType(pitch.sport_type)} />
        <DetailField
          label="Surface"
          value={pitch.surface_type || '—'}
        />
        <DetailField
          label="Capacity"
          value={pitch.capacity > 0 ? String(pitch.capacity) : '—'}
        />
        <DetailField
          label="Weekend rate"
          value={pitch.weekend_price ? formatAmount(pitch.weekend_price) : 'Same as weekday'}
        />
      </section>

      <AvailabilitySection
        pitchId={pitch.id}
        pitchName={pitch.pitch_name}
        venueName={pitch.venue_name}
        activeBookingId={activeBookingId}
        onBookingCreated={onBookingCreated}
        onClearBooking={onClearBooking}
      />

      {amenities.length > 0 ? (
        <section className="rounded-3xl border border-ink/10 bg-white/70 p-5 sm:p-6">
          <h2 className="font-display text-lg font-extrabold tracking-[-0.02em] text-ink">
            Amenities
          </h2>
          <ul className="mt-4 flex flex-wrap gap-3">
            {amenities.map(({ key, label, icon: Icon }) => (
              <li
                key={key}
                className="inline-flex items-center gap-2 rounded-full border border-moss/15 bg-lime/20 px-3.5 py-2 text-sm font-medium text-forest"
              >
                <Icon className="size-4 text-moss" aria-hidden="true" />
                {label}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="rounded-3xl border border-ink/10 bg-white/70 p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <Clock className="size-5 text-moss" aria-hidden="true" />
          <h2 className="font-display text-lg font-extrabold tracking-[-0.02em] text-ink">
            Weekly schedule
          </h2>
        </div>
        {schedules.length === 0 ? (
          <p className="mt-4 text-sm text-stone">
            No operating hours are listed for this pitch.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-ink/8">
            {schedules.map((slot) => (
              <li
                key={`${slot.day_of_week}-${slot.start_time}-${slot.end_time}`}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
              >
                <span className="font-semibold capitalize text-ink">
                  {slot.day_of_week}
                </span>
                <span className="text-stone">
                  {formatTime(slot.start_time)} – {formatTime(slot.end_time)}
                </span>
              </li>
            ))}
          </ul>
        )}
        {pitch.capacity > 0 ? (
          <p className="mt-4 inline-flex items-center gap-1.5 text-xs text-stone">
            <Users className="size-3.5 text-moss" aria-hidden="true" />
            Capacity: {pitch.capacity} players
          </p>
        ) : null}
      </section>
    </div>
  )
}

export function PitchDetailPage() {
  const params = useParams<{ id: string }>()
  const id = params.id && /^\d+$/.test(params.id) ? Number(params.id) : null
  const [searchParams, setSearchParams] = useSearchParams()
  const rawBookingId = searchParams.get('booking')
  const activeBookingId =
    rawBookingId && /^[1-9]\d*$/.test(rawBookingId)
      ? Number(rawBookingId)
      : null
  const { data, error, notFound, isLoading, reload } = useDiscoveryDetail(
    id,
    getPitch,
    'We couldn’t load this pitch. Please try again.',
  )
  usePageTitle(data ? `${data.pitch_name} — SportBooking` : 'Pitch details — SportBooking')

  function setBookingParam(bookingId: number | null) {
    const next = new URLSearchParams(searchParams)
    if (bookingId === null) next.delete('booking')
    else next.set('booking', String(bookingId))
    setSearchParams(next, { replace: true })
  }

  return (
    <DiscoveryPageLayout>
      <div className="mb-8 flex flex-wrap items-center gap-3">
        <ButtonLink
          href={data?.venue_id ? `/venues/${data.venue_id}` : '/venues'}
          variant="ghost"
          size="sm"
          className="px-0 text-stone hover:bg-transparent hover:text-ink"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {data?.venue_name ? `Back to ${data.venue_name}` : 'Back to venues'}
        </ButtonLink>
      </div>

      {notFound ? (
        <DiscoveryErrorState
          message="This pitch was not found or is not available for discovery."
          onRetry={reload}
          notFound
          backHref="/venues"
        />
      ) : error ? (
        <DiscoveryErrorState
          message={error}
          onRetry={reload}
          isLoading={isLoading}
        />
      ) : isLoading || !data ? (
        <div className="space-y-6" role="status" aria-label="Loading pitch">
          <div className="h-80 animate-pulse rounded-3xl bg-ink/5" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="h-20 animate-pulse rounded-2xl bg-ink/5" />
            ))}
          </div>
          <span className="sr-only">Loading pitch…</span>
        </div>
      ) : (
        <PitchContent
          pitch={data}
          activeBookingId={activeBookingId}
          onBookingCreated={setBookingParam}
          onClearBooking={() => setBookingParam(null)}
        />
      )}
    </DiscoveryPageLayout>
  )
}
