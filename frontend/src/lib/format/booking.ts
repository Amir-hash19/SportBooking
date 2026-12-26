import { BOOKING_TIME_ZONE } from '../date/bookingDate'

/**
 * Group digits in a backend decimal string without converting to a float.
 * Booking and payment amounts are always authoritative strings from the API.
 */
export function formatBookingAmount(value: string): string {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value.trim())
  if (!match) return value

  const [, sign, whole, fraction] = match
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${sign}${grouped}${fraction ? `.${fraction}` : ''}`
}

/** Render backend HH:MM / HH:MM:SS wall-clock times without timezone conversion. */
export function formatBackendTime(value: string): string {
  return value.slice(0, 5)
}

/** Render a backend ISO timestamp as a booking-timezone wall-clock label. */
export function formatBackendDateTime(value: string): string {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(value)
  return match ? `${match[1]} ${match[2]} ${BOOKING_TIME_ZONE}` : value
}
