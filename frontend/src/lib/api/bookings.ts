import { apiRequest } from './client'
import type { BookingDate } from '../date/bookingDate'

export type BookingStatus = 'pending' | 'confirmed' | 'cancelled' | 'expired'
export type PaymentStatus = 'pending' | 'success' | 'failed'

/**
 * Exact fields of BookingDetailSerializer, returned by booking creation,
 * retrieval and cancellation. Times and dates are wall-clock values in the
 * backend timezone (UTC); amounts are backend-computed decimal strings.
 */
export type BookingDetail = {
  id: number
  pitch: number
  pitch_name: string
  venue_name: string
  venue_address: string | null
  venue_image_url: string | null
  sport_type: string
  booking_date: BookingDate
  start_time: string
  end_time: string
  duration_minutes: number
  total_price: string
  status: BookingStatus
  payment_status: PaymentStatus | null
  payment_amount: string | null
  tracking_code: string
  expires_at: string
  created_at: string
}

/** Exact request body accepted by BookingCreateSerializer. */
export type BookingCreatePayload = {
  pitch: number
  booking_date: BookingDate
  start_time: string
  end_time: string
}

/**
 * POST /api/v1/bookings/ — authenticated (IsAuthenticated).
 * Returns 201 with a pending BookingDetail; 400 on validation errors,
 * 409 on booking conflicts or an existing pending booking, 401 if unauthenticated.
 */
export function createBooking(
  payload: BookingCreatePayload,
): Promise<BookingDetail> {
  return apiRequest<BookingDetail>('/bookings/', {
    method: 'POST',
    body: payload,
  })
}

/** GET /api/v1/bookings/{id}/ — authenticated, owner-only. */
export function getBookingDetail(
  id: number,
  signal?: AbortSignal,
): Promise<BookingDetail> {
  return apiRequest<BookingDetail>(`/bookings/${id}/`, { signal })
}
