import { CalendarDays, Camera, KeyRound, Mail, MapPin, Phone, RefreshCw, UserRound, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent, ReactNode } from 'react'

import { FormAlert } from '../components/auth/FormAlert'
import { FormField } from '../components/auth/FormField'
import { PasswordField } from '../components/auth/PasswordField'
import { ManagerApplicationSection } from '../components/profile/ManagerApplicationSection'
import { Footer } from '../components/layout/Footer'
import { Navbar } from '../components/layout/Navbar'
import { Button } from '../components/ui/Button'
import { Container } from '../components/ui/Container'
import { useMyProfile } from '../hooks/useMyProfile'
import { usePageTitle } from '../hooks/usePageTitle'
import { ApiError } from '../lib/api/client'
import { changePassword } from '../lib/api/profile'
import { updateMyProfile, uploadMyAvatar } from '../lib/api/profile'
import type { ProfilePatch, UserMe } from '../lib/api/profile'
import { normalizeIranianMobile } from '../lib/validation/auth'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MAX_AVATAR_BYTES = 5 * 1024 * 1024

type FormValues = {
  name: string
  last_name: string
  email: string
  phone_number: string
  birth_date: string
  gender: '' | '1' | '2'
  address: string
  second_number: string
  sport_fame: string
  medical_fame: string
}

type FormErrors = Partial<Record<keyof FormValues, string>>

type PasswordValues = {
  old_password: string
  new_password: string
  confirm_password: string
}

type PasswordErrors = Partial<Record<keyof PasswordValues, string>>

const emptyPasswords: PasswordValues = {
  old_password: '',
  new_password: '',
  confirm_password: '',
}

function toForm(profile: UserMe): FormValues {
  return {
    name: profile.name ?? '',
    last_name: profile.last_name ?? '',
    email: profile.email ?? '',
    phone_number: profile.phone_number ?? '',
    birth_date: profile.profile.birth_date ?? '',
    gender: profile.profile.gender ?? '',
    address: profile.profile.address ?? '',
    second_number: profile.profile.second_number ?? '',
    sport_fame: profile.profile.sport_fame ?? '',
    medical_fame: profile.profile.medical_fame ?? '',
  }
}

function trimValue(value: string): string {
  return value.trim()
}

function normalizePhone(value: string): string {
  const normalized = normalizeIranianMobile(value)
  return normalized ? normalized.e164 : value.trim()
}

function validate(values: FormValues): FormErrors {
  const errors: FormErrors = {}
  if (!values.name.trim()) errors.name = 'First name is required.'
  if (!values.last_name.trim()) errors.last_name = 'Last name is required.'
  if (!values.email.trim()) errors.email = 'Email is required.'
  else if (!EMAIL_PATTERN.test(values.email.trim())) errors.email = 'Enter a valid email address.'
  if (!values.phone_number.trim()) errors.phone_number = 'Phone number is required.'
  else if (!normalizeIranianMobile(values.phone_number)) {
    errors.phone_number = 'Enter a valid phone number (e.g. +989123456789 or 09123456789).'
  }
  if (values.gender && values.gender !== '1' && values.gender !== '2') {
    errors.gender = 'Select a valid gender.'
  }
  if (values.second_number.trim() && !normalizeIranianMobile(values.second_number)) {
    errors.second_number = 'Enter a valid phone number (e.g. +989123456789 or 09123456789).'
  }
  return errors
}

function buildPatch(values: FormValues, initial: FormValues): ProfilePatch | null {
  const patch: ProfilePatch = {}
  const profile: NonNullable<ProfilePatch['profile']> = {}

  if (trimValue(values.name) !== trimValue(initial.name)) patch.name = values.name.trim()
  if (trimValue(values.last_name) !== trimValue(initial.last_name)) patch.last_name = values.last_name.trim()
  if (trimValue(values.email) !== trimValue(initial.email)) patch.email = values.email.trim()
  if (trimValue(values.phone_number) !== trimValue(initial.phone_number)) {
    patch.phone_number = normalizePhone(values.phone_number)
  }

  if (values.birth_date !== initial.birth_date) {
    profile.birth_date = values.birth_date || null
  }
  if (trimValue(values.address) !== trimValue(initial.address)) {
    profile.address = values.address.trim() || null
  }
  if (values.gender !== initial.gender) {
    if (values.gender === '1' || values.gender === '2') profile.gender = values.gender
  }
  if (trimValue(values.second_number) !== trimValue(initial.second_number)) {
    const next = values.second_number.trim()
    profile.second_number = next ? normalizePhone(next) : null
  }
  if (trimValue(values.sport_fame) !== trimValue(initial.sport_fame)) {
    profile.sport_fame = values.sport_fame.trim() || null
  }
  if (trimValue(values.medical_fame) !== trimValue(initial.medical_fame)) {
    profile.medical_fame = values.medical_fame.trim() || null
  }

  if (Object.keys(profile).length > 0) patch.profile = profile
  return Object.keys(patch).length > 0 ? patch : null
}

function apiErrors(error: ApiError): { fieldErrors: FormErrors; message: string | null } {
  const fieldErrors: FormErrors = {}
  const map: Record<string, keyof FormValues> = {
    name: 'name',
    last_name: 'last_name',
    email: 'email',
    phone_number: 'phone_number',
    birth_date: 'birth_date',
    gender: 'gender',
    address: 'address',
    second_number: 'second_number',
    sport_fame: 'sport_fame',
    medical_fame: 'medical_fame',
  }
  for (const [key, value] of Object.entries(error.fieldErrors)) {
    const field = map[key]
    if (field && value[0]) fieldErrors[field] = value[0]
  }
  // Nested profile errors may be flattened under "profile".
  if (!fieldErrors.second_number && error.fieldErrors.profile?.[0]) {
    const msg = error.fieldErrors.profile[0]
    if (/second/i.test(msg)) fieldErrors.second_number = msg
  }
  const hasFieldError = Object.keys(fieldErrors).length > 0
  return { fieldErrors, message: hasFieldError ? null : error.message }
}

function formatDate(value: string | null): string {
  if (!value) return '—'
  const date = new Date(value.includes('T') ? value : `${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

function valueOrDash(value: string | null | undefined): string {
  const text = value?.trim()
  return text ? text : '—'
}

function Field({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-2xl border border-ink/5 bg-cream/60 p-4">
      <p className="text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-stone">{label}</p>
      <div className="mt-1.5 break-words text-sm font-semibold text-ink">{value}</div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-3xl border border-ink/10 bg-white/70 shadow-[0_20px_60px_-45px_rgb(10_31_22/0.55)]">
      <div className="border-b border-ink/5 px-6 py-5">
        <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-ink">{title}</h2>
      </div>
      <div className="grid gap-4 p-6 sm:grid-cols-2">{children}</div>
    </section>
  )
}

function Avatar({ profile, previewUrl }: { profile: UserMe; previewUrl: string | null }) {
  const [failed, setFailed] = useState(false)
  const src = previewUrl ?? profile.profile.avatar
  if (!src || (!previewUrl && failed)) {
    return (
      <div className="grid size-20 shrink-0 place-items-center rounded-3xl bg-moss/10 text-moss sm:size-24">
        <UserRound className="size-9" aria-hidden="true" />
      </div>
    )
  }
  return (
    <img
      src={src}
      alt={`${profile.full_name} avatar`}
      onError={() => setFailed(true)}
      className="size-20 shrink-0 rounded-3xl border border-ink/10 object-cover sm:size-24"
    />
  )
}

function ProfileSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading your profile">
      <div className="animate-pulse rounded-3xl border border-ink/10 bg-white/60 p-6">
        <div className="flex items-center gap-4">
          <div className="size-20 rounded-3xl bg-ink/5 sm:size-24" />
          <div className="space-y-3">
            <div className="h-6 w-44 rounded-full bg-ink/5" />
            <div className="h-4 w-56 rounded-full bg-ink/5" />
          </div>
        </div>
      </div>
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} className="animate-pulse rounded-3xl border border-ink/10 bg-white/60 p-6">
          <div className="h-6 w-40 rounded-full bg-ink/5" />
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="h-20 rounded-2xl bg-ink/5" />
            <div className="h-20 rounded-2xl bg-ink/5" />
          </div>
        </div>
      ))}
      <span className="sr-only">Loading your profile…</span>
    </div>
  )
}

function TextAreaField({
  id,
  label,
  value,
  onChange,
  error,
  rows = 3,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  rows?: number
}) {
  return (
    <div className="sm:col-span-2">
      <label htmlFor={id} className="mb-2 block text-sm font-semibold text-ink">
        {label}
      </label>
      <textarea
        id={id}
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`w-full rounded-2xl border bg-white/80 px-4 py-3 text-base text-ink outline-none transition-colors placeholder:text-stone/60 ${
          error
            ? 'border-danger/60 focus:border-danger focus:ring-4 focus:ring-danger/10'
            : 'border-ink/10 focus:border-moss focus:ring-4 focus:ring-leaf/15'
        }`}
      />
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-xs font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  )
}

export function ProfilePage() {
  usePageTitle('Profile — SportBooking')
  const { profile, setProfile, error, isLoading, reload } = useMyProfile()

  const [editing, setEditing] = useState(false)
  const [values, setValues] = useState<FormValues | null>(null)
  const [initial, setInitial] = useState<FormValues | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FormErrors>({})
  const [saveError, setSaveError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null)
  const [avatarError, setAvatarError] = useState<string | null>(null)
  const [avatarUploading, setAvatarUploading] = useState(false)
  const avatarInputRef = useRef<HTMLInputElement>(null)

  const [passwords, setPasswords] = useState<PasswordValues>(emptyPasswords)
  const [passwordErrors, setPasswordErrors] = useState<PasswordErrors>({})
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null)
  const [changingPassword, setChangingPassword] = useState(false)

  useEffect(() => {
    return () => {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview)
    }
  }, [avatarPreview])

  function startEdit() {
    if (!profile) return
    const next = toForm(profile)
    setValues(next)
    setInitial(next)
    setFieldErrors({})
    setSaveError(null)
    setSuccess(null)
    setEditing(true)
  }

  function cancelEdit() {
    setEditing(false)
    setValues(null)
    setInitial(null)
    setFieldErrors({})
    setSaveError(null)
  }

  function setField<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((current) => (current ? { ...current, [key]: value } : current))
    setFieldErrors((current) => {
      if (!current[key]) return current
      const next = { ...current }
      delete next[key]
      return next
    })
  }

  async function onSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!values || !initial || saving) return
    setSaveError(null)
    setSuccess(null)

    const nextErrors = validate(values)
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors)
      return
    }

    const patch = buildPatch(values, initial)
    if (!patch) {
      setEditing(false)
      setValues(null)
      setInitial(null)
      return
    }

    setSaving(true)
    try {
      const updated = await updateMyProfile(patch)
      setProfile(updated)
      setEditing(false)
      setValues(null)
      setInitial(null)
      setFieldErrors({})
      setSuccess('Profile updated.')
    } catch (cause) {
      if (cause instanceof ApiError) {
        const mapped = apiErrors(cause)
        setFieldErrors(mapped.fieldErrors)
        setSaveError(mapped.message ?? (Object.keys(mapped.fieldErrors).length ? 'Please fix the highlighted fields.' : cause.message))
      } else {
        setSaveError('We couldn’t update your profile. Please try again.')
      }
    } finally {
      setSaving(false)
    }
  }

  function onAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setAvatarError(null)
    setSuccess(null)
    if (!file.type.startsWith('image/')) {
      setAvatarError('Choose an image file.')
      return
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setAvatarError('Avatar must be 5 MB or smaller.')
      return
    }
    if (avatarPreview) URL.revokeObjectURL(avatarPreview)
    setAvatarFile(file)
    setAvatarPreview(URL.createObjectURL(file))
  }

  function cancelAvatar() {
    if (avatarPreview) URL.revokeObjectURL(avatarPreview)
    setAvatarFile(null)
    setAvatarPreview(null)
    setAvatarError(null)
  }

  function setPassword<K extends keyof PasswordValues>(key: K, value: PasswordValues[K]) {
    setPasswords((current) => ({ ...current, [key]: value }))
    setPasswordErrors((current) => {
      if (!current[key]) return current
      const next = { ...current }
      delete next[key]
      return next
    })
  }

  function clearPasswordForm() {
    setPasswords(emptyPasswords)
    setPasswordErrors({})
  }

  async function onChangePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (changingPassword) return

    setPasswordError(null)
    setPasswordSuccess(null)
    const errors: PasswordErrors = {}
    if (!passwords.old_password) errors.old_password = 'Enter your current password.'
    if (!passwords.new_password) errors.new_password = 'Enter a new password.'
    else if (passwords.new_password.length < 8) {
      errors.new_password = 'Use at least 8 characters.'
    }
    if (!passwords.confirm_password) errors.confirm_password = 'Confirm your new password.'
    else if (passwords.new_password !== passwords.confirm_password) {
      errors.confirm_password = 'Passwords don’t match.'
    }
    if (Object.keys(errors).length > 0) {
      setPasswordErrors(errors)
      return
    }

    setChangingPassword(true)
    try {
      const response = await changePassword(passwords)
      clearPasswordForm()
      setPasswordSuccess(response.detail || 'Password changed successfully.')
    } catch (cause) {
      if (cause instanceof ApiError) {
        const backendErrors: PasswordErrors = {}
        const map: Record<string, keyof PasswordValues> = {
          old_password: 'old_password',
          new_password: 'new_password',
          confirm_password: 'confirm_password',
        }
        for (const [key, messages] of Object.entries(cause.fieldErrors)) {
          const field = map[key] ?? (key === 'non_field_errors' ? 'confirm_password' : undefined)
          if (field && messages[0]) backendErrors[field] = messages[0]
        }
        setPasswordErrors(backendErrors)
        setPasswordError(
          Object.keys(backendErrors).length > 0
            ? 'Please fix the highlighted fields.'
            : cause.message,
        )
      } else {
        setPasswordError('We couldn’t change your password. Please try again.')
      }
    } finally {
      setChangingPassword(false)
    }
  }

  async function onAvatarUpload() {
    if (!avatarFile || avatarUploading) return
    setAvatarUploading(true)
    setAvatarError(null)
    setSuccess(null)
    try {
      const updated = await uploadMyAvatar(avatarFile)
      setProfile(updated)
      cancelAvatar()
      setSuccess('Avatar updated.')
    } catch (cause) {
      setAvatarError(cause instanceof ApiError ? cause.message : 'We couldn’t upload your avatar. Please try again.')
    } finally {
      setAvatarUploading(false)
    }
  }

  return (
    <>
      <a
        href="#main"
        className="sr-only z-[60] rounded-full bg-ink px-4 py-2 text-sm font-semibold text-cream focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>
      <Navbar />

      <main id="main" className="min-h-dvh bg-cream pb-20 pt-28">
        <Container>
          <header className="mb-8 flex flex-col gap-4 sm:mb-10 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-3 text-[0.7rem] font-semibold uppercase tracking-[0.22em] text-moss">
                <span className="h-px w-7 bg-moss/50" aria-hidden="true" />
                Profile
              </span>
              <h1 className="mt-5 font-display text-3xl font-extrabold leading-[1.08] tracking-[-0.03em] text-ink sm:text-4xl">
                Your profile
              </h1>
              <p className="mt-4 text-sm leading-relaxed text-stone sm:text-base">
                View and update your personal account information.
              </p>
            </div>
            {profile && !editing ? (
              <Button type="button" onClick={startEdit}>
                Edit profile
              </Button>
            ) : null}
          </header>

          {error ? (
            <div className="max-w-2xl rounded-3xl border border-ink/10 bg-white/70 p-6">
              <FormAlert>{error}</FormAlert>
              <Button type="button" className="mt-5" onClick={reload}>
                <RefreshCw className="size-4" aria-hidden="true" />
                Try again
              </Button>
            </div>
          ) : isLoading || !profile ? (
            <ProfileSkeleton />
          ) : (
            <div className="space-y-6">
              {success ? <FormAlert tone="success">{success}</FormAlert> : null}
              {saveError ? <FormAlert>{saveError}</FormAlert> : null}

              <section className="overflow-hidden rounded-3xl border border-ink/10 bg-white/70 p-6 shadow-[0_20px_60px_-45px_rgb(10_31_22/0.55)]">
                <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex items-center gap-4">
                    <Avatar profile={profile} previewUrl={avatarPreview} />
                    <div className="min-w-0">
                      <p className="font-display text-2xl font-extrabold tracking-[-0.03em] text-ink">
                        {profile.full_name}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-stone">
                        <span className="inline-flex items-center gap-1.5">
                          <Phone className="size-4 text-moss" aria-hidden="true" />
                          {profile.phone_number}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Mail className="size-4 text-moss" aria-hidden="true" />
                          {profile.email}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col items-start gap-3 sm:items-end">
                    <div className="flex flex-wrap gap-3">
                      <span
                        className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${
                          profile.profile.is_complete
                            ? 'border-moss/20 bg-lime/25 text-forest'
                            : 'border-gold/30 bg-gold/15 text-forest'
                        }`}
                      >
                        {profile.profile.is_complete ? 'Profile complete' : 'Profile incomplete'}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-ink/10 bg-cream/70 px-3 py-1 text-xs font-semibold text-stone">
                        <CalendarDays className="size-3.5" aria-hidden="true" />
                        Joined {formatDate(profile.date_created)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={avatarInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={onAvatarChange}
                      />
                      {avatarFile ? (
                        <>
                          <Button type="button" size="sm" onClick={onAvatarUpload} disabled={avatarUploading}>
                            {avatarUploading ? 'Uploading…' : 'Upload avatar'}
                          </Button>
                          <Button type="button" size="sm" variant="outline" onClick={cancelAvatar} disabled={avatarUploading}>
                            <X className="size-4" aria-hidden="true" />
                            Cancel
                          </Button>
                        </>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => avatarInputRef.current?.click()}
                        >
                          <Camera className="size-4" aria-hidden="true" />
                          Change avatar
                        </Button>
                      )}
                    </div>
                    {avatarError ? <p className="text-xs font-medium text-danger">{avatarError}</p> : null}
                  </div>
                </div>
              </section>

              {editing && values ? (
                <form onSubmit={onSave} className="space-y-6">
                  <Section title="Personal information">
                    <FormField label="First name" value={values.name} onChange={(e) => setField('name', e.target.value)} error={fieldErrors.name} required />
                    <FormField label="Last name" value={values.last_name} onChange={(e) => setField('last_name', e.target.value)} error={fieldErrors.last_name} required />
                    <FormField label="Email" type="email" value={values.email} onChange={(e) => setField('email', e.target.value)} error={fieldErrors.email} required />
                    <FormField label="Phone number" value={values.phone_number} onChange={(e) => setField('phone_number', e.target.value)} error={fieldErrors.phone_number} required />
                    <FormField label="Date of birth" type="date" value={values.birth_date} onChange={(e) => setField('birth_date', e.target.value)} error={fieldErrors.birth_date} />
                    <div>
                      <label htmlFor="gender" className="mb-2 block text-sm font-semibold text-ink">
                        Gender
                      </label>
                      <select
                        id="gender"
                        value={values.gender}
                        onChange={(e) => setField('gender', e.target.value as FormValues['gender'])}
                        className="h-12 w-full rounded-2xl border border-ink/10 bg-white/80 px-4 text-base text-ink outline-none transition-colors focus:border-moss focus:ring-4 focus:ring-leaf/15"
                      >
                        <option value="">Select gender</option>
                        <option value="1">Male</option>
                        <option value="2">Female</option>
                      </select>
                      {fieldErrors.gender ? <p className="mt-1.5 text-xs font-medium text-danger">{fieldErrors.gender}</p> : null}
                    </div>
                  </Section>

                  <Section title="Contact information">
                    <TextAreaField id="address" label="Address" value={values.address} onChange={(v) => setField('address', v)} error={fieldErrors.address} />
                    <FormField label="Secondary phone number" value={values.second_number} onChange={(e) => setField('second_number', e.target.value)} error={fieldErrors.second_number} />
                  </Section>

                  <Section title="Additional information">
                    <TextAreaField id="sport_fame" label="Sports experience" value={values.sport_fame} onChange={(v) => setField('sport_fame', v)} error={fieldErrors.sport_fame} />
                    <TextAreaField id="medical_fame" label="Medical information" value={values.medical_fame} onChange={(v) => setField('medical_fame', v)} error={fieldErrors.medical_fame} />
                  </Section>

                  <div className="flex flex-wrap gap-3">
                    <Button type="submit" disabled={saving}>
                      {saving ? 'Saving…' : 'Save changes'}
                    </Button>
                    <Button type="button" variant="outline" onClick={cancelEdit} disabled={saving}>
                      Cancel
                    </Button>
                  </div>
                </form>
              ) : (
                <>
                  <Section title="Personal information">
                    <Field label="First name" value={valueOrDash(profile.name)} />
                    <Field label="Last name" value={valueOrDash(profile.last_name)} />
                    <Field label="Full name" value={valueOrDash(profile.full_name)} />
                    <Field label="Email" value={valueOrDash(profile.email)} />
                    <Field label="Phone number" value={valueOrDash(profile.phone_number)} />
                    <Field label="Date of birth" value={formatDate(profile.profile.birth_date)} />
                    <Field label="Gender" value={valueOrDash(profile.profile.gender_display)} />
                    <Field label="Account created" value={formatDate(profile.date_created)} />
                  </Section>

                  <Section title="Contact information">
                    <Field
                      label="Address"
                      value={
                        profile.profile.address ? (
                          <span className="inline-flex items-start gap-2">
                            <MapPin className="mt-0.5 size-4 shrink-0 text-moss" aria-hidden="true" />
                            <span>{profile.profile.address}</span>
                          </span>
                        ) : (
                          '—'
                        )
                      }
                    />
                    <Field label="Secondary phone number" value={valueOrDash(profile.profile.second_number)} />
                  </Section>

                  <Section title="Additional information">
                    <Field label="Sports experience" value={valueOrDash(profile.profile.sport_fame)} />
                    <Field label="Medical information" value={valueOrDash(profile.profile.medical_fame)} />
                  </Section>

                  <section className="overflow-hidden rounded-3xl border border-ink/10 bg-white/70 shadow-[0_20px_60px_-45px_rgb(10_31_22/0.55)]">
                    <div className="flex items-center gap-3 border-b border-ink/5 px-6 py-5">
                      <span className="grid size-9 place-items-center rounded-xl bg-moss/10 text-moss">
                        <KeyRound className="size-5" aria-hidden="true" />
                      </span>
                      <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-ink">Change password</h2>
                    </div>
                    <form onSubmit={onChangePassword} className="grid gap-4 p-6 sm:grid-cols-2">
                      <PasswordField
                        label="Current password"
                        value={passwords.old_password}
                        onChange={(e) => setPassword('old_password', e.target.value)}
                        error={passwordErrors.old_password}
                        autoComplete="current-password"
                        required
                      />
                      <PasswordField
                        label="New password"
                        value={passwords.new_password}
                        onChange={(e) => setPassword('new_password', e.target.value)}
                        error={passwordErrors.new_password}
                        hint="At least 8 characters."
                        autoComplete="new-password"
                        required
                      />
                      <PasswordField
                        label="Confirm new password"
                        value={passwords.confirm_password}
                        onChange={(e) => setPassword('confirm_password', e.target.value)}
                        error={passwordErrors.confirm_password}
                        autoComplete="new-password"
                        required
                      />
                      <div className="flex flex-wrap items-end gap-3 sm:col-span-2">
                        <Button type="submit" disabled={changingPassword}>
                          {changingPassword ? 'Changing…' : 'Change password'}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => { clearPasswordForm(); setPasswordError(null); setPasswordSuccess(null) }}
                          disabled={changingPassword}
                        >
                          Clear
                        </Button>
                      </div>
                      {passwordError ? <div className="sm:col-span-2"><FormAlert>{passwordError}</FormAlert></div> : null}
                      {passwordSuccess ? <div className="sm:col-span-2"><FormAlert tone="success">{passwordSuccess}</FormAlert></div> : null}
                    </form>
                  </section>

                  <ManagerApplicationSection isComplexManager={profile.is_complex_manager} />
                </>
              )}
            </div>
          )}
        </Container>
      </main>

      <Footer />
    </>
  )
}
