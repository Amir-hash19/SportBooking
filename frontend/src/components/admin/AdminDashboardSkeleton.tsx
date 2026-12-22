function Block({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-2xl bg-sand/80 ${className}`} />
}

export function AdminDashboardSkeleton() {
  return (
    <div
      className="space-y-8"
      role="status"
      aria-label="Loading dashboard statistics"
      aria-busy="true"
    >
      <span className="sr-only">Loading dashboard statistics…</span>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-3xl border border-ink/10 bg-white/70 p-5">
            <Block className="h-3 w-24" />
            <Block className="mt-4 h-9 w-20" />
            <Block className="mt-4 h-3 w-32" />
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="rounded-3xl border border-ink/10 bg-white/70 p-6">
            <Block className="h-4 w-40" />
            <Block className="mt-6 h-56 w-full" />
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-3xl border border-ink/10 bg-white/70 p-6">
            <Block className="h-4 w-36" />
            <div className="mt-5 space-y-3">
              {[0, 1, 2, 3].map((j) => (
                <Block key={j} className="h-10 w-full" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
