import { apiRequest } from './client'

/** Customer-facing venue representation (ListVenueSerializer / CustomerVenueSerializer). */
export type CustomerVenue = {
  id: number
  slug: string
  venue_name: string
  description: string
  address: string
  facilities: string
  rules: string
  cancellation_policy: string
  created_at: string
  cover_image_url: string | null
}

export type PitchSchedule = {
  day_of_week: string
  start_time: string
  end_time: string
}

/** Customer-facing pitch list item (CustomerPitchListSerializer). */
export type CustomerPitch = {
  id: number
  venue_id: number
  venue_name: string
  venue_address: string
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
  image_url: string | null
}

/** Customer-facing pitch detail (PitchRetrieveSerializer). */
export type CustomerPitchDetail = {
  id: number
  pitch_name: string
  sport_type: string
  price_per_hour: string
  weekend_price: string | null
  surface_type: string
  capacity: number
  has_lighting: boolean
  has_changing_room: boolean
  has_parking: boolean
  has_cafeteria: boolean
  image_url: string | null
  schedules: PitchSchedule[]
  updated_at: string
  venue_id: number
  venue_name: string
  venue_address: string
}

export type PaginatedResponse<T> = {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

/**
 * ListVenueView uses VenuePagination with DjangoFilterBackend (no filterset),
 * a SearchFilter without search_fields, and an OrderingFilter without
 * ordering_fields. Only `page` and `page_size` (max 40) are supported.
 */
export type VenueDiscoveryFilters = {
  page?: number
  page_size?: number
}

/** PitchListView filters (Pitchfilter), search, ordering, and VenuePagination. */
export type PitchDiscoveryFilters = {
  page?: number
  page_size?: number
  venue?: number
  sport_type?: string
  surface_type?: string
  has_lighting?: boolean
  has_changing_room?: boolean
  has_parking?: boolean
  has_cafeteria?: boolean
  min_price?: number
  max_price?: number
  search?: string
  ordering?: string
}

type QueryValue = string | number | boolean | undefined

function buildQuery(filters: Record<string, QueryValue>): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === '') continue
    params.set(key, String(value))
  }
  const query = params.toString()
  return query ? `?${query}` : ''
}

/** GET /api/v1/venues/ — authenticated, paginated customer venue list. */
export function listVenues(
  filters: VenueDiscoveryFilters = {},
  signal?: AbortSignal,
): Promise<PaginatedResponse<CustomerVenue>> {
  const query = buildQuery({
    page: filters.page && filters.page > 1 ? filters.page : undefined,
    page_size: filters.page_size,
  })
  return apiRequest<PaginatedResponse<CustomerVenue>>(`/venues/${query}`, { signal })
}

/** GET /api/v1/venues/<pk>/ — authenticated customer venue detail. */
export function getVenue(
  id: number,
  signal?: AbortSignal,
): Promise<CustomerVenue> {
  return apiRequest<CustomerVenue>(`/venues/${id}/`, { signal })
}

/** GET /api/v1/pitchs/list/ — public, paginated customer pitch list. */
export function listPitches(
  filters: PitchDiscoveryFilters = {},
  signal?: AbortSignal,
): Promise<PaginatedResponse<CustomerPitch>> {
  const query = buildQuery({
    page: filters.page && filters.page > 1 ? filters.page : undefined,
    page_size: filters.page_size,
    venue: filters.venue,
    sport_type: filters.sport_type?.trim(),
    surface_type: filters.surface_type?.trim(),
    has_lighting: filters.has_lighting,
    has_changing_room: filters.has_changing_room,
    has_parking: filters.has_parking,
    has_cafeteria: filters.has_cafeteria,
    min_price: filters.min_price,
    max_price: filters.max_price,
    search: filters.search?.trim(),
    ordering: filters.ordering,
  })
  return apiRequest<PaginatedResponse<CustomerPitch>>(`/pitchs/list/${query}`, {
    auth: false,
    signal,
  })
}

/** GET /api/v1/pitch/<pk>/ — public customer pitch detail. */
export function getPitch(
  id: number,
  signal?: AbortSignal,
): Promise<CustomerPitchDetail> {
  return apiRequest<CustomerPitchDetail>(`/pitch/${id}/`, {
    auth: false,
    signal,
  })
}
