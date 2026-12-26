import { AlertTriangle, ArrowRight, Clock, LoaderCircle, MapPin } from 'lucide-react'

import { FormAlert } from '../auth/FormAlert'
import { Button, ButtonLink } from '../ui/Button'
import type { AvailableSlot } from '../../lib/api/availability'
import { BOOKING_TIME_ZONE, formatBookingDate } from '../../lib/date/bookingDate'
import type { BookingDate } from '../../lib/date/bookingDate'

type BookingConfirmationProps = {
  venueName: string
  pitchName: string
  date: BookingDate
  slot: AvailableSlot
  isSubmitting: boolean
  error: string | null
  status: number | null
  fieldErrors: Record<string, string[]>
  onConfirm: () => void
  onChangeSlot: () => void
  onRefreshAvailability: () => void
}

/**
 * Explicit review step before creating a booking. A selected availability
 * slot is not a confirmed reservation until the backend accepts it.
 */
export function BookingConfirmation({
  venueName,
  pitchName,
  date,
  slot,
  isSubmitting,
  error,
  status,
  fieldErrors,
  onConfirm,
  onChangeSlot,
  onRefreshAvailability,
}: BookingConfirmationProps) {
  const extraFieldErrors = Object.entries(fieldErrors)
    .filter(([key]) => key !== 'non_field_errors')
    .flatMap(([key, messages]) => messages.map((message) => `${key}: ${message}`))

  return (
    <section className="rounded-3xl border border-ink/10 bg-white/70 p-5 sm:p-6" aria-label="Booking review">
      <span className="inline-flex items-center gap-3 text-[0.7rem] font-semibold uppercase tracking-[0.22em] text-moss">
        <span className="h-px w-7 bg-moss/50" aria-hidden="true" />
        Review booking
      </span>
      <h2 className="mt-3 font-display text-xl font-extrabold tracking-[-0.02em] text-ink sm:text-2xl">
        Confirm your selection
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-stone">
        Your time slot is not reserved yet. Confirming sends the request to the
        server, which re-checks availability and sets the final price.
      </p>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-ink/5 bg-cream/60 p-4">
          <p className="text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-stone">
            Venue & pitch
          </p>
          <p className="mt-1.5 flex items-start gap-2 text-sm font-semibold text-ink">
            <MapPin className="mt-0.5 size-4 shrink-0 text-moss" aria-hidden="true" />
            <span>{venueName} · {pitchName}</span>
          </p>
        </div>
        <div className="rounded-2xl border border-ink/5 bg-cream/60 p-4">
          <p className="text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-stone">
            Date & time ({BOOKING_TIME_ZONE})
          </p>
          <p className="mt-1.5 flex items-start gap-2 text-sm font-semibold text-ink">
            <Clock className="mt-0.5 size-4 shrink-0 text-moss" aria-hidden="true" />
            <span>
              {formatBookingDate(date, 'short')} · {slot.start} – {slot.end}
            </span>
          </p>
        </div>
      </div>

      {error ? (
        <div className="mt-5 space-y-3">
          <FormAlert>{error}</FormAlert>
          {extraFieldErrors.length > 0 ? (
            <ul className="list-disc space-y-1 pl-8 text-xs text-danger">
              {extraFieldErrors.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          ) : null}
          {status === 401 ? (
            <ButtonLink href="/login" variant="outline" size="sm">
              Log in to continue
            </ButtonLink>
          ) : null}
          {status === 409 || status === 400 || status === 0 || (status !== null && status >= 500) ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSubmitting}
              onClick={onRefreshAvailability}
            >
              Refresh availability
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button
          type="button"
          onClick={onConfirm}
          disabled={isSubmitting}
          aria-busy={isSubmitting}
        >
          {isSubmitting ? (
            <>
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              Creating booking…
            </>
          ) : (
            <>
              Confirm booking
              <ArrowRight className="size-4" aria-hidden="true" />
            </>
          )}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onChangeSlot}
          disabled={isSubmitting}
        >
          Change time slot
        </Button>
      </div>

      <p className="mt-4 inline-flex items-start gap-2 text-xs text-stone">
        <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-moss" aria-hidden="true" />
        Payment is a separate step after your pending booking is created.
      </p>
    </section>
  )
}
