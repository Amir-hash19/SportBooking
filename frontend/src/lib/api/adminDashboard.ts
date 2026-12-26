import { apiRequest } from './client'

export type AdminDashboardUsers = {
  total_users: number
  active_users: number
  inactive_users: number
  venue_managers: number
  super_admins: number
}

export type AdminDashboardManagerApplications = {
  total_applications: number
  pending_applications: number
  approved_applications: number
  rejected_applications: number
}

export type AdminDashboardVenues = {
  total_venues: number
  active_venues: number
  inactive_venues: number
  verified_venues: number
  unverified_venues: number
}

export type AdminDashboardPitches = {
  total_pitches: number
  active_pitches: number
  inactive_pitches: number
}

export type AdminDashboardBookings = {
  total_bookings: number
  pending_bookings: number
  confirmed_bookings: number
  cancelled_bookings: number
  expired_bookings: number
}

export type AdminDashboardTimeStats = {
  users_registered_today: number
  users_registered_last_7_days: number
  users_registered_last_30_days: number
  bookings_created_today: number
  bookings_created_last_7_days: number
  bookings_created_last_30_days: number
}

export type AdminDashboardTrendPoint = {
  date: string
  count: number
}

export type AdminDashboardBookingTrends = {
  last_7_days: AdminDashboardTrendPoint[]
  last_30_days: AdminDashboardTrendPoint[]
}

export type AdminDashboardPayments = {
  successful_payment_records: number
  failed_payment_records: number
  pending_payment_records: number
  mock_paid_amount_total: string
  verified_revenue: string | null
  refunded_amount_total: string | null
  refunds_supported: boolean
  is_provider_verified: boolean
  data_source: string
}

export type AdminDashboardStats = {
  users: AdminDashboardUsers
  manager_applications: AdminDashboardManagerApplications
  venues: AdminDashboardVenues
  pitches: AdminDashboardPitches
  bookings: AdminDashboardBookings
  time_based: AdminDashboardTimeStats
  booking_trends: AdminDashboardBookingTrends
  payments: AdminDashboardPayments
}

/** GET /api/v1/admin/dashboard/stats/ — SuperAdmin-only aggregate overview. */
export function getAdminDashboardStats(
  signal?: AbortSignal,
): Promise<AdminDashboardStats> {
  return apiRequest<AdminDashboardStats>('/admin/dashboard/stats/', { signal })
}
