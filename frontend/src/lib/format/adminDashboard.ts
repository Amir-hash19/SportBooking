export const numberFormatter = new Intl.NumberFormat('en-US')

export function formatCount(value: number): string {
  return numberFormatter.format(value)
}

export function formatAmount(value: string | null): string {
  if (value === null) return 'Unavailable'
  const amount = Number(value)
  return Number.isFinite(amount) ? numberFormatter.format(amount) : value
}

export function formatTrendDate(value: string): string {
  const date = new Date(`${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
  }).format(date)
}

export function formatTrendDateLong(value: string): string {
  const date = new Date(`${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(date)
}
