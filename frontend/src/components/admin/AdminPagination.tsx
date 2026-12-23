import { Button } from '../ui/Button'

export function AdminPagination({
  count,
  page,
  hasNext,
  hasPrevious,
  isLoading,
  onNext,
  onPrevious,
}: {
  count: number
  page: number
  hasNext: boolean
  hasPrevious: boolean
  isLoading: boolean
  onNext: () => void
  onPrevious: () => void
}) {
  return (
    <nav
      aria-label="Pagination"
      className="flex flex-wrap items-center justify-between gap-3 border-t border-ink/10 pt-4"
    >
      <p className="text-sm text-stone">
        <span className="font-semibold text-ink">{count}</span>{' '}
        {count === 1 ? 'result' : 'results'} · Page {page}
      </p>
      <div className="flex gap-2">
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
