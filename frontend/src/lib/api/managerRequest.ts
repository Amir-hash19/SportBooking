import { apiRequest } from './client'

export type ManagerRequestResponse = {
  message: string
  request_id: number
  status: 'pending' | 'approved' | 'rejected'
}

/** POST /api/v1/manager-request/ — body-less, authenticated application. */
export function submitManagerRequest(): Promise<ManagerRequestResponse> {
  return apiRequest<ManagerRequestResponse>('/manager-request/', { method: 'POST' })
}
