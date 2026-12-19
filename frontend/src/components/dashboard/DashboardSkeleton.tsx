function CardSkeleton() {
  return (
    <div
      className="h-32 animate-pulse rounded-3xl border border-ink/10 bg-white/60"
      aria-hidden="true"
    />
  )
}

export function DashboardSkeleton() {
  return (
    <div
      className="space-y-8"
      role="status"
      aria-label="Loading your dashboard"
    >
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <CardSkeleton key={index} />
        ))}
      </div>

      <div className="grid animate-pulse gap-6 rounded-3xl border border-ink/10 bg-white/60 p-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="h-56 rounded-2xl bg-ink/5" />
        <div className="space-y-4 py-2">
          <div className="h-4 w-24 rounded-full bg-ink/5" />
          <div className="h-8 w-3/4 rounded-full bg-ink/5" />
          <div className="h-4 w-1/2 rounded-full bg-ink/5" />
          <div className="grid gap-3 pt-3 sm:grid-cols-2">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="h-16 rounded-2xl bg-ink/5" />
            ))}
          </div>
        </div>
      </div>

      <span className="sr-only">Loading your dashboard…</span>
    </div>
  )
}
