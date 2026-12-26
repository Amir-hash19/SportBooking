import type { PaginatedAdminResponse } from './adminVenues'
import { apiRequest } from './client'

export type BookingStatus = 'pending' | 'confirmed' | 'cancelled' | 'expired'
export type PaymentStatus = 'pending' | 'success' | 'failed'

export type AdminBooking = {
  id: number
  user_id: number
  user_name: string
  user_last_name: string
  user_phone: string
  user_email: string | null
  pitch_id: number
  pitch_name: string
  venue_id: number
  venue_name: string
  booking_date: string
  start_time: string
  end_time: string
  status: BookingStatus
  total_price: string
  payment_status: PaymentStatus | null
  payment_amount: string | null
  created_at: string
  updated_at: string
}

export type AdminBookingDetail = AdminBooking & {
  venue_address: string
  venue_manager_id: number
  venue_manager_name: string
  sport_type: string
  surface_type: string
  expires_at: string
  duration_minutes: number
}

export type AdminBookingListFilters = {
  page?: number
  page_size?: number
  search?: string
  status?: BookingStatus
  payment_status?: PaymentStatus
  user?: number
  venue?: number
  pitch?: number
  booking_date?: string
  booking_date_from?: string
  booking_date_to?: string
  ordering?: string
}

export type AdminBookingStatusPayload = {
  status: BookingStatus
}

export type AdminBookingStatusResponse = {
  message: string
  booking_id: number
  previous_status: BookingStatus
  status: BookingStatus
}

function buildQuery(filters: Record<string, string | number | undefined>) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === '') continue
    params.set(key, String(value))
  }
  const query = params.toString()
  return query ? `?${query}` : ''
}

/** GET /api/v1/admin/bookings/ — SuperAdmin-only paginated global booking list. */
export function listAdminBookings(
  filters: AdminBookingListFilters = {},
  signal?: AbortSignal,
): Promise<PaginatedAdminResponse<AdminBooking>> {
  const query = buildQuery({
    page: filters.page && filters.page > 1 ? filters.page : undefined,
    page_size: filters.page_size,
    search: filters.search?.trim(),
    status: filters.status,
    payment_status: filters.payment_status,
    user: filters.user,
    venue: filters.venue,
    pitch: filters.pitch,
    booking_date: filters.booking_date,
    booking_date_from: filters.booking_date_from,
    booking_date_to: filters.booking_date_to,
    ordering: filters.ordering,
  })
  return apiRequest<PaginatedAdminResponse<AdminBooking>>(
    `/admin/bookings/${query}`,
    { signal },
  )
}

/** GET /api/v1/admin/bookings/<pk>/ — SuperAdmin-only booking detail. */
export function getAdminBooking(
  id: number,
  signal?: AbortSignal,
): Promise<AdminBookingDetail> {
  return apiRequest<AdminBookingDetail>(`/admin/bookings/${id}/`, { signal })
}

/** PATCH /api/v1/admin/bookings/<pk>/status/ — narrow lifecycle transitions only. */
export function updateAdminBookingStatus(
  id: number,
  payload: AdminBookingStatusPayload,
): Promise<AdminBookingStatusResponse> {
  return apiRequest<AdminBookingStatusResponse>(`/admin/bookings/${id}/status/`, {
    method: 'PATCH',
    body: payload,
  })
}
