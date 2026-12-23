export function AdminListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading records" aria-busy="true">
      <span className="sr-only">Loading records…</span>
      <div className="overflow-hidden rounded-3xl border border-ink/10 bg-white/70">
        {Array.from({ length: rows }, (_, i) => (
          <div
            key={i}
            className="flex gap-4 border-b border-ink/6 px-4 py-4 last:border-b-0"
          >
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
