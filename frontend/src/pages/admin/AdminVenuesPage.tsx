import { useState } from 'react'
import {
  BadgeCheck,
  Building2,
  Eye,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldOff,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react'
import { Link } from 'react-router-dom'

import { AdminConfirmDialog, AdminDetailDialog } from '../../components/admin/AdminDialog'
import { AdminDetailField, AdminLongTextField } from '../../components/admin/AdminDetailField'
import { AdminListSkeleton } from '../../components/admin/AdminListSkeleton'
import { AdminPagination } from '../../components/admin/AdminPagination'
import { BooleanStatusBadge } from '../../components/admin/AdminStatusBadge'
import { FormAlert } from '../../components/auth/FormAlert'
import { Button } from '../../components/ui/Button'
import { useAdminDetail } from '../../hooks/useAdminDetail'
import { useAdminList } from '../../hooks/useAdminList'
import { usePageTitle } from '../../hooks/usePageTitle'
import {
  getAdminVenue,
  listAdminVenues,
  updateAdminVenueStatus,
} from '../../lib/api/adminVenues'
import type {
  AdminVenue,
  AdminVenueDetail,
  AdminVenueStatusPayload,
  AdminVenueListFilters,
} from '../../lib/api/adminVenues'
import { ApiError } from '../../lib/api/client'
import { formatAdminTimestamp } from '../../lib/format/admin'
import { formatCount } from '../../lib/format/adminDashboard'

type BooleanFilter = '' | 'true' | 'false'

type VenueAction = {
  venue: AdminVenue
  payload: AdminVenueStatusPayload
  title: string
  description: string
  confirmLabel: string
}

function buildAction(venue: AdminVenue, field: 'is_active' | 'is_verified'): VenueAction {
  const current = venue[field]
  const next = !current
  if (field === 'is_active') {
    return {
      venue,
      payload: { is_active: next },
      title: next ? 'Activate this venue?' : 'Deactivate this venue?',
      description: next
        ? 'The venue will be marked active in the system. Verification status is separate and is not changed.'
        : 'The venue will be marked inactive. Verification status is separate and is not changed.',
      confirmLabel: next ? 'Activate venue' : 'Deactivate venue',
    }
  }
  return {
    venue,
    payload: { is_verified: next },
    title: next ? 'Verify this venue?' : 'Unverify this venue?',
    description: next
      ? 'The venue will be marked verified. Activation status is separate and is not changed.'
      : 'The venue will be marked unverified. Activation status is separate and is not changed.',
    confirmLabel: next ? 'Verify venue' : 'Unverify venue',
  }
}

export function AdminVenuesPage() {
  usePageTitle('Venues — SportBooking Admin')

  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [activeFilter, setActiveFilter] = useState<BooleanFilter>('')
  const [verifiedFilter, setVerifiedFilter] = useState<BooleanFilter>('')
  const [page, setPage] = useState(1)

  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [pendingAction, setPendingAction] = useState<VenueAction | null>(null)
  const [actionBusy, setActionBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const filters: AdminVenueListFilters = {
    page,
    search: search || undefined,
    is_active: activeFilter === '' ? undefined : activeFilter === 'true',
    is_verified: verifiedFilter === '' ? undefined : verifiedFilter === 'true',
  }

  const { data, error, isLoading, isForbidden, reload } = useAdminList(
    listAdminVenues,
    filters,
    'We couldn’t load venues. Please try again.',
  )
  const detail = useAdminDetail<AdminVenueDetail>(
    selectedId,
    getAdminVenue,
    'We couldn’t load this venue.',
  )

  function applySearch() {
    setPage(1)
    setSearch(searchInput.trim())
  }

  function clearFilters() {
    setSearchInput('')
    setSearch('')
    setActiveFilter('')
    setVerifiedFilter('')
    setPage(1)
  }

  function openAction(action: VenueAction) {
    setNotice(null)
    setActionError(null)
    setPendingAction(action)
  }

  async function confirmAction() {
    if (!pendingAction || actionBusy) return
    setActionBusy(true)
    setActionError(null)

    try {
      const result = await updateAdminVenueStatus(
        pendingAction.venue.id,
        pendingAction.payload,
      )
      setPendingAction(null)
      setNotice(result.message)
      reload()
      if (selectedId !== null) detail.reload()
    } catch (cause: unknown) {
      setActionError(
        cause instanceof ApiError
          ? cause.message
          : 'The status change could not be completed. Please try again.',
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
            Venues
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-stone">
            Review venues, manager contact details, activation, and verification status.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={reload}
          disabled={isLoading}
        >
          <RefreshCw
            className={isLoading ? 'size-4 animate-spin' : 'size-4'}
            aria-hidden="true"
          />
          Refresh
        </Button>
      </header>

      <section className="rounded-3xl border border-ink/10 bg-white/70 p-5 shadow-[0_20px_60px_-45px_rgb(10_31_22/0.55)]">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_170px_170px_auto] lg:items-end">
          <div>
            <label
              htmlFor="venue-search"
              className="block text-xs font-semibold uppercase tracking-wide text-stone"
            >
              Search
            </label>
            <div className="mt-2 flex gap-2">
              <input
                id="venue-search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') applySearch()
                }}
                placeholder="Venue, address, phone, manager"
                className="h-11 w-full rounded-full border border-ink/15 bg-cream/50 px-4 text-sm text-ink outline-none transition-colors placeholder:text-stone/70 focus:border-moss focus:ring-2 focus:ring-moss/20"
              />
              <Button
                type="button"
                variant="outline"
                onClick={applySearch}
                aria-label="Search venues"
              >
                <Search className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>

          <div>
            <label
              htmlFor="venue-active-filter"
              className="block text-xs font-semibold uppercase tracking-wide text-stone"
            >
              Activity status
            </label>
            <select
              id="venue-active-filter"
              value={activeFilter}
              onChange={(e) => {
                setActiveFilter(e.target.value as BooleanFilter)
                setPage(1)
              }}
              className="mt-2 h-11 w-full rounded-full border border-ink/15 bg-white/80 px-4 text-sm font-medium text-ink outline-none transition-colors focus:border-moss focus:ring-2 focus:ring-moss/20"
            >
              <option value="">All statuses</option>
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="venue-verified-filter"
              className="block text-xs font-semibold uppercase tracking-wide text-stone"
            >
              Verification
            </label>
            <select
              id="venue-verified-filter"
              value={verifiedFilter}
              onChange={(e) => {
                setVerifiedFilter(e.target.value as BooleanFilter)
                setPage(1)
              }}
              className="mt-2 h-11 w-full rounded-full border border-ink/15 bg-white/80 px-4 text-sm font-medium text-ink outline-none transition-colors focus:border-moss focus:ring-2 focus:ring-moss/20"
            >
              <option value="">All</option>
              <option value="true">Verified</option>
              <option value="false">Unverified</option>
            </select>
          </div>

          <div>
            <Button type="button" variant="ghost" onClick={clearFilters}>
              Clear
            </Button>
          </div>
        </div>
      </section>

      {notice ? (
        <FormAlert tone="success" className="max-w-2xl">
          {notice}
        </FormAlert>
      ) : null}

      {isForbidden ? (
        <div className="max-w-2xl rounded-3xl border border-ink/10 bg-white/70 p-6">
          <FormAlert>{error}</FormAlert>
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
        <AdminListSkeleton />
      ) : data.results.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-ink/15 bg-white/50 px-6 py-16 text-center">
          <h2 className="font-display text-xl font-bold text-ink">No venues found</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-stone">
            Try a different search term or clear the current filters.
          </p>
          <Button
            type="button"
            variant="outline"
            className="mt-5"
            onClick={clearFilters}
          >
            Clear filters
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-3xl border border-ink/10 bg-white/75 shadow-[0_20px_60px_-45px_rgb(10_31_22/0.55)]">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-ink/10 bg-sand/60 text-xs uppercase tracking-[0.12em] text-stone">
                <tr>
                  <th className="px-4 py-3 font-semibold">Venue</th>
                  <th className="px-4 py-3 font-semibold">Manager</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Created</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink/6">
                {data.results.map((venue) => (
                  <tr key={venue.id} className="align-top hover:bg-cream/50">
                    <td className="px-4 py-4">
                      <p className="font-semibold text-ink">{venue.venue_name}</p>
                      <p className="mt-0.5 text-xs text-stone">
                        ID #{venue.id} · {venue.address}
                      </p>
                      <p className="mt-0.5 text-xs text-stone">{venue.phone}</p>
                    </td>
                    <td className="px-4 py-4 text-stone">
                      <p className="text-ink">
                        {`${venue.manager_name} ${venue.manager_last_name}`.trim()}
                      </p>
                      <p className="mt-0.5 text-xs">{venue.manager_phone}</p>
                      <p className="mt-0.5 break-all text-xs">
                        {venue.manager_email || '—'}
                      </p>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex flex-wrap gap-2">
                        <BooleanStatusBadge value={venue.is_active} />
                        <BooleanStatusBadge
                          value={venue.is_verified}
                          activeLabel="Verified"
                          inactiveLabel="Unverified"
                        />
                      </div>
                    </td>
                    <td className="px-4 py-4 text-stone">
                      {formatAdminTimestamp(venue.created_at)}
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedId(venue.id)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink/15 px-3 text-xs font-semibold text-ink transition-colors hover:bg-ink/[0.04]"
                        >
                          <Eye className="size-3.5" aria-hidden="true" />
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => openAction(buildAction(venue, 'is_active'))}
                          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink/15 px-3 text-xs font-semibold text-ink transition-colors hover:bg-ink/[0.04]"
                          title={venue.is_active ? 'Deactivate venue' : 'Activate venue'}
                        >
                          {venue.is_active ? (
                            <ToggleRight className="size-3.5" aria-hidden="true" />
                          ) : (
                            <ToggleLeft className="size-3.5" aria-hidden="true" />
                          )}
                          {venue.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openAction(buildAction(venue, 'is_verified'))}
                          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink/15 px-3 text-xs font-semibold text-ink transition-colors hover:bg-ink/[0.04]"
                          title={venue.is_verified ? 'Unverify venue' : 'Verify venue'}
                        >
                          {venue.is_verified ? (
                            <ShieldOff className="size-3.5" aria-hidden="true" />
                          ) : (
                            <ShieldCheck className="size-3.5" aria-hidden="true" />
                          )}
                          {venue.is_verified ? 'Unverify' : 'Verify'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <AdminPagination
            count={data.count}
            page={page}
            hasNext={data.next !== null}
            hasPrevious={data.previous !== null}
            isLoading={isLoading}
            onNext={() => setPage((current) => current + 1)}
            onPrevious={() => setPage((current) => Math.max(1, current - 1))}
          />
        </div>
      )}

      {selectedId !== null ? (
        <AdminDetailDialog
          title={detail.data?.venue_name ?? 'Venue'}
          subtitle="Venue details"
          isLoading={detail.isLoading}
          error={detail.error}
          onClose={() => setSelectedId(null)}
        >
          {detail.data ? (
            <VenueDetailContent
              venue={detail.data}
              onClose={() => setSelectedId(null)}
            />
          ) : null}
        </AdminDetailDialog>
      ) : null}

      {pendingAction ? (
        <AdminConfirmDialog
          title={pendingAction.title}
          description={pendingAction.description}
          subject={`${pendingAction.venue.venue_name} · ID #${pendingAction.venue.id}`}
          confirmLabel={pendingAction.confirmLabel}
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

function VenueDetailContent({
  venue,
  onClose,
}: {
  venue: AdminVenueDetail
  onClose: () => void
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <BooleanStatusBadge value={venue.is_active} />
        <BooleanStatusBadge
          value={venue.is_verified}
          activeLabel="Verified"
          inactiveLabel="Unverified"
        />
      </div>

      <dl className="grid gap-4 sm:grid-cols-2">
        <AdminDetailField label="Venue ID" value={`#${venue.id}`} />
        <AdminDetailField label="Slug" value={venue.slug} />
        <AdminDetailField label="Phone" value={venue.phone} />
        <AdminDetailField label="Address" value={venue.address} />
        <AdminDetailField label="Manager ID" value={`#${venue.manager_id}`} />
        <AdminDetailField
          label="Manager"
          value={`${venue.manager_name} ${venue.manager_last_name}`.trim()}
        />
        <AdminDetailField label="Manager phone" value={venue.manager_phone} />
        <AdminDetailField label="Manager email" value={venue.manager_email || '—'} />
        <AdminDetailField label="Created" value={formatAdminTimestamp(venue.created_at)} />
        <AdminDetailField label="Updated" value={formatAdminTimestamp(venue.updated_at)} />
      </dl>

      <AdminLongTextField label="Description" value={venue.description} />
      <AdminLongTextField label="Facilities" value={venue.facilities} />
      <AdminLongTextField label="Rules" value={venue.rules} />
      <AdminLongTextField
        label="Cancellation policy"
        value={venue.cancellation_policy}
      />

      <div className="rounded-2xl border border-ink/10 bg-cream/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Building2 className="size-4 text-moss" aria-hidden="true" />
            <h3 className="font-display text-sm font-bold text-ink">
              Pitches ({formatCount(venue.pitches.length)})
            </h3>
          </div>
          <Link
            to={`/admin/pitches?venue=${venue.id}`}
            onClick={onClose}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink/15 bg-white px-3 text-xs font-semibold text-ink transition-colors hover:bg-ink/[0.04]"
          >
            View pitches in admin
          </Link>
        </div>

        {venue.pitches.length === 0 ? (
          <p className="mt-3 text-sm text-stone">No pitches are registered for this venue.</p>
        ) : (
          <ul className="mt-3 divide-y divide-ink/8">
            {venue.pitches.map((pitch) => (
              <li
                key={pitch.id}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"
              >
                <div className="flex items-center gap-2">
                  <span className="font-medium text-ink">{pitch.pitch_name}</span>
                  <span className="text-xs capitalize text-stone">
                    {pitch.sport_type}
                  </span>
                </div>
                <BooleanStatusBadge value={pitch.is_active} />
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex items-center gap-2 text-xs text-stone">
        <BadgeCheck className="size-4 text-moss" aria-hidden="true" />
        <span>
          Activation and verification are separate statuses; update them with the
          status actions in the venue list.
        </span>
      </div>
    </div>
  )
}
