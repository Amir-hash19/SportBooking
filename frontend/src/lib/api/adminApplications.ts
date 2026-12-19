import { apiRequest } from './client'
import type { UserProfile } from './profile'

export type ManagerApplicationStatus = 'pending' | 'approved' | 'rejected'

/** Mirrors ListUserSerializer, used for the nested applicant on both endpoints. */
export type ManagerApplicationApplicant = {
  id: number
  name: string
  last_name: string
  full_name: string
  phone_number: string
  email: string | null
  is_complex_manager: boolean
  is_super_admin: boolean
  date_created: string
  profile: UserProfile
}

export type ManagerApplicationSummary = {
  id: number
  status: ManagerApplicationStatus
  user: ManagerApplicationApplicant
  review_note: string | null
  reviewed_by: string | null
  reviewed_at: string | null
  created_at: string
}

export type ManagerApplicationDetail = ManagerApplicationSummary & {
  updated_at: string
}

export type PaginatedManagerApplications = {
  count: number
  next: string | null
  previous: string | null
  results: ManagerApplicationSummary[]
}

export type ReviewDecision = Extract<
  ManagerApplicationStatus,
  'approved' | 'rejected'
>

/** Only status and review_note are sent; reviewer and timestamp are server-set. */
export type ReviewApplicationPayload = {
  status: ReviewDecision
  review_note?: string
}

export type ReviewApplicationResponse = {
  message: string
}

type ListFilters = {
  page?: number
  status?: ManagerApplicationStatus
}

/** GET /api/v1/admin/list/requests/ */
export function listManagerApplications(
  { page, status }: ListFilters = {},
  signal?: AbortSignal,
): Promise<PaginatedManagerApplications> {
  const params = new URLSearchParams()
  if (page && page > 1) params.set('page', String(page))
  if (status) params.set('status', status)

  const query = params.toString()
  return apiRequest<PaginatedManagerApplications>(
    `/admin/list/requests/${query ? `?${query}` : ''}`,
    { signal },
  )
}

/** GET /api/v1/admin/requests/<id>/ */
export function getManagerApplication(
  id: number,
  signal?: AbortSignal,
): Promise<ManagerApplicationDetail> {
  return apiRequest<ManagerApplicationDetail>(`/admin/requests/${id}/`, {
    signal,
  })
}

/** PATCH /api/v1/admin/requests/<id>/review/ */
export function reviewManagerApplication(
  id: number,
  payload: ReviewApplicationPayload,
): Promise<ReviewApplicationResponse> {
  return apiRequest<ReviewApplicationResponse>(
    `/admin/requests/${id}/review/`,
    { method: 'PATCH', body: payload },
  )
}
