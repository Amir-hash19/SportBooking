import { useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import {
  ArrowRight,
  BadgeCheck,
  CalendarCheck,
  CalendarClock,
  Clock,
  MapPin,
  Zap,
} from 'lucide-react'

import {
  formatBookingDate,
  formatBookingStatus,
  formatDuration,
  formatSportType,
  formatTime,
} from '../../lib/format/dashboard'
import type {
  BookingStatus,
  NextUpcomingBooking,
} from '../../lib/api/dashboard'
import { ButtonLink } from '../ui/Button'

const statusStyles: Record<BookingStatus, string> = {
  pending: 'border-gold/30 bg-gold/15 text-forest',
  confirmed: 'border-moss/20 bg-lime/25 text-forest',
  cancelled: 'border-danger/20 bg-danger-soft text-danger',
  expired: 'border-ink/10 bg-ink/5 text-stone',
}

function Detail({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon
  label: string
  value: string
}) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-ink/5 bg-cream/60 p-3">
      <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-white text-moss">
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-stone">
          {label}
        </p>
        <p className="mt-0.5 break-words text-sm font-semibold text-ink">
          {value}
        </p>
      </div>
    </div>
  )
}

function VenueImage({ booking }: { booking: NextUpcomingBooking }) {
  const [failed, setFailed] = useState(false)

  if (!booking.venue_image_url || failed) {
    return (
      <div className="grid h-full min-h-56 place-items-center rounded-2xl border border-ink/10 bg-gradient-to-br from-sand to-cream p-6 text-center">
        <div>
          <BadgeCheck className="mx-auto size-8 text-moss/50" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold text-ink/70">
            No venue image available
          </p>
          <p className="mt-1 text-xs text-stone">Your booking details are ready below.</p>
        </div>
      </div>
    )
  }

  return (
    <img
      src={booking.venue_image_url}
      alt={`${booking.venue_name} venue`}
      loading="lazy"
      onError={() => setFailed(true)}
      className="h-full min-h-56 w-full rounded-2xl border border-ink/10 object-cover"
    />
  )
}

export function NextBookingCard({
  booking,
}: {
  booking: NextUpcomingBooking
}) {
  return (
    <section
      aria-labelledby="next-booking-title"
      className="overflow-hidden rounded-3xl border border-ink/10 bg-white/70 shadow-[0_20px_60px_-45px_rgb(10_31_22/0.55)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/5 px-6 py-5">
        <div>
          <p className="text-[0.7rem] font-semibold uppercase tracking-[0.18em] text-moss">
            Coming up
          </p>
          <h2
            id="next-booking-title"
            className="mt-1 font-display text-xl font-bold tracking-[-0.02em] text-ink sm:text-2xl"
          >
            Next upcoming booking
          </h2>
        </div>
        <span
          className={`rounded-full border px-3 py-1 text-xs font-semibold ${
            statusStyles[booking.status] ?? statusStyles.expired
          }`}
        >
          {formatBookingStatus(booking.status)}
        </span>
      </div>

      <div className="grid gap-6 p-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-8">
        <VenueImage key={booking.id} booking={booking} />

        <div>
          <h3 className="font-display text-2xl font-extrabold tracking-[-0.03em] text-ink">
            {booking.venue_name}
          </h3>
          <p className="mt-1 text-sm font-medium text-stone">
            {booking.pitch_name}
          </p>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <Detail
              icon={MapPin}
              label="Address"
              value={booking.venue_address ?? 'Address not provided'}
            />
            <Detail
              icon={Zap}
              label="Sport"
              value={formatSportType(booking.sport_type)}
            />
            <Detail
              icon={CalendarCheck}
              label="Date"
              value={formatBookingDate(booking.booking_date)}
            />
            <Detail
              icon={Clock}
              label="Time"
              value={`${formatTime(booking.start_time)} – ${formatTime(booking.end_time)}`}
            />
            <Detail
              icon={CalendarClock}
              label="Duration"
              value={formatDuration(booking.duration_minutes)}
            />
            <Detail
              icon={BadgeCheck}
              label="Reference"
              value={booking.tracking_code || '—'}
            />
          </div>

          <ButtonLink href={`/bookings/${booking.id}`} variant="outline" className="mt-6 w-full sm:w-auto">
            View booking details
            <ArrowRight className="size-4" aria-hidden="true" />
          </ButtonLink>
        </div>
      </div>
    </section>
  )
}

export function NextBookingEmptyState() {
  return (
    <section
      aria-labelledby="next-booking-title"
      className="rounded-3xl border border-dashed border-ink/15 bg-white/50 p-8 text-center"
    >
      <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-moss/10 text-moss">
        <CalendarClock className="size-6" aria-hidden="true" />
      </span>
      <h2
        id="next-booking-title"
        className="mt-4 font-display text-xl font-bold tracking-[-0.02em] text-ink"
      >
        No upcoming booking
      </h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-stone">
        You don’t have a pending or confirmed booking coming up. Your booking
        history is still available whenever you need it.
      </p>
      <ButtonLink href="/bookings" variant="outline" className="mt-6">
        View booking history
        <ArrowRight className="size-4" aria-hidden="true" />
      </ButtonLink>
    </section>
  )
}
