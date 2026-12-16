import { apiRequest } from './client'
import type { NextUpcomingBooking } from './dashboard'

export type BookingDetail = NextUpcomingBooking

/** GET /api/v1/bookings/{id}/ — authenticated, owner-only. */
export function getBookingDetail(id: number, signal?: AbortSignal): Promise<BookingDetail> {
  return apiRequest<BookingDetail>(`/bookings/${id}/`, { signal })
}
