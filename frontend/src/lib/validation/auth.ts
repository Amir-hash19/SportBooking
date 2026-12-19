import type {
  FieldErrors,
  LoginFormValues,
  SignUpFormValues,
} from '../auth/types'

/**
 * Mirrors the signup password validator in the Django serializer:
 * https://github.com/.../backend/apps/accounts/serializers.py
 *
 * The backend only permits these symbols, so common password-manager
 * characters such as #, _, -, +, and . are rejected even in strong passwords.
 */
const ALLOWED_PASSWORD_CHARS = /^[A-Za-z\d@$!%*?&]*$/

export const PASSWORD_HINT =
  'Use at least 8 characters with uppercase, lowercase, a number, and one symbol from @ $ ! % * ? &.'

export type PasswordRequirement = {
  id: string
  label: string
  met: boolean
}

export function getPasswordRequirements(
  password: string,
): PasswordRequirement[] {
  return [
    { id: 'length', label: 'At least 8 characters', met: password.length >= 8 },
    {
      id: 'uppercase',
      label: 'Uppercase letter (A–Z)',
      met: /[A-Z]/.test(password),
    },
    {
      id: 'lowercase',
      label: 'Lowercase letter (a–z)',
      met: /[a-z]/.test(password),
    },
    { id: 'number', label: 'Number (0–9)', met: /\d/.test(password) },
    {
      id: 'symbol',
      label: 'Symbol from @ $ ! % * ? &',
      met: /[@$!%*?&]/.test(password),
    },
    {
      id: 'allowed',
      label: 'Only letters, numbers, and allowed symbols',
      met: ALLOWED_PASSWORD_CHARS.test(password),
    },
  ]
}

/**
 * Returns the first failing rule, so the message tells the user exactly what
 * to change instead of repeating the full policy for every mistake.
 */
export function getPasswordError(password: string): string | null {
  if (!password) return 'Create a password.'

  if (!ALLOWED_PASSWORD_CHARS.test(password)) {
    return 'Remove unsupported characters. Use only letters, numbers, and these symbols: @ $ ! % * ? &.'
  }

  if (password.length < 8) return 'Use at least 8 characters.'
  if (!/[A-Z]/.test(password)) return 'Add an uppercase letter (A–Z).'
  if (!/[a-z]/.test(password)) return 'Add a lowercase letter (a–z).'
  if (!/\d/.test(password)) return 'Add a number (0–9).'
  if (!/[@$!%*?&]/.test(password)) {
    return 'Add one of these symbols: @ $ ! % * ? &.'
  }

  return null
}

const PHONE_ERROR =
  'Enter a valid Iranian mobile number, e.g. 0912 345 6789 or +98 912 345 6789.'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export type NormalizedPhone = {
  /** E.164 form stored by the backend for parseable values: +98912… */
  e164: string
  /** National form: 0912… */
  national: string
}

/**
 * Accepts every format the backend's signup validator accepts and returns the
 * canonical values used for API requests:
 *   09XXXXXXXXX, 00989XXXXXXXXX, +989XXXXXXXXX, 989XXXXXXXXX
 */
export function normalizeIranianMobile(value: string): NormalizedPhone | null {
  const compact = value.trim().replace(/[\s()-]/g, '')

  let national: string | null = null

  if (/^09\d{9}$/.test(compact)) {
    national = compact.slice(1)
  } else if (/^00989\d{9}$/.test(compact)) {
    national = compact.slice(4)
  } else if (/^\+989\d{9}$/.test(compact)) {
    national = compact.slice(3)
  } else if (/^989\d{9}$/.test(compact)) {
    national = compact.slice(2)
  }

  if (!national) return null

  return {
    e164: `+98${national}`,
    national: `0${national}`,
  }
}

/**
 * The backend login serializer performs an exact phone lookup and there is no
 * PHONENUMBER_DEFAULT_REGION configured. Depending on how the account was
 * created, the stored value can be E.164 (+98…) or the raw national form
 * (09…). Returning both lets the login request fall back safely.
 */
export function getPhoneCandidates(value: string): string[] {
  const normalized = normalizeIranianMobile(value)
  return normalized ? [normalized.e164, normalized.national] : []
}

export function validateLogin(
  values: LoginFormValues,
): FieldErrors<LoginFormValues> {
  const errors: FieldErrors<LoginFormValues> = {}

  if (!values.phone_number.trim()) {
    errors.phone_number = 'Enter your phone number.'
  } else if (!normalizeIranianMobile(values.phone_number)) {
    errors.phone_number = PHONE_ERROR
  }

  if (!values.password) {
    errors.password = 'Enter your password.'
  }

  return errors
}

export function validateSignUp(
  values: SignUpFormValues,
): FieldErrors<SignUpFormValues> {
  const errors: FieldErrors<SignUpFormValues> = {}

  if (values.name.trim().length < 2) {
    errors.name = 'Enter your first name (at least 2 characters).'
  }

  if (values.last_name.trim().length < 2) {
    errors.last_name = 'Enter your last name (at least 2 characters).'
  }

  if (!values.email.trim()) {
    errors.email = 'Enter your email address.'
  } else if (!EMAIL_PATTERN.test(values.email.trim())) {
    errors.email = 'Enter a valid email address.'
  }

  if (!values.phone_number.trim()) {
    errors.phone_number = 'Enter your phone number.'
  } else if (!normalizeIranianMobile(values.phone_number)) {
    errors.phone_number = PHONE_ERROR
  }

  if (!values.password) {
    errors.password = 'Create a password.'
  } else {
    const passwordError = getPasswordError(values.password)
    if (passwordError) errors.password = passwordError
  }

  if (!values.confirm_password) {
    errors.confirm_password = 'Confirm your password.'
  } else if (values.password !== values.confirm_password) {
    errors.confirm_password = "Passwords don't match."
  }

  return errors
}

export function hasFieldErrors<T extends object>(
  errors: FieldErrors<T>,
): boolean {
  return Object.keys(errors).length > 0
}
