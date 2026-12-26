import { useState } from 'react'

import { useAvailability } from '../../hooks/useAvailability'
import type { AvailableSlot } from '../../lib/api/availability'
import {
  compareBookingDates,
  todayInBookingTimeZone,
} from '../../lib/date/bookingDate'
import type { BookingDate } from '../../lib/date/bookingDate'
import { ButtonLink } from '../ui/Button'
import {
  DiscoveryEmptyState,
  DiscoveryErrorState,
} from '../discovery/DiscoveryStates'
import { AvailabilityDatePicker } from './AvailabilityDatePicker'
import { AvailabilitySlots } from './AvailabilitySlots'

function AvailabilitySlotSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading time slots"
      className="rounded-3xl border border-ink/10 bg-white/70 p-5 sm:p-6"
    >
      <div className="h-5 w-32 animate-pulse rounded-lg bg-ink/5" />
      <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, index) => (
          <div
            key={index}
            className="h-16 animate-pulse rounded-2xl border border-ink/5 bg-ink/5"
          />
        ))}
      </div>
      <span className="sr-only">Loading time slots…</span>
    </div>
  )
}

type AvailabilitySectionProps = {
  pitchId: number
  pitchName: string
}

/** Availability discovery and single-slot selection for a pitch. */
export function AvailabilitySection({
  pitchId,
  pitchName,
}: AvailabilitySectionProps) {
  // Date and slot live in one state object so a date change clears the slot
  // in the same event, without cascading effects.
  const [selection, setSelection] = useState<{
    date: BookingDate
    slot: AvailableSlot | null
  }>(() => ({ date: todayInBookingTimeZone(), slot: null }))
  const selectedDate = selection.date

  const { data, error, status, notFound, isLoading, reload } = useAvailability(
    pitchId,
    selectedDate,
  )

  // Only honor a selected slot if the current availability response still
  // contains it as available; a refetch or date change resets the selection.
  const candidate = selection.slot
  const selectedSlot =
    candidate &&
    data &&
    data.slots.some(
      (slot) =>
        slot.start === candidate.start &&
        slot.end === candidate.end &&
        slot.is_available,
    )
      ? candidate
      : null

  function handleSelectDate(date: BookingDate) {
    setSelection((current) =>
      current.date === date ? current : { date, slot: null },
    )
  }

  function handleSelectSlot(slot: AvailableSlot) {
    if (!slot.is_available) return
    setSelection((current) => ({ ...current, slot }))
  }

  const isPastDate =
    compareBookingDates(selectedDate, todayInBookingTimeZone()) < 0

  return (
    <section className="space-y-5" aria-label="Availability">
      <div>
        <span className="inline-flex items-center gap-3 text-[0.7rem] font-semibold uppercase tracking-[0.22em] text-moss">
          <span className="h-px w-7 bg-moss/50" aria-hidden="true" />
          Availability
        </span>
        <h2 className="mt-3 font-display text-2xl font-extrabold tracking-[-0.03em] text-ink sm:text-3xl">
          Choose when to play
        </h2>
        <p className="mt-2 text-sm text-stone">
          Pick a date to see {pitchName}’s open and booked time slots.
        </p>
      </div>

      <AvailabilityDatePicker
        selectedDate={selectedDate}
        onSelectDate={handleSelectDate}
      />

      {isPastDate ? (
        <DiscoveryEmptyState
          title="This date has passed"
          description="Choose today or a future date to see available time slots."
        />
      ) : notFound ? (
        <DiscoveryErrorState
          message="This pitch is not available for booking."
          onRetry={reload}
          notFound
          backHref="/venues"
        />
      ) : error ? (
        <div className="space-y-4">
          <DiscoveryErrorState
            message={error}
            onRetry={reload}
            isLoading={isLoading}
          />
          {status === 401 ? (
            <ButtonLink href="/login" variant="outline">
              Log in
            </ButtonLink>
          ) : null}
        </div>
      ) : isLoading || !data ? (
        <AvailabilitySlotSkeleton />
      ) : data.slots.length === 0 ? (
        <DiscoveryEmptyState
          title="No time slots for this date"
          description="This pitch has no scheduled slots for the selected day. Try another date."
        />
      ) : (
        <AvailabilitySlots
          date={selectedDate}
          slots={data.slots}
          selectedSlot={selectedSlot}
          slotMinutes={data.slot_minutes}
          onSelectSlot={handleSelectSlot}
        />
      )}
    </section>
  )
}
