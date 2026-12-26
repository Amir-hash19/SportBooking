import { apiRequest } from './client'

export type AdminVenuePitchSummary = {
  id: number
  pitch_name: string
  sport_type: string
  is_active: boolean
}

export type AdminVenue = {
  id: number
  slug: string
  venue_name: string
  description: string
  address: string
  phone: string
  facilities: string
  rules: string
  cancellation_policy: string
  is_active: boolean
  is_verified: boolean
  created_at: string
  updated_at: string
  manager_id: number
  manager_name: string
  manager_last_name: string
  manager_phone: string
  manager_email: string | null
}

export type AdminVenueDetail = AdminVenue & {
  pitches: AdminVenuePitchSummary[]
}

export type AdminPitchSchedule = {
  day_of_week: string
  start_time: string
  end_time: string
}

export type AdminPitch = {
  id: number
  venue_id: number
  venue_name: string
  venue_is_active: boolean
  venue_is_verified: boolean
  owner_id: number
  owner_name: string
  owner_last_name: string
  owner_phone: string
  owner_email: string | null
  pitch_name: string
  sport_type: string
  surface_type: string
  capacity: number
  price_per_hour: string
  weekend_price: string | null
  has_lighting: boolean
  has_changing_room: boolean
  has_parking: boolean
  has_cafeteria: boolean
  is_active: boolean
  created_at: string
  updated_at: string
}

export type AdminPitchDetail = AdminPitch & {
  schedules: AdminPitchSchedule[]
}

export type PaginatedAdminResponse<T> = {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

export type AdminVenueListFilters = {
  page?: number
  page_size?: number
  search?: string
  is_active?: boolean
  is_verified?: boolean
  created_from?: string
  created_to?: string
  ordering?: string
}

export type AdminPitchListFilters = {
  page?: number
  page_size?: number
  search?: string
  is_active?: boolean
  venue?: number
  sport_type?: string
  surface_type?: string
  has_lighting?: boolean
  has_changing_room?: boolean
  has_parking?: boolean
  has_cafeteria?: boolean
  min_price?: number
  max_price?: number
  ordering?: string
}

export type AdminVenueStatusPayload = {
  is_active?: boolean
  is_verified?: boolean
}

export type AdminVenueStatusResponse = {
  message: string
  venue_id: number
  is_active: boolean
  is_verified: boolean
}

export type AdminPitchStatusPayload = {
  is_active: boolean
}

export type AdminPitchStatusResponse = {
  message: string
  pitch_id: number
  is_active: boolean
}

function buildQuery(filters: Record<string, string | number | boolean | undefined>) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === '') continue
    params.set(key, String(value))
  }
  const query = params.toString()
  return query ? `?${query}` : ''
}

/** GET /api/v1/admin/venues/ — SuperAdmin-only paginated venue list. */
export function listAdminVenues(
  filters: AdminVenueListFilters = {},
  signal?: AbortSignal,
): Promise<PaginatedAdminResponse<AdminVenue>> {
  const query = buildQuery({
    page: filters.page && filters.page > 1 ? filters.page : undefined,
    page_size: filters.page_size,
    search: filters.search?.trim(),
    is_active: filters.is_active,
    is_verified: filters.is_verified,
    created_from: filters.created_from,
    created_to: filters.created_to,
    ordering: filters.ordering,
  })
  return apiRequest<PaginatedAdminResponse<AdminVenue>>(
    `/admin/venues/${query}`,
    { signal },
  )
}

/** GET /api/v1/admin/venues/<pk>/ — SuperAdmin-only venue detail with pitches. */
export function getAdminVenue(
  id: number,
  signal?: AbortSignal,
): Promise<AdminVenueDetail> {
  return apiRequest<AdminVenueDetail>(`/admin/venues/${id}/`, { signal })
}

/** PATCH /api/v1/admin/venues/<pk>/status/ — activation/verification status. */
export function updateAdminVenueStatus(
  id: number,
  payload: AdminVenueStatusPayload,
): Promise<AdminVenueStatusResponse> {
  return apiRequest<AdminVenueStatusResponse>(`/admin/venues/${id}/status/`, {
    method: 'PATCH',
    body: payload,
  })
}

/** GET /api/v1/admin/pitches/ — SuperAdmin-only paginated pitch list. */
export function listAdminPitches(
  filters: AdminPitchListFilters = {},
  signal?: AbortSignal,
): Promise<PaginatedAdminResponse<AdminPitch>> {
  const query = buildQuery({
    page: filters.page && filters.page > 1 ? filters.page : undefined,
    page_size: filters.page_size,
    search: filters.search?.trim(),
    is_active: filters.is_active,
    venue: filters.venue,
    sport_type: filters.sport_type?.trim(),
    surface_type: filters.surface_type?.trim(),
    has_lighting: filters.has_lighting,
    has_changing_room: filters.has_changing_room,
    has_parking: filters.has_parking,
    has_cafeteria: filters.has_cafeteria,
    min_price: filters.min_price,
    max_price: filters.max_price,
    ordering: filters.ordering,
  })
  return apiRequest<PaginatedAdminResponse<AdminPitch>>(
    `/admin/pitches/${query}`,
    { signal },
  )
}

/** GET /api/v1/admin/pitches/<pk>/ — SuperAdmin-only pitch detail with schedules. */
export function getAdminPitch(
  id: number,
  signal?: AbortSignal,
): Promise<AdminPitchDetail> {
  return apiRequest<AdminPitchDetail>(`/admin/pitches/${id}/`, { signal })
}

/** PATCH /api/v1/admin/pitches/<pk>/status/ — activation status. */
export function updateAdminPitchStatus(
  id: number,
  payload: AdminPitchStatusPayload,
): Promise<AdminPitchStatusResponse> {
  return apiRequest<AdminPitchStatusResponse>(`/admin/pitches/${id}/status/`, {
    method: 'PATCH',
    body: payload,
  })
}
