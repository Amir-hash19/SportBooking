import type { BookingStatus, PaymentStatus } from '../../lib/api/bookings'
import { formatBookingStatus } from '../../lib/format/dashboard'

const bookingStyles: Record<BookingStatus, string> = {
  pending: 'border-gold/35 bg-gold/15 text-forest',
  confirmed: 'border-moss/25 bg-lime/25 text-forest',
  cancelled: 'border-danger/20 bg-danger-soft text-danger',
  expired: 'border-ink/10 bg-ink/5 text-stone',
}

const paymentStyles: Record<PaymentStatus, string> = {
  pending: 'border-gold/35 bg-gold/15 text-forest',
  success: 'border-moss/25 bg-lime/25 text-forest',
  failed: 'border-danger/20 bg-danger-soft text-danger',
}

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-3 py-1 text-xs font-semibold ${bookingStyles[status]}`}
    >
      {formatBookingStatus(status)}
    </span>
  )
}

export function PaymentStatusBadge({
  status,
}: {
  status: PaymentStatus | null
}) {
  if (status === null) {
    return (
      <span className="inline-flex shrink-0 items-center rounded-full border border-ink/10 bg-ink/5 px-3 py-1 text-xs font-semibold text-stone">
        Not paid
      </span>
    )
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-3 py-1 text-xs font-semibold ${paymentStyles[status]}`}
    >
      {formatBookingStatus(status)}
    </span>
  )
}
