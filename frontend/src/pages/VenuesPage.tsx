import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'

import { DiscoveryPageLayout } from '../components/discovery/DiscoveryPageLayout'
import { DiscoveryPagination } from '../components/discovery/DiscoveryPagination'
import {
  DiscoveryEmptyState,
  DiscoveryErrorState,
  DiscoverySkeletonGrid,
} from '../components/discovery/DiscoveryStates'
import { VenueCard } from '../components/discovery/VenueCard'
import { ButtonLink } from '../components/ui/Button'
import { useDiscoveryList } from '../hooks/useDiscoveryList'
import { usePageTitle } from '../hooks/usePageTitle'
import { listVenues } from '../lib/api/discovery'
import type { VenueDiscoveryFilters } from '../lib/api/discovery'

const PAGE_SIZE_OPTIONS = [8, 16, 24, 40]
const DEFAULT_PAGE_SIZE = 16

function parsePositiveInt(value: string | null): number | null {
  if (!value || !/^\d+$/.test(value)) return null
  const parsed = Number(value)
  return parsed > 0 ? parsed : null
}

export function VenuesPage() {
  usePageTitle('Venues — SportBooking')

  const [searchParams, setSearchParams] = useSearchParams()
  const page = parsePositiveInt(searchParams.get('page')) ?? 1
  const requestedPageSize = parsePositiveInt(searchParams.get('page_size'))
  const pageSize =
    requestedPageSize && PAGE_SIZE_OPTIONS.includes(requestedPageSize)
      ? requestedPageSize
      : DEFAULT_PAGE_SIZE

  const filters = useMemo<VenueDiscoveryFilters>(
    () => ({ page, page_size: pageSize }),
    [page, pageSize],
  )
  const { data, error, status, isLoading, reload } = useDiscoveryList(
    listVenues,
    filters,
    'We couldn’t load venues. Please try again.',
  )

  function updateParams(nextPage: number, nextPageSize: number) {
    const params = new URLSearchParams(searchParams)
    if (nextPage > 1) params.set('page', String(nextPage))
    else params.delete('page')
    if (nextPageSize !== DEFAULT_PAGE_SIZE)
      params.set('page_size', String(nextPageSize))
    else params.delete('page_size')
    setSearchParams(params)
  }

  return (
    <DiscoveryPageLayout>
      <div className="mb-10">
        <span className="inline-flex items-center gap-3 text-[0.7rem] font-semibold uppercase tracking-[0.22em] text-moss">
          <span className="h-px w-7 bg-moss/50" aria-hidden="true" />
          Explore
        </span>
        <h1 className="mt-4 font-display text-3xl font-extrabold leading-[1.08] tracking-[-0.03em] text-ink sm:text-4xl lg:text-[2.9rem]">
          Find your venue
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-stone">
          Browse verified venues and explore their pitches, facilities, and
          hourly rates.
        </p>
      </div>

      {error ? (
        <div className="space-y-4">
          <DiscoveryErrorState
            message={error}
            onRetry={reload}
            isLoading={isLoading}
          />
          {status === 401 ? (
            <ButtonLink href="/login" variant="outline">
              Log in
            </ButtonLink>
          ) : null}
        </div>
      ) : isLoading || !data ? (
        <DiscoverySkeletonGrid count={pageSize >= 24 ? 6 : 4} />
      ) : data.results.length === 0 ? (
        <DiscoveryEmptyState
          title="No venues available yet"
          description="There are no verified venues to show right now. Please check back soon."
          action={
            <ButtonLink href="/" variant="outline">
              Back to home
            </ButtonLink>
          }
        />
      ) : (
        <div className="space-y-8">
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.results.map((venue) => (
              <VenueCard key={venue.id} venue={venue} />
            ))}
          </div>
          <DiscoveryPagination
            count={data.count}
            page={page}
            hasNext={data.next !== null}
            hasPrevious={data.previous !== null}
            isLoading={isLoading}
            onNext={() => updateParams(page + 1, pageSize)}
            onPrevious={() => updateParams(Math.max(1, page - 1), pageSize)}
            pageSize={{
              value: pageSize,
              options: PAGE_SIZE_OPTIONS,
              onChange: (value) => updateParams(1, value),
            }}
          />
        </div>
      )}
    </DiscoveryPageLayout>
  )
}
