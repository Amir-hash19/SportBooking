import { CalendarCheck, CheckCircle2, Hash, ReceiptText, XCircle } from 'lucide-react'

import { FormAlert } from '../auth/FormAlert'
import { Button, ButtonLink } from '../ui/Button'
import type { BookingDetail } from '../../lib/api/bookings'
import type { Payment } from '../../lib/api/payments'
import { BOOKING_TIME_ZONE, formatBookingDate } from '../../lib/date/bookingDate'
import {
  formatBackendTime,
  formatBookingAmount,
} from '../../lib/format/booking'
import { BookingStatusBadge, PaymentStatusBadge } from './BookingStatusBadge'
import { BookingSummary } from './BookingSummary'

type PaymentResultProps = {
  booking: BookingDetail
  payment: Payment | null
  error?: string | null
  onChooseAnotherSlot: () => void
}

/** Final outcome derived from the authoritative booking status and payment. */
export function PaymentResult({
  booking,
  payment,
  error = null,
  onChooseAnotherSlot,
}: PaymentResultProps) {
  const isSuccess = booking.status === 'confirmed'
  const paidAmount = payment?.amount ?? booking.payment_amount
  const paymentReference = payment?.transaction_id ?? null

  return (
    <section
      className="space-y-4"
      aria-label={isSuccess ? 'Booking confirmed' : 'Booking not completed'}
    >
      <div className="rounded-3xl border border-ink/10 bg-white/70 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            {isSuccess ? (
              <CheckCircle2 className="mt-0.5 size-7 shrink-0 text-moss" aria-hidden="true" />
            ) : (
              <XCircle className="mt-0.5 size-7 shrink-0 text-danger" aria-hidden="true" />
            )}
            <div>
              <h2 className="font-display text-xl font-extrabold tracking-[-0.02em] text-ink sm:text-2xl">
                {isSuccess
                  ? 'Booking confirmed'
                  : booking.status === 'expired'
                    ? 'Booking expired'
                    : 'Booking not completed'}
              </h2>
              <p className="mt-1.5 text-sm text-stone">
                {isSuccess
                  ? 'Your payment was accepted and your reservation is confirmed.'
                  : 'This reservation was not paid and cannot be paid any further.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <BookingStatusBadge status={booking.status} />
            <PaymentStatusBadge status={booking.payment_status ?? payment?.status ?? null} />
          </div>
        </div>

        {!isSuccess && error ? (
          <div className="mt-5">
            <FormAlert>{error}</FormAlert>
          </div>
        ) : null}

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-ink/5 bg-cream/60 p-4">
            <p className="inline-flex items-center gap-1.5 text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-stone">
              <Hash className="size-3.5 text-moss" aria-hidden="true" />
              Booking reference
            </p>
            <p className="mt-1.5 break-words text-sm font-semibold text-ink">
              {booking.tracking_code || `#${booking.id}`}
            </p>
          </div>
          <div className="rounded-2xl border border-ink/5 bg-cream/60 p-4">
            <p className="text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-stone">
              Payment reference
            </p>
            <p className="mt-1.5 break-words text-sm font-semibold text-ink">
              {paymentReference ?? 'Not available'}
            </p>
          </div>
          <div className="rounded-2xl border border-ink/5 bg-cream/60 p-4">
            <p className="inline-flex items-center gap-1.5 text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-stone">
              <ReceiptText className="size-3.5 text-moss" aria-hidden="true" />
              {isSuccess ? 'Paid amount' : 'Booking amount'}
            </p>
            <p className="mt-1.5 text-sm font-semibold text-ink">
              {paidAmount !== null ? formatBookingAmount(paidAmount) : '—'}
            </p>
          </div>
          <div className="rounded-2xl border border-ink/5 bg-cream/60 p-4">
            <p className="inline-flex items-center gap-1.5 text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-stone">
              <CalendarCheck className="size-3.5 text-moss" aria-hidden="true" />
              Date & time ({BOOKING_TIME_ZONE})
            </p>
            <p className="mt-1.5 text-sm font-semibold text-ink">
              {formatBookingDate(booking.booking_date, 'short')} ·{' '}
              {formatBackendTime(booking.start_time)} –{' '}
              {formatBackendTime(booking.end_time)}
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <ButtonLink href={`/bookings/${booking.id}`} variant="outline">
            View booking details
          </ButtonLink>
          <Button type="button" variant="accent" onClick={onChooseAnotherSlot}>
            Choose another slot
          </Button>
        </div>
      </div>

      <BookingSummary booking={booking} />
    </section>
  )
}
