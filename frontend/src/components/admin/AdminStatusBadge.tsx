type Tone = 'good' | 'muted' | 'brand' | 'neutral'

const styles: Record<Tone, string> = {
  good: 'border-moss/25 bg-lime/20 text-forest',
  muted: 'border-ink/10 bg-sand text-stone',
  brand: 'border-forest/20 bg-forest text-cream',
  neutral: 'border-gold/35 bg-gold/15 text-forest',
}

export function AdminStatusBadge({
  label,
  tone,
}: {
  label: string
  tone: Tone
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 text-[0.68rem] font-semibold ${styles[tone]}`}
    >
      {label}
    </span>
  )
}

export function BooleanStatusBadge({
  value,
  activeLabel = 'Active',
  inactiveLabel = 'Inactive',
}: {
  value: boolean
  activeLabel?: string
  inactiveLabel?: string
}) {
  return (
    <AdminStatusBadge
      label={value ? activeLabel : inactiveLabel}
      tone={value ? 'good' : 'muted'}
    />
  )
}
