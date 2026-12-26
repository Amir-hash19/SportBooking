export function AdminDetailField({
  label,
  value,
}: {
  label: string
  value: React.ReactNode
}) {
  return (
    <div className="rounded-2xl border border-ink/8 bg-cream/50 px-4 py-3">
      <dt className="text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-stone">
        {label}
      </dt>
      <dd className="mt-1 break-words text-sm font-medium text-ink">{value}</dd>
    </div>
  )
}

export function AdminLongTextField({
  label,
  value,
}: {
  label: string
  value: string | null | undefined
}) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-ink">{label}</h3>
      <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-stone">
        {value?.trim() || 'Not provided'}
      </p>
    </div>
  )
}
