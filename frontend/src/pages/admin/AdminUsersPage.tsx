import { useEffect, useState } from 'react'
import {
  Eye,
  RefreshCw,
  Search,
  Shield,
  ShieldOff,
  UserCheck,
  UserX,
  X,
} from 'lucide-react'

import { FormAlert } from '../../components/auth/FormAlert'
import { Button, ButtonLink } from '../../components/ui/Button'
import { useAdminUsers } from '../../hooks/useAdminUsers'
import { usePageTitle } from '../../hooks/usePageTitle'
import { useAuth } from '../../lib/auth/authContext'
import { ApiError } from '../../lib/api/client'
import {
  getAdminUser,
  promoteSuperAdmin,
  removeSuperAdmin,
  updateAdminUserStatus,
} from '../../lib/api/adminUsers'
import type { AdminUser, AdminUserListFilters } from '../../lib/api/adminUsers'
import { formatAdminTimestamp } from '../../lib/format/admin'

type ActiveFilter = '' | 'true' | 'false'
type ManagerFilter = '' | 'true' | 'false'

type PendingAction =
  | { type: 'status'; user: AdminUser; nextValue: boolean }
  | { type: 'promote'; user: AdminUser }
  | { type: 'demote'; user: AdminUser }

export function AdminUsersPage() {
  usePageTitle('Users — SportBooking Admin')
  const { user: currentUser } = useAuth()

  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>('')
  const [managerFilter, setManagerFilter] = useState<ManagerFilter>('')
  const [page, setPage] = useState(1)

  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [detail, setDetail] = useState<AdminUser | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)

  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null)
  const [actionBusy, setActionBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [actionNotice, setActionNotice] = useState<string | null>(null)

  const filters: AdminUserListFilters = {
    page,
    search: search || undefined,
    is_active: activeFilter === '' ? undefined : activeFilter === 'true',
    is_complex_manager:
      managerFilter === '' ? undefined : managerFilter === 'true',
  }

  const { data, error, isLoading, isForbidden, reload } = useAdminUsers(filters)

  function applySearch() {
    setPage(1)
    setSearch(searchInput.trim())
  }

  function resetFilters() {
    setSearchInput('')
    setSearch('')
    setActiveFilter('')
    setManagerFilter('')
    setPage(1)
  }

  useEffect(() => {
    if (selectedId === null) return
    const controller = new AbortController()
    let active = true

    getAdminUser(selectedId, controller.signal)
      .then((user) => {
        if (active) {
          setDetail(user)
          setDetailError(null)
        }
      })
      .catch((cause: unknown) => {
        if (!active || controller.signal.aborted) return
        setDetail(null)
        setDetailError(
          cause instanceof ApiError ? cause.message : 'We couldn’t load this user.',
        )
      })
      .finally(() => {
        if (active) setDetailLoading(false)
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [selectedId])

  function openAction(action: PendingAction) {
    setActionError(null)
    setActionNotice(null)
    setPendingAction(action)
  }

  async function confirmAction() {
    if (!pendingAction || actionBusy) return
    setActionBusy(true)
    setActionError(null)

    try {
      if (pendingAction.type === 'status') {
        const res = await updateAdminUserStatus(pendingAction.user.id, {
          is_active: pendingAction.nextValue,
        })
        setActionNotice(res.message)
      } else if (pendingAction.type === 'promote') {
        const res = await promoteSuperAdmin({
          phone_number: pendingAction.user.phone_number,
        })
        setActionNotice(res.message)
      } else {
        const res = await removeSuperAdmin({
          phone_number: pendingAction.user.phone_number,
        })
        setActionNotice(res.message)
      }

      setPendingAction(null)
      reload()
      if (selectedId !== null) {
        const id = selectedId
        setDetail(null)
        setDetailError(null)
        setDetailLoading(true)
        setSelectedId(null)
        window.setTimeout(() => setSelectedId(id), 0)
      }
    } catch (cause: unknown) {
      setActionError(
        cause instanceof ApiError
          ? cause.message
          : 'The action could not be completed. Please try again.',
      )
    } finally {
      setActionBusy(false)
    }
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <span className="inline-flex items-center gap-3 text-[0.7rem] font-semibold uppercase tracking-[0.22em] text-moss">
            <span className="h-px w-7 bg-moss/50" aria-hidden="true" />
            Administration
          </span>
          <h1 className="mt-4 font-display text-3xl font-extrabold tracking-[-0.03em] text-ink sm:text-4xl">
            Users
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-stone">
            Manage user accounts, activation status, and SuperAdmin access.
          </p>
        </div>
        <Button type="button" variant="outline" onClick={reload} disabled={isLoading}>
          <RefreshCw className={isLoading ? 'size-4 animate-spin' : 'size-4'} aria-hidden="true" />
          Refresh
        </Button>
      </header>

      <section className="rounded-3xl border border-ink/10 bg-white/70 p-5 shadow-[0_20px_60px_-45px_rgb(10_31_22/0.55)]">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_180px_180px_auto] lg:items-end">
          <div>
            <label htmlFor="user-search" className="block text-xs font-semibold uppercase tracking-wide text-stone">
              Search
            </label>
            <div className="mt-2 flex gap-2">
              <input
                id="user-search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') applySearch()
                }}
                placeholder="Name, phone, or email"
                className="h-11 w-full rounded-full border border-ink/15 bg-cream/50 px-4 text-sm text-ink outline-none transition-colors placeholder:text-stone/70 focus:border-moss focus:ring-2 focus:ring-moss/20"
              />
              <Button type="button" variant="outline" onClick={applySearch} aria-label="Search users">
                <Search className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>

          <div>
            <label htmlFor="user-active-filter" className="block text-xs font-semibold uppercase tracking-wide text-stone">
              Account status
            </label>
            <select
              id="user-active-filter"
              value={activeFilter}
              onChange={(e) => {
                setActiveFilter(e.target.value as ActiveFilter)
                setPage(1)
              }}
              className="mt-2 h-11 w-full rounded-full border border-ink/15 bg-white/80 px-4 text-sm font-medium text-ink outline-none transition-colors focus:border-moss focus:ring-2 focus:ring-moss/20"
            >
              <option value="">All accounts</option>
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </select>
          </div>

          <div>
            <label htmlFor="user-manager-filter" className="block text-xs font-semibold uppercase tracking-wide text-stone">
              Venue manager
            </label>
            <select
              id="user-manager-filter"
              value={managerFilter}
              onChange={(e) => {
                setManagerFilter(e.target.value as ManagerFilter)
                setPage(1)
              }}
              className="mt-2 h-11 w-full rounded-full border border-ink/15 bg-white/80 px-4 text-sm font-medium text-ink outline-none transition-colors focus:border-moss focus:ring-2 focus:ring-moss/20"
            >
              <option value="">All users</option>
              <option value="true">Managers</option>
              <option value="false">Not managers</option>
            </select>
          </div>

          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={resetFilters}>
              Clear
            </Button>
          </div>
        </div>
      </section>

      {actionNotice ? (
        <div className="rounded-2xl border border-moss/20 bg-lime/15 px-4 py-3 text-sm text-forest" role="status">
          {actionNotice}
        </div>
      ) : null}

      {isForbidden ? (
        <div className="max-w-2xl rounded-3xl border border-ink/10 bg-white/70 p-6">
          <FormAlert>{error}</FormAlert>
          <ButtonLink href="/dashboard" variant="outline" className="mt-5">
            Back to dashboard
          </ButtonLink>
        </div>
      ) : error ? (
        <div className="max-w-2xl rounded-3xl border border-ink/10 bg-white/70 p-6">
          <FormAlert>{error}</FormAlert>
          <Button type="button" className="mt-5" onClick={reload}>
            <RefreshCw className="size-4" aria-hidden="true" />
            Try again
          </Button>
        </div>
      ) : isLoading || !data ? (
        <UsersSkeleton />
      ) : data.results.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-ink/15 bg-white/50 px-6 py-16 text-center">
          <h2 className="font-display text-xl font-bold text-ink">No users found</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-stone">
            Try a different search term or clear the current filters.
          </p>
          <Button type="button" variant="outline" className="mt-5" onClick={resetFilters}>
            Clear filters
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm text-stone">
              <span className="font-semibold text-ink">{data.count}</span>{' '}
              {data.count === 1 ? 'user' : 'users'}
            </p>
            <p className="text-sm text-stone">Page {page}</p>
          </div>

          <div className="overflow-x-auto rounded-3xl border border-ink/10 bg-white/75 shadow-[0_20px_60px_-45px_rgb(10_31_22/0.55)]">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-ink/10 bg-sand/60 text-xs uppercase tracking-[0.12em] text-stone">
                <tr>
                  <th className="px-4 py-3 font-semibold">User</th>
                  <th className="px-4 py-3 font-semibold">Contact</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Roles</th>
                  <th className="px-4 py-3 font-semibold">Registered</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink/6">
                {data.results.map((user) => (
                  <tr key={user.id} className="align-top hover:bg-cream/50">
                    <td className="px-4 py-4">
                      <p className="font-semibold text-ink">{user.full_name || `${user.name} ${user.last_name}`}</p>
                      <p className="mt-0.5 text-xs text-stone">ID #{user.id}</p>
                    </td>
                    <td className="px-4 py-4 text-stone">
                      <p className="text-ink">{user.phone_number}</p>
                      <p className="mt-0.5 break-all">{user.email || '—'}</p>
                    </td>
                    <td className="px-4 py-4">
                      <StatusPill
                        tone={user.is_active ? 'good' : 'muted'}
                        label={user.is_active ? 'Active' : 'Inactive'}
                      />
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex flex-wrap gap-2">
                        {user.is_super_admin ? <StatusPill tone="brand" label="SuperAdmin" /> : null}
                        {user.is_complex_manager ? <StatusPill tone="neutral" label="Venue manager" /> : null}
                        {!user.is_super_admin && !user.is_complex_manager ? (
                          <span className="text-xs text-stone">Regular user</span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-4 text-stone">
                      {formatAdminTimestamp(user.date_created)}
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setDetail(null)
                            setDetailError(null)
                            setDetailLoading(true)
                            setSelectedId(user.id)
                          }}
                          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink/15 px-3 text-xs font-semibold text-ink transition-colors hover:bg-ink/[0.04]"
                        >
                          <Eye className="size-3.5" aria-hidden="true" />
                          View
                        </button>
                        <ActionMenu
                          user={user}
                          isSelf={currentUser?.id === user.id}
                          onActivate={() => openAction({ type: 'status', user, nextValue: true })}
                          onDeactivate={() => openAction({ type: 'status', user, nextValue: false })}
                          onPromote={() => openAction({ type: 'promote', user })}
                          onDemote={() => openAction({ type: 'demote', user })}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <nav aria-label="User pagination" className="flex items-center justify-between gap-3 border-t border-ink/10 pt-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!data.previous || isLoading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!data.next || isLoading}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </nav>
        </div>
      )}

      {selectedId !== null ? (
        <UserDetailDialog
          user={detail}
          isLoading={detailLoading}
          error={detailError}
          onClose={() => {
            setSelectedId(null)
            setDetail(null)
            setDetailError(null)
          }}
        />
      ) : null}

      {pendingAction ? (
        <ConfirmActionDialog
          action={pendingAction}
          busy={actionBusy}
          error={actionError}
          onCancel={() => {
            if (actionBusy) return
            setPendingAction(null)
            setActionError(null)
          }}
          onConfirm={confirmAction}
        />
      ) : null}
    </div>
  )
}

function ActionMenu({
  user,
  isSelf,
  onActivate,
  onDeactivate,
  onPromote,
  onDemote,
}: {
  user: AdminUser
  isSelf: boolean
  onActivate: () => void
  onDeactivate: () => void
  onPromote: () => void
  onDemote: () => void
}) {
  return (
    <div className="flex flex-wrap justify-end gap-2">
      {user.is_active ? (
        <button
          type="button"
          onClick={onDeactivate}
          disabled={isSelf}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-danger/20 px-3 text-xs font-semibold text-danger transition-colors hover:bg-danger-soft disabled:pointer-events-none disabled:opacity-45"
          title={isSelf ? 'You cannot deactivate your own account' : 'Deactivate account'}
        >
          <UserX className="size-3.5" aria-hidden="true" />
          Deactivate
        </button>
      ) : (
        <button
          type="button"
          onClick={onActivate}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-moss/25 px-3 text-xs font-semibold text-forest transition-colors hover:bg-lime/20"
          title="Activate account"
        >
          <UserCheck className="size-3.5" aria-hidden="true" />
          Activate
        </button>
      )}

      {user.is_super_admin ? (
        <button
          type="button"
          onClick={onDemote}
          disabled={isSelf}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink/15 px-3 text-xs font-semibold text-ink transition-colors hover:bg-ink/[0.04] disabled:pointer-events-none disabled:opacity-45"
          title={isSelf ? 'You cannot remove your own SuperAdmin access' : 'Remove SuperAdmin role'}
        >
          <ShieldOff className="size-3.5" aria-hidden="true" />
          Remove admin
        </button>
      ) : (
        <button
          type="button"
          onClick={onPromote}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink/15 px-3 text-xs font-semibold text-ink transition-colors hover:bg-ink/[0.04]"
          title="Promote to SuperAdmin"
        >
          <Shield className="size-3.5" aria-hidden="true" />
          Make admin
        </button>
      )}
    </div>
  )
}

function StatusPill({
  label,
  tone,
}: {
  label: string
  tone: 'good' | 'muted' | 'brand' | 'neutral'
}) {
  const styles = {
    good: 'border-moss/25 bg-lime/20 text-forest',
    muted: 'border-ink/10 bg-sand text-stone',
    brand: 'border-forest/20 bg-forest text-cream',
    neutral: 'border-gold/35 bg-gold/15 text-forest',
  } as const

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[0.68rem] font-semibold ${styles[tone]}`}
    >
      {label}
    </span>
  )
}

function UsersSkeleton() {
  return (
    <div role="status" aria-label="Loading users" aria-busy="true">
      <span className="sr-only">Loading users…</span>
      <div className="overflow-hidden rounded-3xl border border-ink/10 bg-white/70">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex gap-4 border-b border-ink/6 px-4 py-4 last:border-b-0">
            <div className="h-10 w-1/4 animate-pulse rounded bg-sand" />
            <div className="h-10 w-1/4 animate-pulse rounded bg-sand/80" />
            <div className="h-10 w-1/6 animate-pulse rounded bg-sand/70" />
            <div className="h-10 flex-1 animate-pulse rounded bg-sand/60" />
          </div>
        ))}
      </div>
    </div>
  )
}

function UserDetailDialog({
  user,
  isLoading,
  error,
  onClose,
}: {
  user: AdminUser | null
  isLoading: boolean
  error: string | null
  onClose: () => void
}) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-ink/50 backdrop-blur-sm" aria-hidden="true" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="user-detail-title"
        className="relative max-h-[calc(100dvh-2rem)] w-full max-w-2xl overflow-y-auto rounded-3xl border border-ink/10 bg-white p-6 shadow-[0_30px_100px_-40px_rgb(10_31_22/0.7)] sm:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-moss">User details</p>
            <h2 id="user-detail-title" className="mt-3 font-display text-2xl font-extrabold tracking-[-0.02em] text-ink">
              {user ? user.full_name || `${user.name} ${user.last_name}` : 'User'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-9 shrink-0 place-items-center rounded-full border border-ink/10 text-stone hover:bg-ink/[0.04] hover:text-ink"
            aria-label="Close"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {error ? <FormAlert className="mt-5">{error}</FormAlert> : null}
        {isLoading || !user ? (
          !error ? <p className="mt-6 text-sm text-stone">Loading user details…</p> : null
        ) : (
          <div className="mt-6 space-y-6">
            <div className="flex flex-wrap gap-2">
              <StatusPill tone={user.is_active ? 'good' : 'muted'} label={user.is_active ? 'Active' : 'Inactive'} />
              {user.is_super_admin ? <StatusPill tone="brand" label="SuperAdmin" /> : null}
              {user.is_complex_manager ? <StatusPill tone="neutral" label="Venue manager" /> : null}
              {user.is_staff ? <StatusPill tone="neutral" label="Staff flag" /> : null}
            </div>

            <dl className="grid gap-4 sm:grid-cols-2">
              <DetailField label="User ID" value={`#${user.id}`} />
              <DetailField label="Full name" value={user.full_name || `${user.name} ${user.last_name}`} />
              <DetailField label="Phone number" value={user.phone_number} />
              <DetailField label="Email" value={user.email || '—'} />
              <DetailField label="Registered" value={formatAdminTimestamp(user.date_created)} />
              <DetailField label="Last updated" value={formatAdminTimestamp(user.updated_at)} />
              <DetailField label="Groups" value={user.groups.length ? user.groups.join(', ') : '—'} />
              <DetailField
                label="Profile"
                value={user.profile?.is_complete ? 'Complete' : 'Incomplete'}
              />
            </dl>

            {user.profile ? (
              <div>
                <h3 className="text-sm font-semibold text-ink">Profile information</h3>
                <dl className="mt-3 grid gap-4 sm:grid-cols-2">
                  <DetailField label="Address" value={user.profile.address || '—'} />
                  <DetailField label="Birth date" value={user.profile.birth_date || '—'} />
                  <DetailField label="Gender" value={user.profile.gender_display || '—'} />
                  <DetailField label="Second number" value={user.profile.second_number || '—'} />
                </dl>
              </div>
            ) : null}
          </div>
        )}

        <div className="mt-6 flex justify-end">
          <Button type="button" variant="outline" onClick={onClose}>Close</Button>
        </div>
      </div>
    </div>
  )
}

function DetailField({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-ink/8 bg-cream/50 px-4 py-3">
      <dt className="text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-stone">{label}</dt>
      <dd className="mt-1 break-words text-sm font-medium text-ink">{value}</dd>
    </div>
  )
}

function ConfirmActionDialog({
  action,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  action: PendingAction
  busy: boolean
  error: string | null
  onCancel: () => void
  onConfirm: () => void
}) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [busy, onCancel])

  const content = getActionContent(action)

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-ink/50 backdrop-blur-sm"
        aria-hidden="true"
        onClick={() => {
          if (!busy) onCancel()
        }}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="user-action-title"
        className="relative w-full max-w-lg rounded-3xl border border-ink/10 bg-white p-6 shadow-[0_30px_100px_-40px_rgb(10_31_22/0.7)]"
      >
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-moss">
          Confirm action
        </p>
        <h2 id="user-action-title" className="mt-3 font-display text-2xl font-extrabold tracking-[-0.02em] text-ink">
          {content.title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-stone">{content.description}</p>
        <div className="mt-4 rounded-2xl bg-sand/70 px-4 py-3 text-sm text-ink">
          <span className="font-semibold">{action.user.full_name || `${action.user.name} ${action.user.last_name}`}</span>
          <span className="text-stone"> · {action.user.phone_number}</span>
        </div>

        {error ? <FormAlert className="mt-4">{error}</FormAlert> : null}

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            aria-busy={busy}
            className="disabled:pointer-events-none disabled:opacity-50"
          >
            {busy ? 'Submitting…' : content.confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}

function getActionContent(action: PendingAction): {
  title: string
  description: string
  confirmLabel: string
} {
  switch (action.type) {
    case 'status':
      return action.nextValue
        ? {
            title: 'Activate this account?',
            description:
              'The user will be able to sign in and use the platform according to their normal permissions.',
            confirmLabel: 'Activate account',
          }
        : {
            title: 'Deactivate this account?',
            description:
              'The user will be marked inactive. The backend will reject this action for your own account or the last SuperAdmin.',
            confirmLabel: 'Deactivate account',
          }
    case 'promote':
      return {
        title: 'Promote to SuperAdmin?',
        description:
          'This grants SuperAdmin access. The backend uses the user’s phone number for this action and enforces permission rules.',
        confirmLabel: 'Promote to SuperAdmin',
      }
    case 'demote':
      return {
        title: 'Remove SuperAdmin access?',
        description:
          'This removes SuperAdmin group membership. The backend will reject self-removal and removal of the last SuperAdmin.',
        confirmLabel: 'Remove SuperAdmin',
      }
  }
}
