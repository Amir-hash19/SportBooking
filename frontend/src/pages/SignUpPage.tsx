import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Lock, Mail, Phone, User } from 'lucide-react'

import { AlreadySignedIn } from '../components/auth/AlreadySignedIn'
import { AuthLayout } from '../components/auth/AuthLayout'
import { AuthLoading } from '../components/auth/AuthLoading'
import { AuthSubmitButton } from '../components/auth/AuthSubmitButton'
import { FormAlert } from '../components/auth/FormAlert'
import { FormField } from '../components/auth/FormField'
import { PasswordField } from '../components/auth/PasswordField'
import { PasswordRequirements } from '../components/auth/PasswordRequirements'
import { usePageTitle } from '../hooks/usePageTitle'
import { mapSignUpError } from '../lib/auth/formErrors'
import { useAuth } from '../lib/auth/authContext'
import type { FieldErrors, SignUpFormValues } from '../lib/auth/types'
import {
  hasFieldErrors,
  PASSWORD_HINT,
  validateSignUp,
} from '../lib/validation/auth'

const initialValues: SignUpFormValues = {
  name: '',
  last_name: '',
  email: '',
  phone_number: '',
  password: '',
  confirm_password: '',
}

export function SignUpPage() {
  usePageTitle('Create account — SportBooking')

  const { signUp, status, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [values, setValues] = useState<SignUpFormValues>(initialValues)
  const [errors, setErrors] = useState<FieldErrors<SignUpFormValues>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const locationState = location.state as { from?: string } | null
  const returnTo =
    locationState?.from?.startsWith('/') ? locationState.from : '/'

  function updateField(field: keyof SignUpFormValues, value: string) {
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

    const nextErrors = validateSignUp(values)
    if (hasFieldErrors(nextErrors)) {
      setErrors(nextErrors)
      setFormError('Please check the highlighted fields and try again.')
      return
    }

    setErrors({})
    setFormError(null)
    setIsSubmitting(true)

    try {
      await signUp(values)
      navigate(returnTo, { replace: true })
    } catch (error) {
      const mapped = mapSignUpError(error)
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
        eyebrow="You're in"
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
      eyebrow="Join SportBooking"
      title="Create your account"
      subtitle={
        <>
          Book verified pitches in minutes. Already have an account?{' '}
          <Link
            to="/login"
            state={location.state}
            className="font-semibold text-moss underline-offset-4 hover:underline"
          >
            Sign in
          </Link>
          .
        </>
      }
      asideTitle="Your next game starts here."
      asideText="One account for football, futsal, basketball, volleyball, and tennis across the city."
    >
      <form
        noValidate
        onSubmit={handleSubmit}
        className="space-y-4"
        aria-busy={isSubmitting}
      >
        {formError ? <FormAlert>{formError}</FormAlert> : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            id="signup-name"
            label="First name"
            autoComplete="given-name"
            autoFocus
            maxLength={150}
            placeholder="Sara"
            icon={User}
            value={values.name}
            onChange={(event) => updateField('name', event.target.value)}
            error={errors.name}
            disabled={isSubmitting}
          />

          <FormField
            id="signup-last-name"
            label="Last name"
            autoComplete="family-name"
            maxLength={150}
            placeholder="Ahmadi"
            icon={User}
            value={values.last_name}
            onChange={(event) => updateField('last_name', event.target.value)}
            error={errors.last_name}
            disabled={isSubmitting}
          />
        </div>

        <FormField
          id="signup-email"
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="you@example.com"
          icon={Mail}
          value={values.email}
          onChange={(event) => updateField('email', event.target.value)}
          error={errors.email}
          disabled={isSubmitting}
        />

        <FormField
          id="signup-phone"
          label="Phone number"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          spellCheck={false}
          placeholder="0912 345 6789 or +98 912 345 6789"
          icon={Phone}
          value={values.phone_number}
          onChange={(event) =>
            updateField('phone_number', event.target.value)
          }
          error={errors.phone_number}
          disabled={isSubmitting}
        />

        <PasswordField
          id="signup-password"
          label="Password"
          autoComplete="new-password"
          placeholder="Create a password"
          icon={Lock}
          hint={
            !values.password && !errors.password ? PASSWORD_HINT : undefined
          }
          value={values.password}
          onChange={(event) => updateField('password', event.target.value)}
          error={errors.password}
          disabled={isSubmitting}
        />

        <PasswordRequirements password={values.password} />

        <PasswordField
          id="signup-confirm-password"
          label="Confirm password"
          autoComplete="new-password"
          placeholder="Repeat your password"
          icon={Lock}
          value={values.confirm_password}
          onChange={(event) =>
            updateField('confirm_password', event.target.value)
          }
          error={errors.confirm_password}
          disabled={isSubmitting}
        />

        <AuthSubmitButton
          loading={isSubmitting}
          label="Create account"
          loadingLabel="Creating account…"
        />
      </form>

      <p className="mt-6 text-center text-xs leading-relaxed text-stone">
        Your password is hashed by the server. We never store it in the browser.
      </p>
    </AuthLayout>
  )
}
