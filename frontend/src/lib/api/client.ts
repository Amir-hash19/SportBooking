import {
  clearSession,
  getAccessToken,
  getRefreshToken,
  saveSession,
} from '../auth/tokenStorage'

const DEFAULT_API_BASE_URL = 'http://127.0.0.1:8000/api/v1'
const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL?.trim() || DEFAULT_API_BASE_URL
).replace(/\/+$/, '')

/** Dispatched when the refresh token is rejected and the session is dropped. */
export const AUTH_EXPIRED_EVENT = 'sportbooking:auth-expired'

const NETWORK_ERROR_MESSAGE =
  "We couldn't reach the SportBooking server. Check your connection and try again."

type ApiErrorOptions = {
  status: number
  code?: string
  fieldErrors?: Record<string, string[]>
}

export class ApiError extends Error {
  readonly status: number
  readonly code?: string
  readonly fieldErrors: Record<string, string[]>

  constructor(message: string, options: ApiErrorOptions) {
    super(message)
    this.name = 'ApiError'
    this.status = options.status
    this.code = options.code
    this.fieldErrors = options.fieldErrors ?? {}
  }
}

type ApiRequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  /** Set to false for public endpoints such as login and signup. */
  auth?: boolean
  signal?: AbortSignal
  headers?: HeadersInit
}

type RefreshResponse = {
  access: string
  refresh: string
}

function flattenMessages(value: unknown): string[] {
  if (typeof value === 'string') {
    const message = value.trim()
    return message ? [message] : []
  }

  if (Array.isArray(value)) {
    return value.flatMap(flattenMessages)
  }

  if (value && typeof value === 'object') {
    return Object.values(value).flatMap(flattenMessages)
  }

  return []
}

/**
 * Backend errors are not uniform:
 * - signup/login wrap DRF errors in `errors`
 * - logout/change-password use `detail`
 * - refresh uses `detail` + `code`
 */
function extractFieldErrors(payload: unknown): Record<string, string[]> {
  if (Array.isArray(payload)) {
    const messages = flattenMessages(payload)
    return messages.length ? { non_field_errors: messages } : {}
  }

  if (!payload || typeof payload !== 'object') {
    return {}
  }

  const body = payload as Record<string, unknown>
  const wrappedErrors = body.errors
  const source =
    wrappedErrors &&
    typeof wrappedErrors === 'object' &&
    !Array.isArray(wrappedErrors)
      ? (wrappedErrors as Record<string, unknown>)
      : body

  const fieldErrors: Record<string, string[]> = {}

  for (const [key, value] of Object.entries(source)) {
    if (
      key === 'success' ||
      key === 'message' ||
      key === 'detail' ||
      key === 'code'
    ) {
      continue
    }

    const messages = flattenMessages(value)
    if (messages.length) fieldErrors[key] = messages
  }

  return fieldErrors
}

function getErrorCode(payload: unknown): string | undefined {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return undefined
  }

  const code = (payload as Record<string, unknown>).code
  return typeof code === 'string' ? code : undefined
}

function defaultMessageForStatus(status: number): string {
  if (status === 400) return 'Please check the information you entered and try again.'
  if (status === 401) return 'Your session has expired. Please log in again.'
  if (status === 403) return "You don't have permission to do that."
  if (status === 404) return "We couldn't find what you were looking for."
  if (status === 409) return 'That account already exists. Try logging in instead.'
  if (status === 429) return 'Too many attempts. Please wait a moment and try again.'
  if (status >= 500) return 'Something went wrong on our side. Please try again.'
  return 'The request could not be completed. Please try again.'
}

function getErrorMessage(payload: unknown, status: number): string {
  if (status === 401) {
    return 'Your session has expired. Please log in again.'
  }

  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    const body = payload as Record<string, unknown>
    const fieldErrors = extractFieldErrors(payload)
    const nonFieldError = fieldErrors.non_field_errors?.[0]
    if (nonFieldError) return nonFieldError

    if (typeof body.detail === 'string' && body.detail.trim()) {
      return body.detail
    }

    const fieldMessage = Object.values(fieldErrors).flat()[0]
    if (fieldMessage) return fieldMessage

    if (typeof body.message === 'string' && body.message.trim()) {
      return body.message
    }
  }

  if (Array.isArray(payload)) {
    const message = flattenMessages(payload)[0]
    if (message) return message
  }

  return defaultMessageForStatus(status)
}

async function readResponsePayload(response: Response): Promise<unknown> {
  if (response.status === 204 || response.status === 205) return null

  const contentType = response.headers.get('content-type') ?? ''
  if (contentType.includes('application/json')) {
    try {
      return await response.json()
    } catch {
      return null
    }
  }

  try {
    const text = await response.text()
    return text || null
  } catch {
    return null
  }
}

async function parseResponse<T>(response: Response): Promise<T> {
  const payload = await readResponsePayload(response)

  if (!response.ok) {
    throw new ApiError(getErrorMessage(payload, response.status), {
      status: response.status,
      code: getErrorCode(payload),
      fieldErrors: extractFieldErrors(payload),
    })
  }

  return payload as T
}

function expireSession(): void {
  const hadSession = clearSession()
  if (hadSession && typeof window !== 'undefined') {
    window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT))
  }
}

let refreshPromise: Promise<string> | null = null

/**
 * Single-flight refresh. Every caller that hits a 401 while a refresh is in
 * progress waits on the same promise, so the rotating refresh token is only
 * consumed once.
 */
function refreshAccessToken(): Promise<string> {
  if (refreshPromise) return refreshPromise

  const refresh = getRefreshToken()
  if (!refresh) {
    expireSession()
    return Promise.reject(
      new ApiError('Your session has expired. Please log in again.', {
        status: 401,
        code: 'session_expired',
      }),
    )
  }

  const promise = (async (): Promise<string> => {
    let response: Response

    try {
      response = await fetch(`${API_BASE_URL}/token/`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ refresh }),
      })
    } catch {
      // Keep the session: a network failure is not proof that the token is bad.
      throw new ApiError(NETWORK_ERROR_MESSAGE, {
        status: 0,
        code: 'network_error',
      })
    }

    if (!response.ok) {
      const payload = await readResponsePayload(response)
      if (response.status === 401 || response.status === 403) {
        expireSession()
        throw new ApiError('Your session has expired. Please log in again.', {
          status: 401,
          code: 'session_expired',
        })
      }

      throw new ApiError(getErrorMessage(payload, response.status), {
        status: response.status,
        code: getErrorCode(payload),
        fieldErrors: extractFieldErrors(payload),
      })
    }

    let payload: unknown
    try {
      payload = await response.json()
    } catch {
      payload = null
    }

    const tokens = payload as Partial<RefreshResponse> | null
    if (
      !tokens ||
      typeof tokens.access !== 'string' ||
      typeof tokens.refresh !== 'string'
    ) {
      expireSession()
      throw new ApiError(
        'The server returned an unexpected response. Please log in again.',
        { status: 401, code: 'invalid_refresh_response' },
      )
    }

    // Refresh rotation is enabled server-side; both tokens must be replaced.
    saveSession({ access: tokens.access, refresh: tokens.refresh })
    return tokens.access
  })()

  refreshPromise = promise
  promise.then(
    () => {
      if (refreshPromise === promise) refreshPromise = null
    },
    () => {
      if (refreshPromise === promise) refreshPromise = null
    },
  )

  return promise
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  return performRequest<T>(path, options, true)
}

async function performRequest<T>(
  path: string,
  options: ApiRequestOptions,
  canRetry: boolean,
): Promise<T> {
  const { method = 'GET', body, auth = true, signal, headers } = options

  const accessTokenUsed = auth ? getAccessToken() : null
  const requestHeaders = new Headers(headers)
  requestHeaders.set('Accept', 'application/json')
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData
  if (body !== undefined && !isFormData) {
    requestHeaders.set('Content-Type', 'application/json')
  }
  if (accessTokenUsed) {
    requestHeaders.set('Authorization', `Bearer ${accessTokenUsed}`)
  }

  let response: Response

  try {
    response = await fetch(`${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`, {
      method,
      headers: requestHeaders,
      body:
        body === undefined
          ? undefined
          : isFormData
            ? (body as BodyInit)
            : JSON.stringify(body),
      signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error
    }

    throw new ApiError(NETWORK_ERROR_MESSAGE, {
      status: 0,
      code: 'network_error',
    })
  }

  if (response.status === 401 && auth) {
    if (canRetry) {
      const currentAccessToken = getAccessToken()

      // Another request may have already refreshed while this one was in
      // flight. Retry with the newer token instead of rotating again.
      if (currentAccessToken && currentAccessToken !== accessTokenUsed) {
        return performRequest<T>(path, options, false)
      }

      if (getRefreshToken()) {
        await refreshAccessToken()
        return performRequest<T>(path, options, false)
      }
    }

    expireSession()
  }

  return parseResponse<T>(response)
}
