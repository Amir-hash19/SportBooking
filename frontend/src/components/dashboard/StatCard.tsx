import type { LucideIcon } from 'lucide-react'

type StatCardProps = {
  label: string
  value: string
  icon: LucideIcon
  featured?: boolean
}

export function StatCard({
  label,
  value,
  icon: Icon,
  featured = false,
}: StatCardProps) {
  return (
    <article
      className={`relative overflow-hidden rounded-3xl border p-5 shadow-[0_20px_60px_-45px_rgb(10_31_22/0.55)] ${
        featured
          ? 'border-ink bg-ink text-cream'
          : 'border-ink/10 bg-white/70 text-ink'
      }`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p
            className={`text-[0.7rem] font-semibold uppercase tracking-[0.15em] ${
              featured ? 'text-cream/60' : 'text-stone'
            }`}
          >
            {label}
          </p>
          <p className="mt-3 font-display text-3xl font-extrabold tracking-[-0.03em]">
            {value}
          </p>
        </div>
        <span
          className={`grid size-10 shrink-0 place-items-center rounded-2xl ${
            featured ? 'bg-lime text-ink' : 'bg-moss/10 text-moss'
          }`}
        >
          <Icon className="size-5" aria-hidden="true" />
        </span>
      </div>
    </article>
  )
}
