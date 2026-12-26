import { apiRequest } from './client'
import type { BookingDate } from '../date/bookingDate'

/** One candidate slot on a pitch's schedule, in the backend timezone (UTC). */
export type AvailableSlot = {
  start: string
  end: string
  is_available: boolean
}

/** Exact response of GET /api/v1/pitches/<pitch_id>/slots/. */
export type PitchAvailability = {
  pitch_id: number
  date: BookingDate
  slot_minutes: number
  slots: AvailableSlot[]
}

/** Matches the `slot` bounds enforced by PitchAvailableSlotsAPIView. */
export const MIN_SLOT_MINUTES = 1
export const MAX_SLOT_MINUTES = 480
export const DEFAULT_SLOT_MINUTES = 60

type AvailabilityOptions = {
  /** Slot duration in minutes; omitted uses the backend default of 60. */
  slot?: number
  signal?: AbortSignal
}

/**
 * GET /api/v1/pitches/<pitch_id>/slots/?date=YYYY-MM-DD[&slot=<minutes>]
 *
 * Authenticated (IsAuthenticated). Past dates return 200 with `slots: []`;
 * past slots on the current date are omitted. No pagination.
 */
export function getPitchAvailability(
  pitchId: number,
  date: BookingDate,
  options: AvailabilityOptions = {},
): Promise<PitchAvailability> {
  const params = new URLSearchParams({ date })
  if (options.slot !== undefined) params.set('slot', String(options.slot))

  return apiRequest<PitchAvailability>(
    `/pitches/${pitchId}/slots/?${params.toString()}`,
    { signal: options.signal },
  )
}
