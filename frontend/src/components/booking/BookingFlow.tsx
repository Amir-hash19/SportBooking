import { LoaderCircle } from 'lucide-react'
import { useRef, useState } from 'react'

import { FormAlert } from '../auth/FormAlert'
import { Button, ButtonLink } from '../ui/Button'
import { useBookingDetail } from '../../hooks/useBookingDetail'
import { useCreateBooking } from '../../hooks/useCreateBooking'
import { useMockPayment } from '../../hooks/useMockPayment'
import { ApiError } from '../../lib/api/client'
import { getBookingDetail } from '../../lib/api/bookings'
import type { BookingDetail } from '../../lib/api/bookings'
import type { AvailableSlot } from '../../lib/api/availability'
import type { BookingDate } from '../../lib/date/bookingDate'
import { BookingConfirmation } from './BookingConfirmation'
import { PaymentPanel } from './PaymentPanel'
import { PaymentResult } from './PaymentResult'

type SelectedSlot = { date: BookingDate; slot: AvailableSlot }

type BookingFlowProps = {
  pitchId: number
  pitchName: string
  venueName: string
  selected: SelectedSlot | null
  /** Authoritative booking ID from the URL, preserved across refresh/back. */
  activeBookingId: number | null
  onBookingCreated: (bookingId: number) => void
  onClearBooking: () => void
  onClearSelection: () => void
  onRefreshAvailability: () => void
}

/** Frontend presentation stages; never confused with backend statuses. */
type FlowStage =
  | 'SLOT_SELECTED'
  | 'BOOKING_REVIEW'
  | 'BOOKING_SUBMITTING'
  | 'BOOKING_CREATED'
  | 'PAYMENT_PENDING'
  | 'PAYMENT_SUBMITTING'
  | 'PAYMENT_SUCCESS'
  | 'PAYMENT_FAILED'

type BookingScopedState = {
  bookingId: number | null
  override: BookingDetail | null
  refreshError: string | null
  paymentOutcomeError: string | null
  paidBookingId: number | null
}

const EMPTY_SCOPED_STATE: BookingScopedState = {
  bookingId: null,
  override: null,
  refreshError: null,
  paymentOutcomeError: null,
  paidBookingId: null,
}

function BookingLoading() {
  return (
    <div
      role="status"
      aria-label="Loading booking"
      className="rounded-3xl border border-ink/10 bg-white/70 p-6"
    >
      <div className="flex items-center gap-2 text-sm font-semibold text-ink">
        <LoaderCircle className="size-4 animate-spin text-moss" aria-hidden="true" />
        Loading your booking…
      </div>
    </div>
  )
}

/**
 * Orchestrates review → booking creation → mock payment → result.
 * The active booking ID lives in the URL so refresh and back navigation
 * restore state through GET requests without ever creating a duplicate booking.
 * All local state is keyed by activeBookingId so changing the URL discards
 * stale results without cascading effect updates.
 */
export function BookingFlow({
  pitchId,
  pitchName,
  venueName,
  selected,
  activeBookingId,
  onBookingCreated,
  onClearBooking,
  onClearSelection,
  onRefreshAvailability,
}: BookingFlowProps) {
  const createState = useCreateBooking()
  const paymentState = useMockPayment()
  const {
    booking: fetchedBooking,
    error: fetchError,
    notFound,
  } = useBookingDetail(activeBookingId)

  const [scoped, setScoped] = useState<BookingScopedState>({
    ...EMPTY_SCOPED_STATE,
    bookingId: activeBookingId,
  })
  const [refreshing, setRefreshing] = useState(false)
  const activeBookingIdRef = useRef(activeBookingId)
  activeBookingIdRef.current = activeBookingId

  const current =
    scoped.bookingId === activeBookingId ? scoped : EMPTY_SCOPED_STATE

  const booking =
    activeBookingId !== null &&
    current.override !== null &&
    current.override.id === activeBookingId
      ? current.override
      : fetchedBooking

  const currentPayment =
    current.paidBookingId === activeBookingId ? paymentState.payment : null

  const stage: FlowStage =
    activeBookingId === null
      ? createState.isSubmitting
        ? 'BOOKING_SUBMITTING'
        : selected
          ? 'BOOKING_REVIEW'
          : 'SLOT_SELECTED'
      : !booking
        ? 'BOOKING_CREATED'
        : booking.status === 'pending'
          ? paymentState.isSubmitting && current.paidBookingId === activeBookingId
            ? 'PAYMENT_SUBMITTING'
            : 'PAYMENT_PENDING'
          : booking.status === 'confirmed'
            ? 'PAYMENT_SUCCESS'
            : 'PAYMENT_FAILED'

  async function handleConfirm() {
    if (!selected || createState.isSubmitting) return

    const created = await createState.create({
      pitch: pitchId,
      booking_date: selected.date,
      start_time: selected.slot.start,
      end_time: selected.slot.end,
    })

    if (created && activeBookingIdRef.current === null) {
      setScoped({
        ...EMPTY_SCOPED_STATE,
        bookingId: created.id,
        override: created,
      })
      onBookingCreated(created.id)
    }
  }

  function handleChangeSlot() {
    createState.reset()
    onClearSelection()
  }

  function handleRefreshAvailability() {
    createState.reset()
    onRefreshAvailability()
  }

  async function handlePay() {
    if (activeBookingId === null || paymentState.isSubmitting) return
    const targetId = activeBookingId

    // Mark the payment target before awaiting so the loading state is shown
    // immediately and is scoped to this booking ID.
    setScoped((prev) => ({
      ...(prev.bookingId === targetId ? prev : EMPTY_SCOPED_STATE),
      bookingId: targetId,
      paidBookingId: targetId,
      paymentOutcomeError: null,
    }))

    const payment = await paymentState.pay(targetId)
    if (activeBookingIdRef.current !== targetId) return

    if (!payment) return

    if (payment.status !== 'success') {
      setScoped((prev) => ({
        ...(prev.bookingId === targetId ? prev : EMPTY_SCOPED_STATE),
        bookingId: targetId,
        paidBookingId: targetId,
        paymentOutcomeError: `Payment status: ${payment.status}. Your booking was not confirmed.`,
      }))
      return
    }

    try {
      // Read back the authoritative booking status instead of assuming it.
      const latest = await getBookingDetail(targetId)
      if (activeBookingIdRef.current === targetId) {
        setScoped((prev) => ({
          ...(prev.bookingId === targetId ? prev : EMPTY_SCOPED_STATE),
          bookingId: targetId,
          paidBookingId: targetId,
          override: latest,
          paymentOutcomeError: null,
        }))
      }
    } catch (cause: unknown) {
      if (activeBookingIdRef.current === targetId) {
        setScoped((prev) => ({
          ...(prev.bookingId === targetId ? prev : EMPTY_SCOPED_STATE),
          bookingId: targetId,
          paidBookingId: targetId,
          refreshError:
            cause instanceof ApiError
              ? `Payment succeeded, but the booking status could not be refreshed: ${cause.message}`
              : 'Payment succeeded, but we couldn’t refresh the booking status.',
        }))
      }
    }
  }

  async function handleRefreshBooking() {
    if (activeBookingId === null || refreshing) return
    const targetId = activeBookingId

    setRefreshing(true)
    try {
      const latest = await getBookingDetail(targetId)
      if (activeBookingIdRef.current === targetId) {
        setScoped((prev) => ({
          ...(prev.bookingId === targetId ? prev : EMPTY_SCOPED_STATE),
          bookingId: targetId,
          paidBookingId: prev.bookingId === targetId ? prev.paidBookingId : null,
          override: latest,
          refreshError: null,
        }))
      }
    } catch (cause: unknown) {
      if (activeBookingIdRef.current === targetId) {
        setScoped((prev) => ({
          ...(prev.bookingId === targetId ? prev : EMPTY_SCOPED_STATE),
          bookingId: targetId,
          paidBookingId: prev.bookingId === targetId ? prev.paidBookingId : null,
          refreshError:
            cause instanceof ApiError
              ? cause.message
              : 'We couldn’t refresh this booking. Please try again.',
        }))
      }
    } finally {
      setRefreshing(false)
    }
  }

  function handleStartAnother() {
    createState.reset()
    paymentState.reset()
    setScoped(EMPTY_SCOPED_STATE)
    onClearBooking()
    onClearSelection()
    onRefreshAvailability()
  }

  if (stage === 'SLOT_SELECTED') return null

  if (stage === 'BOOKING_REVIEW' || stage === 'BOOKING_SUBMITTING') {
    if (!selected) return null
    return (
      <BookingConfirmation
        venueName={venueName}
        pitchName={pitchName}
        date={selected.date}
        slot={selected.slot}
        isSubmitting={createState.isSubmitting}
        error={createState.error}
        status={createState.status}
        fieldErrors={createState.fieldErrors}
        onConfirm={handleConfirm}
        onChangeSlot={handleChangeSlot}
        onRefreshAvailability={handleRefreshAvailability}
      />
    )
  }

  if (stage === 'BOOKING_CREATED') {
    if (fetchError) {
      return (
        <section className="rounded-3xl border border-ink/10 bg-white/70 p-6">
          <FormAlert>
            {notFound
              ? 'This booking was not found, or you don’t have access to it.'
              : fetchError}
          </FormAlert>
          <div className="mt-5 flex flex-wrap gap-3">
            {fetchError === 'Your session has expired. Please log in again.' ? (
              <ButtonLink href="/login" variant="outline">
                Log in
              </ButtonLink>
            ) : null}
            <Button type="button" variant="outline" onClick={handleStartAnother}>
              Choose another slot
            </Button>
          </div>
        </section>
      )
    }
    return <BookingLoading />
  }

  if (booking === null) return <BookingLoading />

  if (booking.pitch !== pitchId) {
    return (
      <section className="rounded-3xl border border-ink/10 bg-white/70 p-6">
        <FormAlert tone="info">
          This booking is for {booking.venue_name} · {booking.pitch_name}, not
          the pitch you are viewing.
        </FormAlert>
        <div className="mt-5 flex flex-wrap gap-3">
          <ButtonLink href={`/bookings/${booking.id}`} variant="outline">
            View this booking
          </ButtonLink>
          <Button type="button" variant="outline" onClick={handleStartAnother}>
            Choose a slot here
          </Button>
        </div>
      </section>
    )
  }

  if (stage === 'PAYMENT_PENDING' || stage === 'PAYMENT_SUBMITTING') {
    return (
      <PaymentPanel
        booking={booking}
        isSubmitting={paymentState.isSubmitting && current.paidBookingId === activeBookingId}
        isRefreshing={refreshing}
        error={paymentState.error ?? current.paymentOutcomeError}
        status={paymentState.status}
        onPay={handlePay}
        onRefreshBooking={handleRefreshBooking}
        refreshError={current.refreshError}
      />
    )
  }

  return (
    <PaymentResult
      booking={booking}
      payment={currentPayment}
      error={current.paymentOutcomeError ?? paymentState.error}
      onChooseAnotherSlot={handleStartAnother}
    />
  )
}
