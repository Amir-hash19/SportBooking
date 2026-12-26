import { ArrowLeft, MapPin } from 'lucide-react'
import { useParams, useSearchParams } from 'react-router-dom'

import { DiscoveryImage } from '../components/discovery/DiscoveryImage'
import { DiscoveryPageLayout } from '../components/discovery/DiscoveryPageLayout'
import { DiscoveryPagination } from '../components/discovery/DiscoveryPagination'
import {
  DiscoveryEmptyState,
  DiscoveryErrorState,
  DiscoverySkeletonGrid,
} from '../components/discovery/DiscoveryStates'
import { PitchCard } from '../components/discovery/PitchCard'
import { ButtonLink } from '../components/ui/Button'
import { useDiscoveryDetail } from '../hooks/useDiscoveryDetail'
import { useDiscoveryList } from '../hooks/useDiscoveryList'
import { usePageTitle } from '../hooks/usePageTitle'
import { getVenue, listPitches } from '../lib/api/discovery'
import type { CustomerVenue } from '../lib/api/discovery'

const PITCH_PAGE_SIZE = 12

function parsePositiveInt(value: string | null): number | null {
  if (!value || !/^\d+$/.test(value)) return null
  const parsed = Number(value)
  return parsed > 0 ? parsed : null
}

function VenueInfoCard({ label, value }: { label: string; value: string }) {
  return (
    <section className="rounded-2xl border border-ink/10 bg-white/70 p-5">
      <h3 className="font-display text-sm font-bold uppercase tracking-[0.12em] text-moss">
        {label}
      </h3>
      <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink/85">
        {value}
      </p>
    </section>
  )
}

function VenueContent({ venue }: { venue: CustomerVenue }) {
  const infoSections = [
    { label: 'Facilities', value: venue.facilities },
    { label: 'Rules', value: venue.rules },
    { label: 'Cancellation policy', value: venue.cancellation_policy },
  ].filter((section) => section.value?.trim())

  return (
    <div className="space-y-10">
      <section className="overflow-hidden rounded-3xl border border-ink/10 bg-white/70 p-5 shadow-[0_20px_60px_-45px_rgb(10_31_22/0.55)] sm:p-6">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start">
          <DiscoveryImage
            src={venue.cover_image_url}
            alt={`${venue.venue_name} cover`}
            fallbackLabel="No venue photo yet"
            className="aspect-[16/10] w-full rounded-2xl border border-ink/10 object-cover"
          />
          <div>
            <p className="text-[0.7rem] font-semibold uppercase tracking-[0.18em] text-moss">
              Venue
            </p>
            <h1 className="mt-2 font-display text-3xl font-extrabold leading-[1.08] tracking-[-0.03em] text-ink sm:text-4xl">
              {venue.venue_name}
            </h1>
            {venue.address ? (
              <p className="mt-4 inline-flex items-start gap-2 text-sm font-medium text-stone">
                <MapPin
                  className="mt-0.5 size-4 shrink-0 text-moss"
                  aria-hidden="true"
                />
                <span>{venue.address}</span>
              </p>
            ) : null}
            {venue.description ? (
              <p className="mt-5 whitespace-pre-line text-sm leading-relaxed text-stone sm:text-base">
                {venue.description}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      {infoSections.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {infoSections.map((section) => (
            <VenueInfoCard
              key={section.label}
              label={section.label}
              value={section.value}
            />
          ))}
        </div>
      ) : null}

      <VenuePitches venueId={venue.id} venueName={venue.venue_name} />
    </div>
  )
}

function VenuePitches({ venueId, venueName }: { venueId: number; venueName: string }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const page = parsePositiveInt(searchParams.get('page')) ?? 1

  const { data, error, isLoading, reload } = useDiscoveryList(
    listPitches,
    { venue: venueId, page, page_size: PITCH_PAGE_SIZE },
    'We couldn’t load pitches for this venue. Please try again.',
  )

  function setPage(nextPage: number) {
    const params = new URLSearchParams(searchParams)
    if (nextPage > 1) params.set('page', String(nextPage))
    else params.delete('page')
    setSearchParams(params)
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-3 text-[0.7rem] font-semibold uppercase tracking-[0.22em] text-moss">
            <span className="h-px w-7 bg-moss/50" aria-hidden="true" />
            Pitches
          </span>
          <h2 className="mt-3 font-display text-2xl font-extrabold tracking-[-0.03em] text-ink sm:text-3xl">
            Pitches at {venueName}
          </h2>
        </div>
        {data && !error ? (
          <p className="text-sm text-stone">
            {data.count} {data.count === 1 ? 'pitch' : 'pitches'}
          </p>
        ) : null}
      </div>

      {error ? (
        <DiscoveryErrorState message={error} onRetry={reload} isLoading={isLoading} />
      ) : isLoading || !data ? (
        <DiscoverySkeletonGrid count={3} />
      ) : data.results.length === 0 ? (
        <DiscoveryEmptyState
          title="No pitches listed"
          description="This venue does not have any active pitches available right now."
        />
      ) : (
        <div className="space-y-8">
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.results.map((pitch) => (
              <PitchCard key={pitch.id} pitch={pitch} />
            ))}
          </div>
          {data.next !== null || data.previous !== null ? (
            <DiscoveryPagination
              count={data.count}
              page={page}
              hasNext={data.next !== null}
              hasPrevious={data.previous !== null}
              isLoading={isLoading}
              onNext={() => setPage(page + 1)}
              onPrevious={() => setPage(Math.max(1, page - 1))}
            />
          ) : null}
        </div>
      )}
    </section>
  )
}

export function VenueDetailPage() {
  const params = useParams<{ id: string }>()
  const id = params.id && /^\d+$/.test(params.id) ? Number(params.id) : null
  const { data, error, notFound, isLoading, reload } = useDiscoveryDetail(
    id,
    getVenue,
    'We couldn’t load this venue. Please try again.',
  )
  usePageTitle(data ? `${data.venue_name} — SportBooking` : 'Venue details — SportBooking')

  return (
    <DiscoveryPageLayout>
      <div className="mb-8">
        <ButtonLink
          href="/venues"
          variant="ghost"
          size="sm"
          className="mb-4 px-0 text-stone hover:bg-transparent hover:text-ink"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to venues
        </ButtonLink>
      </div>

      {notFound ? (
        <DiscoveryErrorState
          message="This venue was not found or is not available for discovery."
          onRetry={reload}
          notFound
          backHref="/venues"
        />
      ) : error ? (
        <DiscoveryErrorState
          message={error}
          onRetry={reload}
          isLoading={isLoading}
        />
      ) : isLoading || !data ? (
        <div className="space-y-6" role="status" aria-label="Loading venue">
          <div className="h-80 animate-pulse rounded-3xl bg-ink/5" />
          <DiscoverySkeletonGrid count={3} />
          <span className="sr-only">Loading venue…</span>
        </div>
      ) : (
        <VenueContent venue={data} />
      )}
    </DiscoveryPageLayout>
  )
}
