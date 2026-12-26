import { Button } from '../ui/Button'

type PageSizeControl = {
  value: number
  options: number[]
  onChange: (value: number) => void
}

type DiscoveryPaginationProps = {
  count: number
  page: number
  hasNext: boolean
  hasPrevious: boolean
  isLoading: boolean
  onNext: () => void
  onPrevious: () => void
  pageSize?: PageSizeControl
}

export function DiscoveryPagination({
  count,
  page,
  hasNext,
  hasPrevious,
  isLoading,
  onNext,
  onPrevious,
  pageSize,
}: DiscoveryPaginationProps) {
  return (
    <nav
      aria-label="Pagination"
      className="flex flex-wrap items-center justify-between gap-3 border-t border-ink/10 pt-4"
    >
      <p className="text-sm text-stone">
        <span className="font-semibold text-ink">{count}</span>{' '}
        {count === 1 ? 'result' : 'results'} · Page {page}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {pageSize ? (
          <label className="inline-flex items-center gap-2 text-xs font-medium text-stone">
            Per page
            <select
              value={pageSize.value}
              disabled={isLoading}
              onChange={(event) => pageSize.onChange(Number(event.target.value))}
              className="h-10 rounded-full border border-ink/15 bg-white px-3 text-xs font-semibold text-ink outline-none focus:border-moss focus:ring-2 focus:ring-moss/20 disabled:opacity-60"
            >
              {pageSize.options.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!hasPrevious || isLoading}
          onClick={onPrevious}
        >
          Previous
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!hasNext || isLoading}
          onClick={onNext}
        >
          Next
        </Button>
      </div>
    </nav>
  )
}
