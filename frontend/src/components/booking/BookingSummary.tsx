import {
  CalendarClock,
  CalendarCheck,
  Clock,
  Hash,
  ReceiptText,
  Wallet,
} from 'lucide-react'
import type { ReactNode } from 'react'

import type { BookingDetail } from '../../lib/api/bookings'
import {
  BOOKING_TIME_ZONE,
  formatBookingDate,
} from '../../lib/date/bookingDate'
import {
  formatBackendDateTime,
  formatBackendTime,
  formatBookingAmount,
} from '../../lib/format/booking'
import { formatDuration } from '../../lib/format/dashboard'
import { BookingStatusBadge, PaymentStatusBadge } from './BookingStatusBadge'

function SummaryField({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-2xl border border-ink/5 bg-cream/60 p-3.5 sm:p-4">
      <p className="text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-stone">
        {label}
      </p>
      <div className="mt-1.5 break-words text-sm font-semibold text-ink">
        {value}
      </div>
    </div>
  )
}

/**
 * Shows authoritative fields returned by the backend for one booking.
 * Never calculates or estimates prices or times.
 */
export function BookingSummary({ booking }: { booking: BookingDetail }) {
  return (
    <div className="rounded-3xl border border-ink/10 bg-white/70 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-3 text-[0.7rem] font-semibold uppercase tracking-[0.22em] text-moss">
            <span className="h-px w-7 bg-moss/50" aria-hidden="true" />
            Booking #{booking.id}
          </span>
          <h3 className="mt-2 font-display text-xl font-extrabold tracking-[-0.02em] text-ink sm:text-2xl">
            {booking.venue_name}
          </h3>
          <p className="mt-1 text-sm font-medium text-stone">
            {booking.pitch_name}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <BookingStatusBadge status={booking.status} />
          <PaymentStatusBadge status={booking.payment_status} />
        </div>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <SummaryField
          label="Reference"
          value={
            <span className="inline-flex items-center gap-1.5">
              <Hash className="size-4 text-moss" aria-hidden="true" />
              {booking.tracking_code || '—'}
            </span>
          }
        />
        <SummaryField
          label="Date"
          value={
            <span className="inline-flex items-center gap-1.5">
              <CalendarCheck className="size-4 text-moss" aria-hidden="true" />
              {formatBookingDate(booking.booking_date, 'short')}
            </span>
          }
        />
        <SummaryField
          label={`Time (${BOOKING_TIME_ZONE})`}
          value={
            <span className="inline-flex items-center gap-1.5">
              <Clock className="size-4 text-moss" aria-hidden="true" />
              {formatBackendTime(booking.start_time)} –{' '}
              {formatBackendTime(booking.end_time)}
            </span>
          }
        />
        <SummaryField
          label="Duration"
          value={
            <span className="inline-flex items-center gap-1.5">
              <CalendarClock className="size-4 text-moss" aria-hidden="true" />
              {formatDuration(booking.duration_minutes)}
            </span>
          }
        />
        <SummaryField
          label="Total price"
          value={
            <span className="inline-flex items-center gap-1.5">
              <ReceiptText className="size-4 text-moss" aria-hidden="true" />
              {formatBookingAmount(booking.total_price)}
            </span>
          }
        />
        <SummaryField
          label="Payment amount"
          value={
            <span className="inline-flex items-center gap-1.5">
              <Wallet className="size-4 text-moss" aria-hidden="true" />
              {booking.payment_amount !== null
                ? formatBookingAmount(booking.payment_amount)
                : '—'}
            </span>
          }
        />
        {booking.status === 'pending' ? (
          <SummaryField
            label={`Pending until (${BOOKING_TIME_ZONE})`}
            value={formatBackendDateTime(booking.expires_at)}
          />
        ) : null}
      </div>
    </div>
  )
}
