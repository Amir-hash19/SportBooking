import { apiRequest } from './client'
import type { UserProfile } from './profile'

export type AdminUser = {
  id: number
  name: string
  last_name: string
  full_name: string
  phone_number: string
  email: string | null
  is_active: boolean
  is_complex_manager: boolean
  is_super_admin: boolean
  is_staff: boolean
  groups: string[]
  date_created: string
  updated_at: string
  profile: UserProfile | null
}

export type PaginatedAdminUsers = {
  count: number
  next: string | null
  previous: string | null
  results: AdminUser[]
}

export type AdminUserListFilters = {
  page?: number
  search?: string
  is_active?: boolean
  is_complex_manager?: boolean
  is_staff?: boolean
}

export type AdminUserStatusPayload = {
  is_active: boolean
}

export type AdminUserStatusResponse = {
  message: string
  user_id: number
  is_active: boolean
}

export type PromoteSuperAdminPayload = {
  phone_number: string
}

export type PromoteSuperAdminResponse = {
  message: string
  user_email: string | null
  phone_number: string
}

export type RemoveSuperAdminPayload = {
  phone_number: string
}

export type RemoveSuperAdminResponse = {
  message: string
  phone_number: string
}

/** GET /api/v1/user/list/ — SuperAdmin-only paginated user list. */
export function listAdminUsers(
  { page, search, is_active, is_complex_manager, is_staff }: AdminUserListFilters = {},
  signal?: AbortSignal,
): Promise<PaginatedAdminUsers> {
  const params = new URLSearchParams()
  if (page && page > 1) params.set('page', String(page))
  if (search?.trim()) params.set('search', search.trim())
  if (typeof is_active === 'boolean') params.set('is_active', String(is_active))
  if (typeof is_complex_manager === 'boolean') {
    params.set('is_complex_manager', String(is_complex_manager))
  }
  if (typeof is_staff === 'boolean') params.set('is_staff', String(is_staff))

  const query = params.toString()
  return apiRequest<PaginatedAdminUsers>(
    `/user/list/${query ? `?${query}` : ''}`,
    { signal },
  )
}

/** GET /api/v1/admin/users/<id>/ — SuperAdmin-only user detail. */
export function getAdminUser(
  id: number,
  signal?: AbortSignal,
): Promise<AdminUser> {
  return apiRequest<AdminUser>(`/admin/users/${id}/`, { signal })
}

/** PATCH /api/v1/admin/users/<id>/status/ — activate/deactivate a user. */
export function updateAdminUserStatus(
  id: number,
  payload: AdminUserStatusPayload,
): Promise<AdminUserStatusResponse> {
  return apiRequest<AdminUserStatusResponse>(`/admin/users/${id}/status/`, {
    method: 'PATCH',
    body: payload,
  })
}

/** POST /api/v1/users/super-admin/promotions/ — promote by phone number. */
export function promoteSuperAdmin(
  payload: PromoteSuperAdminPayload,
): Promise<PromoteSuperAdminResponse> {
  return apiRequest<PromoteSuperAdminResponse>('/users/super-admin/promotions/', {
    method: 'POST',
    body: payload,
  })
}

/** POST /api/v1/admin/remove-user/ — remove SuperAdmin by phone number. */
export function removeSuperAdmin(
  payload: RemoveSuperAdminPayload,
): Promise<RemoveSuperAdminResponse> {
  return apiRequest<RemoveSuperAdminResponse>('/admin/remove-user/', {
    method: 'POST',
    body: payload,
  })
}
