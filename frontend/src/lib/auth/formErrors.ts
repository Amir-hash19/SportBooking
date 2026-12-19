import { ApiError } from '../api/client'
import type {
  FieldErrors,
  LoginFormValues,
  SignUpFormValues,
} from './types'

type MappedError<T extends object> = {
  fieldErrors: FieldErrors<T>
  message: string
}

function pickFieldErrors<T extends string>(
  source: Record<string, string[]>,
  keys: readonly T[],
): Partial<Record<T, string>> {
  const result: Partial<Record<T, string>> = {}

  for (const key of keys) {
    const message = source[key]?.[0]
    if (message) result[key] = message
  }

  return result
}

const LOGIN_FIELDS = ['phone_number', 'password'] as const

export function mapLoginError(
  error: unknown,
): MappedError<LoginFormValues> {
  if (!(error instanceof ApiError)) {
    return {
      fieldErrors: {},
      message: 'Something went wrong. Please try again.',
    }
  }

  const fieldErrors = pickFieldErrors(error.fieldErrors, LOGIN_FIELDS)
  const nonFieldError = error.fieldErrors.non_field_errors?.[0]

  if (error.status === 400) {
    if (nonFieldError && /deactivat/i.test(nonFieldError)) {
      return { fieldErrors, message: nonFieldError }
    }

    // Do not reveal whether the phone number exists.
    return {
      fieldErrors,
      message: 'The phone number or password is incorrect.',
    }
  }

  return { fieldErrors, message: error.message }
}

const SIGN_UP_FIELDS = [
  'name',
  'last_name',
  'email',
  'phone_number',
  'password',
  'confirm_password',
] as const

export function mapSignUpError(
  error: unknown,
): MappedError<SignUpFormValues> {
  if (!(error instanceof ApiError)) {
    return {
      fieldErrors: {},
      message: 'Something went wrong. Please try again.',
    }
  }

  const fieldErrors = pickFieldErrors(error.fieldErrors, SIGN_UP_FIELDS)
  const hasFieldErrors = Object.keys(fieldErrors).length > 0

  return {
    fieldErrors,
    message: hasFieldErrors
      ? 'Please fix the highlighted fields and try again.'
      : error.message,
  }
}
