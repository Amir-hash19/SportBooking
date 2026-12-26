import { apiRequest, ApiError } from '../api/client'
import type {
  AuthTokens,
  AuthUser,
  LoginFormValues,
  SignUpFormValues,
} from '../auth/types'
import { getPhoneCandidates } from '../validation/auth'

export type AuthResult = {
  user: AuthUser
  tokens: AuthTokens
}

type LoginResponse = {
  success: boolean
  message: string
  data: {
    access: string
    refresh: string
    user: AuthUser
  }
}

type SignUpResponse = {
  success: boolean
  message: string
  data: {
    user_id: number
    name: string
    last_name: string
    email: string
    phone_number: string
  }
  tokens: {
    access: string
    refresh: string
    token_type: string
  }
}

type MeResponse = {
  id: number
  name: string
  last_name: string
  phone_number: string
  email: string
  is_super_admin: boolean
  is_complex_manager: boolean
}

function unexpectedResponse(message = 'The server returned an unexpected response.'): ApiError {
  return new ApiError(message, { status: 500, code: 'invalid_response' })
}

function isDeactivatedError(error: ApiError): boolean {
  return Object.values(error.fieldErrors)
    .flat()
    .some((message) => /deactivat/i.test(message))
}

/**
 * The login serializer returns a 400 both for unknown numbers and for wrong
 * passwords. Only the former should be retried in the alternate phone format.
 */
function isUnknownPhoneError(error: ApiError): boolean {
  return Object.values(error.fieldErrors)
    .flat()
    .some((message) => /did not find|does not exist|not found/i.test(message))
}

/**
 * POST /api/v1/user/login/
 *
 * Incorrect credentials are HTTP 400, not 401. The request is attempted in
 * E.164 form first, then in national 09… form, because the backend stores
 * whichever format the account was originally created with.
 */
export async function login(values: LoginFormValues): Promise<AuthResult> {
  const candidates = getPhoneCandidates(values.phone_number)

  if (!candidates.length) {
    throw new ApiError('Enter a valid Iranian mobile number.', {
      status: 400,
      fieldErrors: {
        phone_number: ['Enter a valid Iranian mobile number.'],
      },
    })
  }

  let lastError: ApiError | null = null

  for (const phoneNumber of candidates) {
    try {
      const response = await apiRequestLogin(phoneNumber, values.password)
      const { data } = response

      if (
        !data ||
        typeof data.access !== 'string' ||
        typeof data.refresh !== 'string' ||
        !data.user
      ) {
        throw unexpectedResponse()
      }

      return {
        user: {
          ...data.user,
          is_super_admin: Boolean(data.user.is_super_admin),
          is_complex_manager: Boolean(data.user.is_complex_manager),
        },
        tokens: {
          access: data.access,
          refresh: data.refresh,
        },
      }
    } catch (error) {
      if (!(error instanceof ApiError)) throw error

      // Never mask a deactivated-account message with a generic retry error.
      if (isDeactivatedError(error)) throw error

      // Only a missing account should trigger the alternate phone format;
      // resubmitting a wrong password in another format is pointless.
      if (error.status !== 400 || !isUnknownPhoneError(error)) throw error

      lastError = error
    }
  }

  throw lastError ?? new ApiError('Login failed. Please try again.', { status: 400 })
}

async function apiRequestLogin(
  phoneNumber: string,
  password: string,
): Promise<LoginResponse> {
  return apiRequest<LoginResponse>('/user/login/', {
    method: 'POST',
    auth: false,
    body: {
      phone_number: phoneNumber,
      password,
    },
  })
}

/**
 * POST /api/v1/user/signup/
 *
 * Required serializer fields: name, last_name, phone_number, email, password,
 * confirm_password. New accounts are sent with the canonical +98 phone form.
 */
export async function signUp(values: SignUpFormValues): Promise<AuthResult> {
  const normalizedPhone = getPhoneCandidates(values.phone_number)[0]

  if (!normalizedPhone) {
    throw new ApiError('Enter a valid Iranian mobile number.', {
      status: 400,
      fieldErrors: {
        phone_number: ['Enter a valid Iranian mobile number.'],
      },
    })
  }

  const response = await apiRequest<SignUpResponse>('/user/signup/', {
    method: 'POST',
    auth: false,
    body: {
      name: values.name.trim(),
      last_name: values.last_name.trim(),
      phone_number: normalizedPhone,
      email: values.email.trim(),
      password: values.password,
      confirm_password: values.confirm_password,
    },
  })

  const { data, tokens } = response

  if (
    !data ||
    !tokens ||
    typeof tokens.access !== 'string' ||
    typeof tokens.refresh !== 'string'
  ) {
    throw unexpectedResponse()
  }

  return {
    user: {
      id: data.user_id,
      name: data.name,
      last_name: data.last_name,
      email: data.email,
      // Preserve exactly what the backend returned.
      phone_number: data.phone_number,
      is_super_admin: false,
      is_complex_manager: false,
    },
    tokens: {
      access: tokens.access,
      refresh: tokens.refresh,
    },
  }
}

/**
 * GET /api/v1/user/me/
 * Used on app start to validate the stored session and hydrate the user.
 */
export async function getCurrentUser(): Promise<AuthUser> {
  const me = await apiRequest<MeResponse>('/user/me/')

  return {
    id: me.id,
    name: me.name,
    last_name: me.last_name,
    phone_number: me.phone_number,
    email: me.email,
    is_super_admin: Boolean(me.is_super_admin),
    is_complex_manager: Boolean(me.is_complex_manager),
  }
}

/**
 * POST /api/v1/user/logout/
 * Requires a valid access token and blacklists the refresh token server-side.
 */
export async function logout(refresh: string): Promise<void> {
  await apiRequest<{ message?: string }>('/user/logout/', {
    method: 'POST',
    body: { refresh },
  })
}
