import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'

import {
  BOOKING_TIME_ZONE,
  addBookingDays,
  compareBookingDates,
  formatBookingDate,
  formatBookingMonth,
  getMonthCalendar,
  parseBookingDate,
  shiftBookingMonth,
  todayInBookingTimeZone,
  weekdayLabels,
} from '../../lib/date/bookingDate'
import type { BookingDate } from '../../lib/date/bookingDate'
import { Button } from '../ui/Button'

type AvailabilityDatePickerProps = {
  selectedDate: BookingDate
  onSelectDate: (date: BookingDate) => void
}

/** Month calendar with bounded date selection in the backend's timezone. */
export function AvailabilityDatePicker({
  selectedDate,
  onSelectDate,
}: AvailabilityDatePickerProps) {
  const today = todayInBookingTimeZone()
  const todayParts = parseBookingDate(today)
  const selectedParts = parseBookingDate(selectedDate)

  // Null means the calendar follows the selected date; month arrows set an
  // override while browsing other months.
  const [monthOverride, setMonthOverride] = useState<{
    year: number
    month: number
  } | null>(null)
  const viewMonth = monthOverride ?? {
    year: selectedParts?.year ?? todayParts?.year ?? 1970,
    month: selectedParts?.month ?? todayParts?.month ?? 1,
  }

  const { days, leadingBlanks } = getMonthCalendar(
    viewMonth.year,
    viewMonth.month,
  )
  const weekdays = weekdayLabels()
  const canGoPreviousMonth =
    todayParts === null ||
    viewMonth.year > todayParts.year ||
    (viewMonth.year === todayParts.year && viewMonth.month > todayParts.month)
  const canGoPreviousDay = compareBookingDates(selectedDate, today) > 0

  function moveMonth(delta: number) {
    setMonthOverride(shiftBookingMonth(viewMonth.year, viewMonth.month, delta))
  }

  function handleSelectDate(date: BookingDate) {
    setMonthOverride(null)
    onSelectDate(date)
  }

  return (
    <div className="rounded-3xl border border-ink/10 bg-white/70 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/8 pb-4">
        <div>
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-moss">
            Selected date
          </p>
          <p className="mt-1 font-display text-lg font-extrabold text-ink">
            {formatBookingDate(selectedDate)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Previous day"
            disabled={!canGoPreviousDay}
            onClick={() => onSelectDate(addBookingDays(selectedDate, -1))}
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
            Prev day
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Next day"
            onClick={() => onSelectDate(addBookingDays(selectedDate, 1))}
          >
            Next day
            <ChevronRight className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <div className="mt-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="px-2"
            aria-label="Previous month"
            disabled={!canGoPreviousMonth}
            onClick={() => moveMonth(-1)}
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </Button>
          <p
            aria-live="polite"
            className="font-display text-sm font-bold capitalize text-ink"
          >
            {formatBookingMonth(viewMonth.year, viewMonth.month)}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="px-2"
            aria-label="Next month"
            onClick={() => moveMonth(1)}
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <div
          role="group"
          aria-label="Choose booking date"
          className="grid grid-cols-7 gap-0.5 text-center sm:gap-1"
        >
          {weekdays.map((label) => (
            <span
              key={label}
              aria-hidden="true"
              className="py-1 text-[0.68rem] font-semibold uppercase tracking-wide text-stone"
            >
              {label}
            </span>
          ))}
          {Array.from({ length: leadingBlanks }, (_, index) => (
            <span key={`blank-${index}`} aria-hidden="true" />
          ))}
          {days.map(({ date, day }) => {
            const isPast = compareBookingDates(date, today) < 0
            const isSelected = date === selectedDate

            return (
              <button
                key={date}
                type="button"
                disabled={isPast}
                aria-pressed={isSelected}
                aria-label={formatBookingDate(date)}
                onClick={() => handleSelectDate(date)}
                className={[
                  'mx-auto grid size-8 place-items-center rounded-xl text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-moss sm:size-10 sm:text-sm',
                  isSelected
                    ? 'bg-ink text-cream shadow-sm'
                    : isPast
                      ? 'cursor-not-allowed text-stone/35'
                      : 'text-ink hover:bg-lime/40',
                ].join(' ')}
              >
                {day}
              </button>
            )
          })}
        </div>

        <p className="mt-4 text-xs text-stone">
          Dates shown in {BOOKING_TIME_ZONE}; past dates are unavailable.
        </p>
      </div>
    </div>
  )
}
