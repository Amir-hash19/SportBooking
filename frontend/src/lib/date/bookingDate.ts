/**
 * Calendar-date helpers for the booking timezone.
 *
 * Backend contract (backend/settings.py): TIME_ZONE = "UTC", USE_TZ = True.
 * The `date` query parameter and slot `start`/`end` values are wall-clock
 * values interpreted in that project timezone, never the browser's timezone.
 * Date-only values therefore stay as `YYYY-MM-DD` strings and all arithmetic
 * uses UTC calendar fields, so a browser in any timezone displays the same
 * booking date.
 */
export type BookingDate = string

/** Mirrors `backend.settings.TIME_ZONE` (fixed UTC, no DST transitions). */
export const BOOKING_TIME_ZONE = 'UTC'

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

export type DateParts = {
  year: number
  month: number
  day: number
}

export function parseBookingDate(value: string): DateParts | null {
  const match = DATE_PATTERN.exec(value)
  if (!match) return null

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const utc = new Date(Date.UTC(year, month - 1, day))

  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return null
  }

  return { year, month, day }
}

export function isValidBookingDate(value: string): value is BookingDate {
  return parseBookingDate(value) !== null
}

function toUtcDate(date: BookingDate): Date {
  const parts = parseBookingDate(date)
  if (!parts) throw new Error(`Invalid booking date: ${date}`)
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day))
}

function fromUtcDate(date: Date): BookingDate {
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    String(date.getUTCDate()).padStart(2, '0'),
  ].join('-')
}

/** Today's date in the backend timezone, independent of the browser timezone. */
export function todayInBookingTimeZone(now: Date = new Date()): BookingDate {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: BOOKING_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)

  const part = (type: string) =>
    parts.find((entry) => entry.type === type)?.value ?? ''

  return `${part('year')}-${part('month')}-${part('day')}`
}

/** Add whole calendar days using UTC fields, avoiding local-time DST shifts. */
export function addBookingDays(date: BookingDate, days: number): BookingDate {
  const utc = toUtcDate(date)
  utc.setUTCDate(utc.getUTCDate() + days)
  return fromUtcDate(utc)
}

/** `YYYY-MM-DD` strings sort chronologically. */
export function compareBookingDates(a: BookingDate, b: BookingDate): number {
  return a < b ? -1 : a > b ? 1 : 0
}

/** Localized date label anchored to the booking timezone. */
export function formatBookingDate(
  date: BookingDate,
  style: 'long' | 'short' = 'long',
): string {
  return new Intl.DateTimeFormat(undefined, {
    timeZone: BOOKING_TIME_ZONE,
    weekday: style === 'long' ? 'long' : 'short',
    day: 'numeric',
    month: style === 'long' ? 'long' : 'short',
    year: 'numeric',
  }).format(toUtcDate(date))
}

/** Localized month heading, e.g. "December 2026". */
export function formatBookingMonth(year: number, month: number): string {
  return new Intl.DateTimeFormat(undefined, {
    timeZone: BOOKING_TIME_ZONE,
    month: 'long',
    year: 'numeric',
  }).format(new Date(Date.UTC(year, month - 1, 1)))
}

/** Monday-first weekday labels, matching backend `DAY_MAP`. */
export function weekdayLabels(): string[] {
  const formatter = new Intl.DateTimeFormat(undefined, {
    timeZone: BOOKING_TIME_ZONE,
    weekday: 'short',
  })
  // 2024-01-01 is a Monday.
  return Array.from({ length: 7 }, (_, index) =>
    formatter.format(new Date(Date.UTC(2024, 0, 1 + index))),
  )
}

export type CalendarDay = {
  date: BookingDate
  day: number
}

/** Monday-first calendar grid for a month. */
export function getMonthCalendar(
  year: number,
  month: number,
): { days: CalendarDay[]; leadingBlanks: number } {
  const first = new Date(Date.UTC(year, month - 1, 1))
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const leadingBlanks = (first.getUTCDay() + 6) % 7

  const days = Array.from({ length: daysInMonth }, (_, index) => ({
    date: `${year}-${String(month).padStart(2, '0')}-${String(index + 1).padStart(2, '0')}`,
    day: index + 1,
  }))

  return { days, leadingBlanks }
}

export function shiftBookingMonth(
  year: number,
  month: number,
  delta: number,
): { year: number; month: number } {
  const shifted = new Date(Date.UTC(year, month - 1 + delta, 1))
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
  }
}
