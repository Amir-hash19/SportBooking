import { apiRequest } from './client'

export type UserProfile = {
  avatar: string | null
  birth_date: string | null
  address: string | null
  gender: '' | '1' | '2'
  gender_display: string
  is_complete: boolean
  second_number: string | null
  sport_fame: string | null
  medical_fame: string | null
  updated_at: string
}

export type UserMe = {
  id: number
  name: string
  last_name: string
  full_name: string
  phone_number: string
  email: string
  is_complex_manager: boolean
  is_super_admin: boolean
  date_created: string
  profile: UserProfile
}

export type ProfilePatch = {
  name?: string
  last_name?: string
  phone_number?: string
  email?: string
  profile?: {
    birth_date?: string | null
    address?: string | null
    gender?: '1' | '2'
    second_number?: string | null
    sport_fame?: string | null
    medical_fame?: string | null
  }
}

export type ChangePasswordPayload = {
  old_password: string
  new_password: string
  confirm_password: string
}

/** GET /api/v1/user/me/ */
export function getMyProfile(signal?: AbortSignal): Promise<UserMe> {
  return apiRequest<UserMe>('/user/me/', { signal })
}

/** PATCH /api/v1/user/update/ — JSON fields only. */
export function updateMyProfile(data: ProfilePatch): Promise<UserMe> {
  return apiRequest<UserMe>('/user/update/', { method: 'PATCH', body: data })
}

/** PATCH /api/v1/user/update/ — avatar as top-level multipart field. */
export function uploadMyAvatar(file: File): Promise<UserMe> {
  const body = new FormData()
  body.append('avatar', file)
  return apiRequest<UserMe>('/user/update/', { method: 'PATCH', body })
}

/** POST /api/v1/user/password/change/ */
export function changePassword(data: ChangePasswordPayload): Promise<{ detail: string }> {
  return apiRequest<{ detail: string }>('/user/password/change/', {
    method: 'POST',
    body: data,
  })
}
