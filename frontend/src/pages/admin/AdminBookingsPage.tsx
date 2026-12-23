import { useEffect, useState } from 'react'
import {
  Ban,
  CircleAlert,
  Eye,
  RefreshCw,
  Search,
  Timer,
  X,
} from 'lucide-react'

import { AdminConfirmDialog } from '../../components/admin/AdminDialog'
import { AdminDetailField } from '../../components/admin/AdminDetailField'
import { AdminListSkeleton } from '../../components/admin/AdminListSkeleton'
import { AdminPagination } from '../../components/admin/AdminPagination'
import { AdminStatusBadge } from '../../components/admin/AdminStatusBadge'
import { FormAlert } from '../../components/auth/FormAlert'
import { Button } from '../../components/ui/Button'
import { useAdminDetail } from '../../hooks/useAdminDetail'
import { useAdminList } from '../../hooks/useAdminList'
import { usePageTitle } from '../../hooks/usePageTitle'
import {
  getAdminBooking,
  listAdminBookings,
  updateAdminBookingStatus,
} from '../../lib/api/adminBookings'
import type {
  AdminBooking,
  AdminBookingDetail,
  AdminBookingListFilters,
  BookingStatus,
  PaymentStatus,
} from '../../lib/api/adminBookings'
import { ApiError } from '../../lib/api/client'
import { formatAdminTimestamp } from '../../lib/format/admin'
import {
  formatAmount,
  formatBookingDate,
  formatBookingStatus,
  formatDuration,
  formatSportType,
  formatTime,
} from '../../lib/format/dashboard'

/** Mirrors ADMIN_BOOKING_TRANSITIONS in backend/apps/bookings/views.py. */
const ADMIN_BOOKING_TRANSITIONS: Partial<Record<BookingStatus, BookingStatus[]>> = {
  pending: ['cancelled', 'expired'],
}

const bookingStatusLabels: Record<BookingStatus, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  cancelled: 'Cancelled',
  expired: 'Expired',
}

const bookingStatusTones: Record<BookingStatus, 'good' | 'muted' | 'brand' | 'neutral'> = {
  pending: 'neutral',
  confirmed: 'good',
  cancelled: 'muted',
  expired: 'muted',
}

const orderingOptions = [
  { value: '-created_at', label: 'Newest created' },
  { value: 'created_at', label: 'Oldest created' },
  { value: '-booking_date', label: 'Booking date (latest)' },
  { value: 'booking_date', label: 'Booking date (earliest)' },
  { value: '-updated_at', label: 'Recently updated' },
  { value: 'updated_at', label: 'Least recently updated' },
  { value: 'start_time', label: 'Start time' },
  { value: 'status', label: 'Status (A–Z)' },
  { value: '-status', label: 'Status (Z–A)' },
  { value: 'total_price', label: 'Price (low to high)' },
  { value: '-total_price', label: 'Price (high to low)' },
]

function numericFilter(value: string): number | undefined {
  if (!value.trim() || !/^\d+$/.test(value.trim())) return undefined
  return Number(value.trim())
}

type BookingAction = {
  booking: AdminBooking | AdminBookingDetail
  target: BookingStatus
  title: string
  description: string
  confirmLabel: string
}

function buildAction(
  booking: AdminBooking | AdminBookingDetail,
  target: BookingStatus,
): BookingAction {
  if (target === 'cancelled') {
    return {
      booking,
      target,
      title: 'Cancel this booking?',
      description:
        'The backend will apply its normal cancellation rules and notify the user. Payment records are not changed and no refund is created.',
      confirmLabel: 'Cancel booking',
    }
  }
  return {
    booking,
    target,
    title: 'Mark this booking expired?',
    description:
      'The backend only allows this after the booking hold has expired. Payment records are not changed.',
    confirmLabel: 'Mark expired',
  }
}

export function AdminBookingsPage() {
  usePageTitle('Bookings — SportBooking Admin')

  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<BookingStatus | ''>('')
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus | ''>('')
  const [bookingDateFrom, setBookingDateFrom] = useState('')
  const [bookingDateTo, setBookingDateTo] = useState('')
  const [userId, setUserId] = useState('')
  const [venueId, setVenueId] = useState('')
  const [pitchId, setPitchId] = useState('')
  const [ordering, setOrdering] = useState('-created_at')
  const [page, setPage] = useState(1)

  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [pendingAction, setPendingAction] = useState<BookingAction | null>(null)
  const [actionBusy, setActionBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const filters: AdminBookingListFilters = {
    page,
    search: search || undefined,
    status: status || undefined,
    payment_status: paymentStatus || undefined,
    booking_date_from: bookingDateFrom || undefined,
    booking_date_to: bookingDateTo || undefined,
    user: numericFilter(userId),
    venue: numericFilter(venueId),
    pitch: numericFilter(pitchId),
    ordering,
  }

  const { data, error, isLoading, isForbidden, reload } = useAdminList(
    listAdminBookings,
    filters,
    'We couldn’t load bookings. Please try again.',
  )
  const detail = useAdminDetail<AdminBookingDetail>(
    selectedId,
    getAdminBooking,
    'We couldn’t load this booking.',
  )

  function applySearch() {
    setPage(1)
    setSearch(searchInput.trim())
  }

  function clearFilters() {
    setSearchInput('')
    setSearch('')
    setStatus('')
    setPaymentStatus('')
    setBookingDateFrom('')
    setBookingDateTo('')
    setUserId('')
    setVenueId('')
    setPitchId('')
    setOrdering('-created_at')
    setPage(1)
  }

  function openAction(
    booking: AdminBooking | AdminBookingDetail,
    target: BookingStatus,
  ) {
    setNotice(null)
    setActionError(null)
    setPendingAction(buildAction(booking, target))
  }

  async function confirmAction() {
    if (!pendingAction || actionBusy) return
    setActionBusy(true)
    setActionError(null)

    try {
      const result = await updateAdminBookingStatus(pendingAction.booking.id, {
        status: pendingAction.target,
      })
      setPendingAction(null)
      setNotice(result.message)
      reload()
      if (selectedId !== null) detail.reload()
    } catch (cause: unknown) {
      setActionError(
        cause instanceof ApiError
          ? cause.message
          : 'The status change could not be completed. Please try again.',
      )
    } finally {
      setActionBusy(false)
    }
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <span className="inline-flex items-center gap-3 text-[0.7rem] font-semibold uppercase tracking-[0.22em] text-moss">
            <span className="h-px w-7 bg-moss/50" aria-hidden="true" />
            Administration
          </span>
          <h1 className="mt-4 font-display text-3xl font-extrabold tracking-[-0.03em] text-ink sm:text-4xl">
            Bookings
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-stone">
            Inspect bookings across all users and venues and manage permitted
            lifecycle transitions.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={reload}
          disabled={isLoading}
        >
          <RefreshCw
            className={isLoading ? 'size-4 animate-spin' : 'size-4'}
            aria-hidden="true"
          />
          Refresh
        </Button>
      </header>

      <FormAlert tone="info">
        <span className="font-semibold text-ink">Booking status and payment status are separate.</span>{' '}
        Payment records come from the mock payment provider and are not
        provider-verified. SuperAdmins cannot process payments, confirm bookings
        directly, or issue refunds through this panel.
      </FormAlert>

      <section className="rounded-3xl border border-ink/10 bg-white/70 p-5 shadow-[0_20px_60px_-45px_rgb(10_31_22/0.55)]">
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
          <div>
            <label
              htmlFor="booking-search"
              className="block text-xs font-semibold uppercase tracking-wide text-stone"
            >
              Search
            </label>
            <div className="mt-2 flex gap-2">
              <input
                id="booking-search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') applySearch()
                }}
                placeholder="User, venue, pitch, tracking code"
                className="h-11 w-full rounded-full border border-ink/15 bg-cream/50 px-4 text-sm text-ink outline-none transition-colors placeholder:text-stone/70 focus:border-moss focus:ring-2 focus:ring-moss/20"
              />
              <Button
                type="button"
                variant="outline"
                onClick={applySearch}
                aria-label="Search bookings"
              >
                <Search className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>

          <div>
            <label
              htmlFor="booking-status-filter"
              className="block text-xs font-semibold uppercase tracking-wide text-stone"
            >
              Booking status
            </label>
            <select
              id="booking-status-filter"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as BookingStatus | '')
                setPage(1)
              }}
              className="mt-2 h-11 w-full rounded-full border border-ink/15 bg-white/80 px-4 text-sm font-medium text-ink outline-none transition-colors focus:border-moss focus:ring-2 focus:ring-moss/20"
            >
              <option value="">All statuses</option>
              {(Object.keys(bookingStatusLabels) as BookingStatus[]).map((value) => (
                <option key={value} value={value}>
                  {bookingStatusLabels[value]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="booking-payment-filter"
              className="block text-xs font-semibold uppercase tracking-wide text-stone"
            >
              Payment record status (mock)
            </label>
            <select
              id="booking-payment-filter"
              value={paymentStatus}
              onChange={(e) => {
                setPaymentStatus(e.target.value as PaymentStatus | '')
                setPage(1)
              }}
              className="mt-2 h-11 w-full rounded-full border border-ink/15 bg-white/80 px-4 text-sm font-medium text-ink outline-none transition-colors focus:border-moss focus:ring-2 focus:ring-moss/20"
            >
              <option value="">All payment statuses</option>
              <option value="pending">Pending</option>
              <option value="success">Success</option>
              <option value="failed">Failed</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="booking-ordering"
              className="block text-xs font-semibold uppercase tracking-wide text-stone"
            >
              Ordering
            </label>
            <select
              id="booking-ordering"
              value={ordering}
              onChange={(e) => {
                setOrdering(e.target.value)
                setPage(1)
              }}
              className="mt-2 h-11 w-full rounded-full border border-ink/15 bg-white/80 px-4 text-sm font-medium text-ink outline-none transition-colors focus:border-moss focus:ring-2 focus:ring-moss/20"
            >
              {orderingOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="booking-date-from"
              className="block text-xs font-semibold uppercase tracking-wide text-stone"
            >
              Booking date from
            </label>
            <input
              id="booking-date-from"
              type="date"
              value={bookingDateFrom}
              onChange={(e) => {
                setBookingDateFrom(e.target.value)
                setPage(1)
              }}
              className="mt-2 h-11 w-full rounded-full border border-ink/15 bg-white/80 px-4 text-sm text-ink outline-none transition-colors focus:border-moss focus:ring-2 focus:ring-moss/20"
            />
          </div>

          <div>
            <label
              htmlFor="booking-date-to"
              className="block text-xs font-semibold uppercase tracking-wide text-stone"
            >
              Booking date to
            </label>
            <input
              id="booking-date-to"
              type="date"
              value={bookingDateTo}
              onChange={(e) => {
                setBookingDateTo(e.target.value)
                setPage(1)
              }}
              className="mt-2 h-11 w-full rounded-full border border-ink/15 bg-white/80 px-4 text-sm text-ink outline-none transition-colors focus:border-moss focus:ring-2 focus:ring-moss/20"
            />
          </div>

          <div>
            <label
              htmlFor="booking-user-id"
              className="block text-xs font-semibold uppercase tracking-wide text-stone"
            >
              User ID
            </label>
            <input
              id="booking-user-id"
              type="number"
              min="1"
              value={userId}
              onChange={(e) => {
                setUserId(e.target.value)
                setPage(1)
              }}
              placeholder="Any"
              className="mt-2 h-11 w-full rounded-full border border-ink/15 bg-white/80 px-4 text-sm text-ink outline-none transition-colors placeholder:text-stone/70 focus:border-moss focus:ring-2 focus:ring-moss/20"
            />
          </div>

          <div>
            <label
              htmlFor="booking-venue-id"
              className="block text-xs font-semibold uppercase tracking-wide text-stone"
            >
              Venue ID
            </label>
            <input
              id="booking-venue-id"
              type="number"
              min="1"
              value={venueId}
              onChange={(e) => {
                setVenueId(e.target.value)
                setPage(1)
              }}
              placeholder="Any"
              className="mt-2 h-11 w-full rounded-full border border-ink/15 bg-white/80 px-4 text-sm text-ink outline-none transition-colors placeholder:text-stone/70 focus:border-moss focus:ring-2 focus:ring-moss/20"
            />
          </div>

          <div>
            <label
              htmlFor="booking-pitch-id"
              className="block text-xs font-semibold uppercase tracking-wide text-stone"
            >
              Pitch ID
            </label>
            <input
              id="booking-pitch-id"
              type="number"
              min="1"
              value={pitchId}
              onChange={(e) => {
                setPitchId(e.target.value)
                setPage(1)
              }}
              placeholder="Any"
              className="mt-2 h-11 w-full rounded-full border border-ink/15 bg-white/80 px-4 text-sm text-ink outline-none transition-colors placeholder:text-stone/70 focus:border-moss focus:ring-2 focus:ring-moss/20"
            />
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
            Clear filters
          </Button>
        </div>
      </section>

      {notice ? (
        <FormAlert tone="success" className="max-w-2xl">
          {notice}
        </FormAlert>
      ) : null}

      {isForbidden ? (
        <div className="max-w-2xl rounded-3xl border border-ink/10 bg-white/70 p-6">
          <FormAlert>{error}</FormAlert>
        </div>
      ) : error ? (
        <div className="max-w-2xl rounded-3xl border border-ink/10 bg-white/70 p-6">
          <FormAlert>{error}</FormAlert>
          <Button type="button" className="mt-5" onClick={reload}>
            <RefreshCw className="size-4" aria-hidden="true" />
            Try again
          </Button>
        </div>
      ) : isLoading || !data ? (
        <AdminListSkeleton />
      ) : data.results.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-ink/15 bg-white/50 px-6 py-16 text-center">
          <h2 className="font-display text-xl font-bold text-ink">
            No bookings found
          </h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-stone">
            Try a different search term or clear the current filters.
          </p>
          <Button
            type="button"
            variant="outline"
            className="mt-5"
            onClick={clearFilters}
          >
            Clear filters
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-3xl border border-ink/10 bg-white/75 shadow-[0_20px_60px_-45px_rgb(10_31_22/0.55)]">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-ink/10 bg-sand/60 text-xs uppercase tracking-[0.12em] text-stone">
                <tr>
                  <th className="px-4 py-3 font-semibold">Booking</th>
                  <th className="px-4 py-3 font-semibold">User</th>
                  <th className="px-4 py-3 font-semibold">Venue & pitch</th>
                  <th className="px-4 py-3 font-semibold">Booking status</th>
                  <th className="px-4 py-3 font-semibold">Payment (mock)</th>
                  <th className="px-4 py-3 font-semibold">Created</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink/6">
                {data.results.map((booking) => (
                  <tr key={booking.id} className="align-top hover:bg-cream/50">
                    <td className="px-4 py-4">
                      <p className="font-semibold text-ink">#{booking.id}</p>
                      <p className="mt-0.5 text-stone">
                        {formatBookingDate(booking.booking_date)}
                      </p>
                      <p className="mt-0.5 text-xs text-stone">
                        {formatTime(booking.start_time)} –{' '}
                        {formatTime(booking.end_time)}
                      </p>
                      <p className="mt-0.5 text-xs text-stone">
                        Total {formatAmount(booking.total_price)}
                      </p>
                    </td>
                    <td className="px-4 py-4 text-stone">
                      <p className="text-ink">
                        {`${booking.user_name} ${booking.user_last_name}`.trim()}
                      </p>
                      <p className="mt-0.5 text-xs">ID #{booking.user_id}</p>
                      <p className="mt-0.5 text-xs">{booking.user_phone}</p>
                    </td>
                    <td className="px-4 py-4 text-stone">
                      <p className="text-ink">{booking.venue_name}</p>
                      <p className="mt-0.5 text-xs">
                        {booking.pitch_name} · ID #{booking.pitch_id}
                      </p>
                    </td>
                    <td className="px-4 py-4">
                      <AdminStatusBadge
                        label={bookingStatusLabels[booking.status]}
                        tone={bookingStatusTones[booking.status]}
                      />
                    </td>
                    <td className="px-4 py-4 text-stone">
                      {booking.payment_status ? (
                        <>
                          <p className="font-medium capitalize text-ink">
                            {booking.payment_status}
                          </p>
                          <p className="mt-0.5 text-xs">
                            {booking.payment_amount !== null
                              ? formatAmount(booking.payment_amount)
                              : 'Amount unavailable'}
                          </p>
                          <p className="mt-0.5 text-[0.68rem] text-stone">
                            Mock record · not verified
                          </p>
                        </>
                      ) : (
                        <span className="text-xs text-stone">
                          No payment record
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-4 text-stone">
                      {formatAdminTimestamp(booking.created_at)}
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedId(booking.id)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink/15 px-3 text-xs font-semibold text-ink transition-colors hover:bg-ink/[0.04]"
                        >
                          <Eye className="size-3.5" aria-hidden="true" />
                          View
                        </button>
                        {ADMIN_BOOKING_TRANSITIONS[booking.status]?.includes(
                          'cancelled',
                        ) ? (
                          <button
                            type="button"
                            onClick={() => openAction(booking, 'cancelled')}
                            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-danger/20 px-3 text-xs font-semibold text-danger transition-colors hover:bg-danger-soft"
                          >
                            <Ban className="size-3.5" aria-hidden="true" />
                            Cancel
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <AdminPagination
            count={data.count}
            page={page}
            hasNext={data.next !== null}
            hasPrevious={data.previous !== null}
            isLoading={isLoading}
            onNext={() => setPage((current) => current + 1)}
            onPrevious={() => setPage((current) => Math.max(1, current - 1))}
          />
        </div>
      )}

      {selectedId !== null ? (
        <BookingDetailDialog
          booking={detail.data}
          isLoading={detail.isLoading}
          error={detail.error}
          onClose={() => setSelectedId(null)}
          onAction={openAction}
        />
      ) : null}

      {pendingAction ? (
        <AdminConfirmDialog
          title={pendingAction.title}
          description={pendingAction.description}
          subject={`Booking #${pendingAction.booking.id} · ${pendingAction.booking.venue_name} · ${pendingAction.booking.pitch_name}`}
          confirmLabel={pendingAction.confirmLabel}
          busy={actionBusy}
          error={actionError}
          onCancel={() => {
            if (actionBusy) return
            setPendingAction(null)
            setActionError(null)
          }}
          onConfirm={confirmAction}
        />
      ) : null}
    </div>
  )
}

function BookingDetailDialog({
  booking,
  isLoading,
  error,
  onClose,
  onAction,
}: {
  booking: AdminBookingDetail | null
  isLoading: boolean
  error: string | null
  onClose: () => void
  onAction: (booking: AdminBookingDetail, target: BookingStatus) => void
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const [nowMs] = useState(() => Date.now())
  const allowsExpire =
    booking !== null &&
    ADMIN_BOOKING_TRANSITIONS[booking.status]?.includes('expired') &&
    new Date(booking.expires_at).getTime() <= nowMs
  const allowsCancel =
    booking !== null &&
    ADMIN_BOOKING_TRANSITIONS[booking.status]?.includes('cancelled')

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-ink/50 backdrop-blur-sm"
        aria-hidden="true"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-detail-title"
        className="relative max-h-[calc(100dvh-2rem)] w-full max-w-2xl overflow-y-auto rounded-3xl border border-ink/10 bg-white p-6 shadow-[0_30px_100px_-40px_rgb(10_31_22/0.7)] sm:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-moss">
              Booking details
            </p>
            <h2
              id="booking-detail-title"
              className="mt-3 font-display text-2xl font-extrabold tracking-[-0.02em] text-ink"
            >
              {booking ? `Booking #${booking.id}` : 'Booking'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-9 shrink-0 place-items-center rounded-full border border-ink/10 text-stone hover:bg-ink/[0.04] hover:text-ink"
            aria-label="Close"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {error ? <FormAlert className="mt-5">{error}</FormAlert> : null}
        {isLoading ? (
          <p className="mt-6 text-sm text-stone">Loading booking details…</p>
        ) : !error && booking ? (
          <div className="mt-6 space-y-6">
            <div className="flex flex-wrap gap-2">
              <AdminStatusBadge
                label={bookingStatusLabels[booking.status]}
                tone={bookingStatusTones[booking.status]}
              />
            </div>

            <dl className="grid gap-4 sm:grid-cols-2">
              <AdminDetailField label="Booking ID" value={`#${booking.id}`} />
              <AdminDetailField
                label="Booking status"
                value={formatBookingStatus(booking.status)}
              />
              <AdminDetailField
                label="User"
                value={`${booking.user_name} ${booking.user_last_name}`.trim()}
              />
              <AdminDetailField label="User ID" value={`#${booking.user_id}`} />
              <AdminDetailField label="User phone" value={booking.user_phone} />
              <AdminDetailField label="User email" value={booking.user_email || '—'} />
              <AdminDetailField label="Venue" value={booking.venue_name} />
              <AdminDetailField label="Venue ID" value={`#${booking.venue_id}`} />
              <AdminDetailField label="Venue address" value={booking.venue_address} />
              <AdminDetailField
                label="Venue manager"
                value={booking.venue_manager_name}
              />
              <AdminDetailField label="Pitch" value={booking.pitch_name} />
              <AdminDetailField label="Pitch ID" value={`#${booking.pitch_id}`} />
              <AdminDetailField
                label="Sport / surface"
                value={`${formatSportType(booking.sport_type)} · ${formatSportType(booking.surface_type)}`}
              />
              <AdminDetailField
                label="Booking date"
                value={formatBookingDate(booking.booking_date)}
              />
              <AdminDetailField
                label="Time"
                value={`${formatTime(booking.start_time)} – ${formatTime(booking.end_time)} (${formatDuration(booking.duration_minutes)})`}
              />
              <AdminDetailField
                label="Hold expires at"
                value={formatAdminTimestamp(booking.expires_at)}
              />
              <AdminDetailField
                label="Booking total"
                value={formatAmount(booking.total_price)}
              />
              <AdminDetailField
                label="Created"
                value={formatAdminTimestamp(booking.created_at)}
              />
              <AdminDetailField
                label="Updated"
                value={formatAdminTimestamp(booking.updated_at)}
              />
            </dl>

            <div className="rounded-2xl border border-ink/10 bg-cream/50 p-4">
              <div className="flex items-center gap-2">
                <CircleAlert className="size-4 text-moss" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-ink">
                  Payment information (mock record)
                </h3>
              </div>
              <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                <AdminDetailField
                  label="Payment status"
                  value={
                    booking.payment_status
                      ? formatBookingStatus(booking.payment_status)
                      : 'No payment record'
                  }
                />
                <AdminDetailField
                  label="Payment amount"
                  value={
                    booking.payment_amount !== null
                      ? formatAmount(booking.payment_amount)
                      : 'No payment record'
                  }
                />
              </dl>
              <p className="mt-3 text-xs leading-relaxed text-stone">
                Payment data is read-only and comes from mock payment records.
                It is not provider-verified revenue, and no refund or payment
                action is available to SuperAdmins.
              </p>
            </div>

            {allowsCancel || allowsExpire ? (
              <div className="rounded-2xl border border-ink/10 bg-white p-4">
                <h3 className="text-sm font-semibold text-ink">
                  Available status actions
                </h3>
                <p className="mt-1 text-xs text-stone">
                  Only transitions permitted by the backend for the current
                  status are shown.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {allowsCancel ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onAction(booking, 'cancelled')}
                    >
                      <Ban className="size-3.5" aria-hidden="true" />
                      Cancel booking
                    </Button>
                  ) : null}
                  {allowsExpire ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onAction(booking, 'expired')}
                    >
                      <Timer className="size-3.5" aria-hidden="true" />
                      Mark expired
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="mt-6 flex justify-end">
          <Button type="button" variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  )
}
