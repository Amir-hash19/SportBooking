import { Check } from 'lucide-react'

import type { AvailableSlot } from '../../lib/api/availability'
import {
  BOOKING_TIME_ZONE,
  formatBookingDate,
} from '../../lib/date/bookingDate'
import type { BookingDate } from '../../lib/date/bookingDate'

type AvailabilitySlotsProps = {
  date: BookingDate
  slots: AvailableSlot[]
  selectedSlot: AvailableSlot | null
  slotMinutes: number
  disabled?: boolean
  onSelectSlot: (slot: AvailableSlot) => void
}

/** Displays backend-provided slot windows and tracks a single selection. */
export function AvailabilitySlots({
  date,
  slots,
  selectedSlot,
  slotMinutes,
  disabled = false,
  onSelectSlot,
}: AvailabilitySlotsProps) {
  const availableCount = slots.filter((slot) => slot.is_available).length

  return (
    <div className="rounded-3xl border border-ink/10 bg-white/70 p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-3 text-[0.7rem] font-semibold uppercase tracking-[0.22em] text-moss">
            <span className="h-px w-7 bg-moss/50" aria-hidden="true" />
            Time slots
          </span>
          <h2 className="mt-3 font-display text-xl font-extrabold tracking-[-0.02em] text-ink sm:text-2xl">
            Pick a time
          </h2>
        </div>
        <p className="text-xs font-medium text-stone">
          {availableCount} of {slots.length} available · {slotMinutes}-minute
          slots · {BOOKING_TIME_ZONE}
        </p>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-stone">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full border border-forest bg-lime" aria-hidden="true" />
          Available
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-ink/15" aria-hidden="true" />
          Booked
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-forest" aria-hidden="true" />
          Selected
        </span>
      </div>

      <div
        role="group"
        aria-label="Available time slots"
        className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4"
      >
        {slots.map((slot) => {
          const isSelected =
            selectedSlot !== null &&
            selectedSlot.start === slot.start &&
            selectedSlot.end === slot.end

          return (
            <button
              key={`${slot.start}-${slot.end}`}
              type="button"
              disabled={disabled || !slot.is_available}
              aria-pressed={isSelected}
              aria-label={`${slot.start} to ${slot.end}${slot.is_available ? '' : ', unavailable'}`}
              onClick={() => onSelectSlot(slot)}
              className={[
                'flex flex-col items-center justify-center gap-0.5 rounded-2xl border px-3 py-3 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-moss',
                isSelected
                  ? 'border-forest bg-forest text-cream shadow-sm'
                  : slot.is_available && !disabled
                    ? 'border-ink/15 bg-white text-ink hover:border-forest hover:bg-lime/30'
                    : 'cursor-not-allowed border-ink/8 bg-ink/[0.03] text-stone/50',
              ].join(' ')}
            >
              <span
                className={`text-xs font-bold sm:text-sm ${slot.is_available ? '' : 'line-through'}`}
              >
                {slot.start} – {slot.end}
              </span>
              <span
                className={`text-[0.65rem] font-medium uppercase tracking-[0.1em] ${
                  isSelected
                    ? 'text-lime'
                    : slot.is_available
                      ? 'text-moss'
                      : 'text-stone/45'
                }`}
              >
                {isSelected ? 'Selected' : slot.is_available ? 'Available' : 'Booked'}
              </span>
            </button>
          )
        })}
      </div>

      {selectedSlot ? (
        <div
          role="status"
          className="mt-5 flex flex-wrap items-center gap-2 rounded-2xl border border-moss/25 bg-lime/25 px-4 py-3 text-sm font-semibold text-forest"
        >
          <Check className="size-4 shrink-0 text-moss" aria-hidden="true" />
          <span>
            Selected: {formatBookingDate(date, 'short')} · {selectedSlot.start} –{' '}
            {selectedSlot.end} {BOOKING_TIME_ZONE}
          </span>
        </div>
      ) : (
        <p className="mt-5 text-xs text-stone">
          Select an available slot to see your chosen date and time.
        </p>
      )}
    </div>
  )
}
