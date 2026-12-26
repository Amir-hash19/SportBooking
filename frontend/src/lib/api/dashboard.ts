import { apiRequest } from './client'

export type BookingStatus =
  | 'pending'
  | 'confirmed'
  | 'cancelled'
  | 'expired'

export type PaymentStatus = 'pending' | 'success' | 'failed'

export type NextUpcomingBooking = {
  id: number
  pitch: number
  pitch_name: string
  venue_name: string
  venue_address: string | null
  venue_image_url: string | null
  sport_type: string
  booking_date: string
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

export type DashboardStats = {
  total_bookings: number
  pending_bookings: number
  confirmed_bookings: number
  cancelled_bookings: number
  expired_bookings: number
  upcoming_bookings: number
  next_upcoming_booking: NextUpcomingBooking | null
  total_paid: string
  unread_notifications_count: number
}

/** GET /api/v1/user/dashboard/stats/ — authenticated, user-scoped statistics. */
export function getDashboardStats(signal?: AbortSignal): Promise<DashboardStats> {
  return apiRequest<DashboardStats>('/user/dashboard/stats/', { signal })
}
