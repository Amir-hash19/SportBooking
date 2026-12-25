import { RefreshCw, SearchX } from 'lucide-react'
import type { ReactNode } from 'react'

import { FormAlert } from '../auth/FormAlert'
import { Button, ButtonLink } from '../ui/Button'

export function DiscoverySkeletonGrid({ count = 6 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-label="Loading results"
      className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
    >
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className="overflow-hidden rounded-3xl border border-ink/10 bg-white/70"
        >
          <div className="aspect-[16/10] animate-pulse bg-ink/5" />
          <div className="space-y-3 p-5">
            <div className="h-5 w-2/3 animate-pulse rounded-lg bg-ink/5" />
            <div className="h-4 w-1/2 animate-pulse rounded-lg bg-ink/5" />
            <div className="h-4 w-full animate-pulse rounded-lg bg-ink/5" />
            <div className="h-4 w-4/5 animate-pulse rounded-lg bg-ink/5" />
          </div>
        </div>
      ))}
      <span className="sr-only">Loading…</span>
    </div>
  )
}

export function DiscoveryEmptyState({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="rounded-3xl border border-dashed border-ink/15 bg-white/50 px-6 py-16 text-center">
      <SearchX className="mx-auto size-8 text-moss/50" aria-hidden="true" />
      <h2 className="mt-4 font-display text-xl font-bold text-ink">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-stone">
        {description}
      </p>
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  )
}

export function DiscoveryErrorState({
  message,
  onRetry,
  notFound = false,
  backHref,
  isLoading = false,
}: {
  message: string
  onRetry: () => void
  notFound?: boolean
  backHref?: string
  isLoading?: boolean
}) {
  return (
    <div className="max-w-2xl rounded-3xl border border-ink/10 bg-white/70 p-6">
      <FormAlert>{message}</FormAlert>
      <div className="mt-5 flex flex-wrap gap-3">
        {!notFound ? (
          <Button type="button" onClick={onRetry} disabled={isLoading}>
            <RefreshCw
              className={isLoading ? 'size-4 animate-spin' : 'size-4'}
              aria-hidden="true"
            />
            Try again
          </Button>
        ) : null}
        {backHref ? (
          <ButtonLink href={backHref} variant="outline">
            Back to venues
          </ButtonLink>
        ) : null}
      </div>
    </div>
  )
}
