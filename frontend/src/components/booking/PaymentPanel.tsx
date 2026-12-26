import { CreditCard, LoaderCircle, RefreshCw, ShieldCheck } from 'lucide-react'

import { FormAlert } from '../auth/FormAlert'
import { Button, ButtonLink } from '../ui/Button'
import type { BookingDetail } from '../../lib/api/bookings'
import { formatBookingAmount } from '../../lib/format/booking'
import { BookingSummary } from './BookingSummary'
import { PaymentStatusBadge } from './BookingStatusBadge'

type PaymentPanelProps = {
  booking: BookingDetail
  isSubmitting: boolean
  isRefreshing: boolean
  error: string | null
  status: number | null
  onPay: () => void
  onRefreshBooking: () => void
  refreshError: string | null
}

/**
 * Terminal backend errors must not offer a payment retry: an expired or
 * cancelled booking can never be paid. Network or server errors may be retried
 * because the booking is still pending and payment is idempotent.
 */
function canRetryPayment(
  bookingStatus: BookingDetail['status'],
  errorStatus: number | null,
): boolean {
  if (bookingStatus !== 'pending') return false
  if (errorStatus === null) return true
  if (
    errorStatus === 400 ||
    errorStatus === 401 ||
    errorStatus === 403 ||
    errorStatus === 404
  ) {
    return false
  }
  return errorStatus === 0 || errorStatus >= 500
}

export function PaymentPanel({
  booking,
  isSubmitting,
  isRefreshing,
  error,
  status,
  onPay,
  onRefreshBooking,
  refreshError,
}: PaymentPanelProps) {
  const busy = isSubmitting || isRefreshing
  const retryAllowed = canRetryPayment(booking.status, status)

  return (
    <section className="space-y-4" aria-label="Mock payment">
      <div className="rounded-3xl border border-ink/10 bg-white/70 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-3 text-[0.7rem] font-semibold uppercase tracking-[0.22em] text-moss">
              <span className="h-px w-7 bg-moss/50" aria-hidden="true" />
              Payment
            </span>
            <h2 className="mt-3 font-display text-xl font-extrabold tracking-[-0.02em] text-ink sm:text-2xl">
              Complete your booking
            </h2>
            <p className="mt-2 text-sm text-stone">
              Booking reference: <span className="font-semibold text-ink">{booking.tracking_code || `#${booking.id}`}</span>
            </p>
          </div>
          <PaymentStatusBadge status={booking.payment_status} />
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-moss/20 bg-lime/20 p-4">
            <p className="text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-moss">
              Total amount due
            </p>
            <p className="mt-1.5 font-display text-2xl font-extrabold text-ink">
              {formatBookingAmount(booking.total_price)}
            </p>
            <p className="mt-1 text-xs text-stone">Amount set by the server</p>
          </div>
          <div className="rounded-2xl border border-ink/5 bg-cream/60 p-4">
            <p className="inline-flex items-center gap-1.5 text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-stone">
              <CreditCard className="size-3.5 text-moss" aria-hidden="true" />
              Payment method
            </p>
            <p className="mt-1.5 text-sm font-semibold text-ink">Mock payment</p>
            <p className="mt-1 text-xs text-stone">
              No card details or credentials are collected.
            </p>
          </div>
        </div>

        {error ? (
          <div className="mt-5 space-y-3">
            <FormAlert>{error}</FormAlert>
            {!retryAllowed && status === 400 ? (
              <p className="text-xs text-stone">
                This booking can no longer be paid. Refresh the booking status
                to see the latest state.
              </p>
            ) : null}
          </div>
        ) : null}

        {refreshError ? (
          <div className="mt-3">
            <FormAlert>{refreshError}</FormAlert>
          </div>
        ) : null}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button
            type="button"
            onClick={onPay}
            disabled={busy || !retryAllowed}
            aria-busy={isSubmitting}
          >
            {isSubmitting ? (
              <>
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                Processing payment…
              </>
            ) : (
              <>
                <ShieldCheck className="size-4" aria-hidden="true" />
                Pay now
              </>
            )}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={onRefreshBooking}
            disabled={busy}
          >
            <RefreshCw
              className={isRefreshing ? 'size-4 animate-spin' : 'size-4'}
              aria-hidden="true"
            />
            Refresh status
          </Button>
          {status === 401 ? (
            <ButtonLink href="/login" variant="outline">
              Log in
            </ButtonLink>
          ) : null}
        </div>
      </div>

      <BookingSummary booking={booking} />
    </section>
  )
}
