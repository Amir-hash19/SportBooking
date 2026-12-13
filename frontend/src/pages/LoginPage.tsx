import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Lock, Phone } from 'lucide-react'

import { AlreadySignedIn } from '../components/auth/AlreadySignedIn'
import { AuthLayout } from '../components/auth/AuthLayout'
import { AuthLoading } from '../components/auth/AuthLoading'
import { AuthSubmitButton } from '../components/auth/AuthSubmitButton'
import { FormAlert } from '../components/auth/FormAlert'
import { FormField } from '../components/auth/FormField'
import { PasswordField } from '../components/auth/PasswordField'
import { usePageTitle } from '../hooks/usePageTitle'
import { mapLoginError } from '../lib/auth/formErrors'
import { useAuth } from '../lib/auth/authContext'
import type { FieldErrors, LoginFormValues } from '../lib/auth/types'
import {
  hasFieldErrors,
  validateLogin,
} from '../lib/validation/auth'

const initialValues: LoginFormValues = {
  phone_number: '',
  password: '',
}

export function LoginPage() {
  usePageTitle('Sign in — SportBooking')

  const { login, status, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [values, setValues] = useState<LoginFormValues>(initialValues)
  const [errors, setErrors] = useState<FieldErrors<LoginFormValues>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [remember, setRemember] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const locationState = location.state as { from?: string } | null
  const returnTo =
    locationState?.from?.startsWith('/') ? locationState.from : '/'

  function updateField(field: keyof LoginFormValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }))

    setErrors((current) => {
      if (!current[field]) return current
      const next = { ...current }
      delete next[field]
      return next
    })

    setFormError(null)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSubmitting) return

    const nextErrors = validateLogin(values)
    if (hasFieldErrors(nextErrors)) {
      setErrors(nextErrors)
      setFormError('Please check the highlighted fields and try again.')
      return
    }

    setErrors({})
    setFormError(null)
    setIsSubmitting(true)

    try {
      await login(values, remember)
      navigate(returnTo, { replace: true })
    } catch (error) {
      const mapped = mapLoginError(error)
      setErrors(mapped.fieldErrors)
      setFormError(mapped.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  if (status === 'loading') {
    return <AuthLoading />
  }

  if (status === 'authenticated' && user) {
    return (
      <AuthLayout
        eyebrow="Welcome back"
        title="You're already signed in"
        subtitle="Your session is active on this device."
        asideTitle="The game is waiting."
        asideText="Head back to the homepage, or sign out below to use a different account."
      >
        <AlreadySignedIn user={user} />
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      eyebrow="Welcome back"
      title="Sign in to SportBooking"
      subtitle={
        <>
          Pick up where you left off. New to SportBooking?{' '}
          <Link
            to="/signup"
            state={location.state}
            className="font-semibold text-moss underline-offset-4 hover:underline"
          >
            Create an account
          </Link>
          .
        </>
      }
    >
      <form
        noValidate
        onSubmit={handleSubmit}
        className="space-y-4"
        aria-busy={isSubmitting}
      >
        {formError ? <FormAlert>{formError}</FormAlert> : null}

        <FormField
          id="login-phone"
          label="Phone number"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          autoFocus
          spellCheck={false}
          placeholder="0912 345 6789 or +98 912 345 6789"
          icon={Phone}
          value={values.phone_number}
          onChange={(event) => updateField('phone_number', event.target.value)}
          error={errors.phone_number}
          disabled={isSubmitting}
        />

        <PasswordField
          id="login-password"
          label="Password"
          autoComplete="current-password"
          placeholder="Enter your password"
          icon={Lock}
          value={values.password}
          onChange={(event) => updateField('password', event.target.value)}
          error={errors.password}
          disabled={isSubmitting}
        />

        <label className="flex cursor-pointer items-start gap-2.5 pt-1 text-sm text-ink/75">
          <input
            type="checkbox"
            name="remember"
            checked={remember}
            onChange={(event) => setRemember(event.target.checked)}
            disabled={isSubmitting}
            className="mt-0.5 size-4 shrink-0 rounded border-ink/20 accent-moss"
          />
          <span>
            <span className="font-semibold text-ink">Keep me signed in</span>
            <span className="mt-0.5 block text-xs leading-relaxed text-stone">
              Stay signed in on this device for up to 2 days. Avoid on shared
              devices.
            </span>
          </span>
        </label>

        <AuthSubmitButton
          loading={isSubmitting}
          label="Sign in"
          loadingLabel="Signing in…"
        />
      </form>

      <p className="mt-6 text-center text-xs leading-relaxed text-stone">
        Trouble signing in? Use the same phone format you registered with, or{' '}
        <a
          href="/#contact"
          className="font-semibold text-moss underline-offset-4 hover:underline"
        >
          contact support
        </a>
        .
      </p>
    </AuthLayout>
  )
}
