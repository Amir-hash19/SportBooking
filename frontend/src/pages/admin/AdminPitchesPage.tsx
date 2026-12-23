import { useEffect, useState } from 'react'
import {
  Eye,
  Lightbulb,
  ParkingSquare,
  RefreshCw,
  Search,
  ToggleLeft,
  ToggleRight,
  UtensilsCrossed,
  DoorOpen,
} from 'lucide-react'
import { useSearchParams } from 'react-router-dom'

import { AdminConfirmDialog, AdminDetailDialog } from '../../components/admin/AdminDialog'
import { AdminDetailField } from '../../components/admin/AdminDetailField'
import { AdminListSkeleton } from '../../components/admin/AdminListSkeleton'
import { AdminPagination } from '../../components/admin/AdminPagination'
import { BooleanStatusBadge } from '../../components/admin/AdminStatusBadge'
import { FormAlert } from '../../components/auth/FormAlert'
import { Button } from '../../components/ui/Button'
import { useAdminDetail } from '../../hooks/useAdminDetail'
import { useAdminList } from '../../hooks/useAdminList'
import { usePageTitle } from '../../hooks/usePageTitle'
import {
  getAdminPitch,
  listAdminPitches,
  listAdminVenues,
  updateAdminPitchStatus,
} from '../../lib/api/adminVenues'
import type {
  AdminPitch,
  AdminPitchDetail,
  AdminPitchListFilters,
  AdminVenue,
} from '../../lib/api/adminVenues'
import { ApiError } from '../../lib/api/client'
import { formatAdminTimestamp } from '../../lib/format/admin'
import { formatCount } from '../../lib/format/adminDashboard'
import { formatAmount } from '../../lib/format/dashboard'

type BooleanFilter = '' | 'true' | 'false'

type AmenityKey =
  | 'has_lighting'
  | 'has_changing_room'
  | 'has_parking'
  | 'has_cafeteria'

const amenityOptions: Array<{ key: AmenityKey; label: string }> = [
  { key: 'has_lighting', label: 'Lighting' },
  { key: 'has_changing_room', label: 'Changing room' },
  { key: 'has_parking', label: 'Parking' },
  { key: 'has_cafeteria', label: 'Cafeteria' },
]

type PitchAction = {
  pitch: AdminPitch
  nextValue: boolean
}

export function AdminPitchesPage() {
  usePageTitle('Pitches — SportBooking Admin')

  const [searchParams, setSearchParams] = useSearchParams()
  const venueParam = searchParams.get('venue')
  const venueId = venueParam && /^\d+$/.test(venueParam) ? Number(venueParam) : undefined

  const [venueOptions, setVenueOptions] = useState<AdminVenue[]>([])
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [activeFilter, setActiveFilter] = useState<BooleanFilter>('')
  const [sportType, setSportType] = useState('')
  const [surfaceType, setSurfaceType] = useState('')
  const [minPrice, setMinPrice] = useState('')
  const [maxPrice, setMaxPrice] = useState('')
  const [amenities, setAmenities] = useState<AmenityKey[]>([])
  const [page, setPage] = useState(1)

  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [pendingAction, setPendingAction] = useState<PitchAction | null>(null)
  const [actionBusy, setActionBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // Venue options for the venue filter (max page size supported by backend).
  useEffect(() => {
    const controller = new AbortController()
    let active = true
    listAdminVenues({ page: 1, page_size: 40 }, controller.signal)
      .then((result) => {
        if (active) setVenueOptions(result.results)
      })
      .catch(() => {
        // The venue filter still accepts an ID from a venue-detail link.
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [])

  const amenityFilters = Object.fromEntries(
    amenityOptions.map(({ key }) => [key, amenities.includes(key) ? true : undefined]),
  ) as Record<AmenityKey, boolean | undefined>

  const filters: AdminPitchListFilters = {
    page,
    search: search || undefined,
    is_active: activeFilter === '' ? undefined : activeFilter === 'true',
    venue: venueId,
    sport_type: sportType.trim() || undefined,
    surface_type: surfaceType.trim() || undefined,
    min_price:
      minPrice.trim() && Number.isFinite(Number(minPrice))
        ? Number(minPrice)
        : undefined,
    max_price:
      maxPrice.trim() && Number.isFinite(Number(maxPrice))
        ? Number(maxPrice)
        : undefined,
    ...amenityFilters,
  }

  const { data, error, isLoading, isForbidden, reload } = useAdminList(
    listAdminPitches,
    filters,
    'We couldn’t load pitches. Please try again.',
  )
  const detail = useAdminDetail<AdminPitchDetail>(
    selectedId,
    getAdminPitch,
    'We couldn’t load this pitch.',
  )

  function applySearch() {
    setPage(1)
    setSearch(searchInput.trim())
  }

  function updateVenueFilter(nextId: number | undefined) {
    const params = new URLSearchParams(searchParams)
    if (nextId === undefined) params.delete('venue')
    else params.set('venue', String(nextId))
    setSearchParams(params, { replace: true })
    setPage(1)
  }

  function toggleAmenity(key: AmenityKey) {
    setAmenities((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key],
    )
    setPage(1)
  }

  function clearFilters() {
    setSearchInput('')
    setSearch('')
    setActiveFilter('')
    setSportType('')
    setSurfaceType('')
    setMinPrice('')
    setMaxPrice('')
    setAmenities([])
    updateVenueFilter(undefined)
    setPage(1)
  }

  function openAction(pitch: AdminPitch) {
    setNotice(null)
    setActionError(null)
    setPendingAction({ pitch, nextValue: !pitch.is_active })
  }

  async function confirmAction() {
    if (!pendingAction || actionBusy) return
    setActionBusy(true)
    setActionError(null)

    try {
      const result = await updateAdminPitchStatus(pendingAction.pitch.id, {
        is_active: pendingAction.nextValue,
      })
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

  const selectedVenueName =
    venueOptions.find((venue) => venue.id === venueId)?.venue_name ??
    (venueId !== undefined ? `Venue #${venueId}` : null)

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <span className="inline-flex items-center gap-3 text-[0.7rem] font-semibold uppercase tracking-[0.22em] text-moss">
            <span className="h-px w-7 bg-moss/50" aria-hidden="true" />
            Administration
          </span>
          <h1 className="mt-4 font-display text-3xl font-extrabold tracking-[-0.03em] text-ink sm:text-4xl">
            Pitches
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-stone">
            Inspect pitches across all venues and manage their activation status.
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
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
          <div>
            <label
              htmlFor="pitch-search"
              className="block text-xs font-semibold uppercase tracking-wide text-stone"
            >
              Search
            </label>
            <div className="mt-2 flex gap-2">
              <input
                id="pitch-search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') applySearch()
                }}
                placeholder="Pitch, venue, manager"
                className="h-11 w-full rounded-full border border-ink/15 bg-cream/50 px-4 text-sm text-ink outline-none transition-colors placeholder:text-stone/70 focus:border-moss focus:ring-2 focus:ring-moss/20"
              />
              <Button
                type="button"
                variant="outline"
                onClick={applySearch}
                aria-label="Search pitches"
              >
                <Search className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>

          <div>
            <label
              htmlFor="pitch-venue-filter"
              className="block text-xs font-semibold uppercase tracking-wide text-stone"
            >
              Venue
            </label>
            <select
              id="pitch-venue-filter"
              value={venueId ?? ''}
              onChange={(e) =>
                updateVenueFilter(e.target.value ? Number(e.target.value) : undefined)
              }
              className="mt-2 h-11 w-full rounded-full border border-ink/15 bg-white/80 px-4 text-sm font-medium text-ink outline-none transition-colors focus:border-moss focus:ring-2 focus:ring-moss/20"
            >
              <option value="">All venues</option>
              {selectedVenueName && !venueOptions.some((v) => v.id === venueId) ? (
                <option value={venueId}>{selectedVenueName}</option>
              ) : null}
              {venueOptions.map((venue) => (
                <option key={venue.id} value={venue.id}>
                  {venue.venue_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="pitch-active-filter"
              className="block text-xs font-semibold uppercase tracking-wide text-stone"
            >
              Activity status
            </label>
            <select
              id="pitch-active-filter"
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
              htmlFor="pitch-sport-filter"
              className="block text-xs font-semibold uppercase tracking-wide text-stone"
            >
              Sport type (exact)
            </label>
            <input
              id="pitch-sport-filter"
              value={sportType}
              onChange={(e) => {
                setSportType(e.target.value)
                setPage(1)
              }}
              placeholder="e.g. football"
              className="mt-2 h-11 w-full rounded-full border border-ink/15 bg-white/80 px-4 text-sm text-ink outline-none transition-colors placeholder:text-stone/70 focus:border-moss focus:ring-2 focus:ring-moss/20"
            />
          </div>

          <div>
            <label
              htmlFor="pitch-surface-filter"
              className="block text-xs font-semibold uppercase tracking-wide text-stone"
            >
              Surface type (exact)
            </label>
            <input
              id="pitch-surface-filter"
              value={surfaceType}
              onChange={(e) => {
                setSurfaceType(e.target.value)
                setPage(1)
              }}
              placeholder="e.g. artificial"
              className="mt-2 h-11 w-full rounded-full border border-ink/15 bg-white/80 px-4 text-sm text-ink outline-none transition-colors placeholder:text-stone/70 focus:border-moss focus:ring-2 focus:ring-moss/20"
            />
          </div>

          <div>
            <label
              htmlFor="pitch-min-price"
              className="block text-xs font-semibold uppercase tracking-wide text-stone"
            >
              Min price / hour
            </label>
            <input
              id="pitch-min-price"
              type="number"
              min="0"
              value={minPrice}
              onChange={(e) => {
                setMinPrice(e.target.value)
                setPage(1)
              }}
              placeholder="Any"
              className="mt-2 h-11 w-full rounded-full border border-ink/15 bg-white/80 px-4 text-sm text-ink outline-none transition-colors placeholder:text-stone/70 focus:border-moss focus:ring-2 focus:ring-moss/20"
            />
          </div>

          <div>
            <label
              htmlFor="pitch-max-price"
              className="block text-xs font-semibold uppercase tracking-wide text-stone"
            >
              Max price / hour
            </label>
            <input
              id="pitch-max-price"
              type="number"
              min="0"
              value={maxPrice}
              onChange={(e) => {
                setMaxPrice(e.target.value)
                setPage(1)
              }}
              placeholder="Any"
              className="mt-2 h-11 w-full rounded-full border border-ink/15 bg-white/80 px-4 text-sm text-ink outline-none transition-colors placeholder:text-stone/70 focus:border-moss focus:ring-2 focus:ring-moss/20"
            />
          </div>

          <div className="flex flex-col justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-stone">
              Amenities
            </span>
            <div className="flex flex-wrap gap-2">
              {amenityOptions.map(({ key, label }) => {
                const selected = amenities.includes(key)
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleAmenity(key)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      selected
                        ? 'border-moss bg-lime/30 text-forest'
                        : 'border-ink/15 bg-white/80 text-stone hover:border-ink/30 hover:text-ink'
                    }`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
            Clear filters
          </Button>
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
          <h2 className="font-display text-xl font-bold text-ink">No pitches found</h2>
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
                  <th className="px-4 py-3 font-semibold">Pitch</th>
                  <th className="px-4 py-3 font-semibold">Venue & owner</th>
                  <th className="px-4 py-3 font-semibold">Details</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Created</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink/6">
                {data.results.map((pitch) => (
                  <tr key={pitch.id} className="align-top hover:bg-cream/50">
                    <td className="px-4 py-4">
                      <p className="font-semibold text-ink">{pitch.pitch_name}</p>
                      <p className="mt-0.5 text-xs text-stone">ID #{pitch.id}</p>
                    </td>
                    <td className="px-4 py-4 text-stone">
                      <p className="text-ink">{pitch.venue_name}</p>
                      <p className="mt-0.5 text-xs">
                        Owner: {`${pitch.owner_name} ${pitch.owner_last_name}`.trim()}
                      </p>
                      <p className="mt-0.5 text-xs">{pitch.owner_phone}</p>
                    </td>
                    <td className="px-4 py-4 text-stone">
                      <p className="capitalize text-ink">{pitch.sport_type}</p>
                      <p className="mt-0.5 text-xs capitalize">
                        {pitch.surface_type} · Capacity {formatCount(pitch.capacity)}
                      </p>
                      <p className="mt-0.5 text-xs">
                        {formatAmount(pitch.price_per_hour)} / hour
                        {pitch.weekend_price !== null
                          ? ` · Weekend ${formatAmount(pitch.weekend_price)}`
                          : ''}
                      </p>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex flex-wrap gap-2">
                        <BooleanStatusBadge value={pitch.is_active} />
                        {!pitch.venue_is_active ? (
                          <BooleanStatusBadge
                            value={false}
                            activeLabel="Venue active"
                            inactiveLabel="Venue inactive"
                          />
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-4 text-stone">
                      {formatAdminTimestamp(pitch.created_at)}
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedId(pitch.id)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink/15 px-3 text-xs font-semibold text-ink transition-colors hover:bg-ink/[0.04]"
                        >
                          <Eye className="size-3.5" aria-hidden="true" />
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => openAction(pitch)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink/15 px-3 text-xs font-semibold text-ink transition-colors hover:bg-ink/[0.04]"
                          title={pitch.is_active ? 'Deactivate pitch' : 'Activate pitch'}
                        >
                          {pitch.is_active ? (
                            <ToggleRight className="size-3.5" aria-hidden="true" />
                          ) : (
                            <ToggleLeft className="size-3.5" aria-hidden="true" />
                          )}
                          {pitch.is_active ? 'Deactivate' : 'Activate'}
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
          title={detail.data?.pitch_name ?? 'Pitch'}
          subtitle="Pitch details"
          isLoading={detail.isLoading}
          error={detail.error}
          onClose={() => setSelectedId(null)}
        >
          {detail.data ? <PitchDetailContent pitch={detail.data} /> : null}
        </AdminDetailDialog>
      ) : null}

      {pendingAction ? (
        <AdminConfirmDialog
          title={
            pendingAction.nextValue
              ? 'Activate this pitch?'
              : 'Deactivate this pitch?'
          }
          description={
            pendingAction.nextValue
              ? 'The pitch will be marked active and available according to its venue and schedule settings.'
              : 'The pitch will be marked inactive. Its venue status and schedules are not changed.'
          }
          subject={`${pendingAction.pitch.pitch_name} · ${pendingAction.pitch.venue_name} · ID #${pendingAction.pitch.id}`}
          confirmLabel={pendingAction.nextValue ? 'Activate pitch' : 'Deactivate pitch'}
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

function PitchDetailContent({ pitch }: { pitch: AdminPitchDetail }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <BooleanStatusBadge value={pitch.is_active} />
        <BooleanStatusBadge
          value={pitch.venue_is_active}
          activeLabel="Venue active"
          inactiveLabel="Venue inactive"
        />
        <BooleanStatusBadge
          value={pitch.venue_is_verified}
          activeLabel="Venue verified"
          inactiveLabel="Venue unverified"
        />
      </div>

      <dl className="grid gap-4 sm:grid-cols-2">
        <AdminDetailField label="Pitch ID" value={`#${pitch.id}`} />
        <AdminDetailField label="Venue" value={pitch.venue_name} />
        <AdminDetailField label="Venue ID" value={`#${pitch.venue_id}`} />
        <AdminDetailField
          label="Owner"
          value={`${pitch.owner_name} ${pitch.owner_last_name}`.trim()}
        />
        <AdminDetailField label="Owner ID" value={`#${pitch.owner_id}`} />
        <AdminDetailField label="Owner phone" value={pitch.owner_phone} />
        <AdminDetailField label="Owner email" value={pitch.owner_email || '—'} />
        <AdminDetailField label="Sport type" value={pitch.sport_type} />
        <AdminDetailField label="Surface type" value={pitch.surface_type} />
        <AdminDetailField label="Capacity" value={formatCount(pitch.capacity)} />
        <AdminDetailField
          label="Price / hour"
          value={formatAmount(pitch.price_per_hour)}
        />
        <AdminDetailField
          label="Weekend price / hour"
          value={
            pitch.weekend_price !== null
              ? formatAmount(pitch.weekend_price)
              : 'Same as standard price'
          }
        />
        <AdminDetailField label="Created" value={formatAdminTimestamp(pitch.created_at)} />
        <AdminDetailField label="Updated" value={formatAdminTimestamp(pitch.updated_at)} />
      </dl>

      <div>
        <h3 className="text-sm font-semibold text-ink">Amenities</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          <AmenityChip
            icon={Lightbulb}
            label="Lighting"
            available={pitch.has_lighting}
          />
          <AmenityChip
            icon={DoorOpen}
            label="Changing room"
            available={pitch.has_changing_room}
          />
          <AmenityChip
            icon={ParkingSquare}
            label="Parking"
            available={pitch.has_parking}
          />
          <AmenityChip
            icon={UtensilsCrossed}
            label="Cafeteria"
            available={pitch.has_cafeteria}
          />
        </div>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-ink">
          Weekly schedules ({formatCount(pitch.schedules.length)})
        </h3>
        {pitch.schedules.length === 0 ? (
          <p className="mt-2 text-sm text-stone">No schedules are configured.</p>
        ) : (
          <ul className="mt-3 divide-y divide-ink/8 rounded-2xl border border-ink/10 bg-cream/40 px-4">
            {pitch.schedules.map((schedule, index) => (
              <li
                key={`${schedule.day_of_week}-${schedule.start_time}-${index}`}
                className="flex items-center justify-between gap-3 py-2.5 text-sm"
              >
                <span className="font-medium capitalize text-ink">
                  {schedule.day_of_week}
                </span>
                <span className="text-stone">
                  {schedule.start_time.slice(0, 5)} – {schedule.end_time.slice(0, 5)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function AmenityChip({
  icon: Icon,
  label,
  available,
}: {
  icon: typeof Lightbulb
  label: string
  available: boolean
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${
        available
          ? 'border-moss/25 bg-lime/20 text-forest'
          : 'border-ink/10 bg-sand/60 text-stone'
      }`}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {label}
    </span>
  )
}
