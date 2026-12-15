const numberFormatter = new Intl.NumberFormat('en-US')

/** The API has no currency field, so values are grouped but not mislabelled. */
export function formatAmount(value: string): string {
  const amount = Number(value)
  return Number.isFinite(amount) ? numberFormatter.format(amount) : value
}

export function formatBookingDate(value: string): string {
  const date = new Date(`${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value

  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

export function formatTime(value: string): string {
  return value.slice(0, 5)
}

export function formatDuration(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '—'

  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (!hours) return `${rest} min`
  return rest ? `${hours}h ${rest}m` : `${hours}h`
}

export function formatSportType(value: string): string {
  if (!value) return '—'
  return value.charAt(0).toUpperCase() + value.slice(1)
}

export function formatBookingStatus(value: string): string {
  if (!value) return '—'
  return value.charAt(0).toUpperCase() + value.slice(1)
}
