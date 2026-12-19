import { ArrowLeft, BadgeCheck, CalendarCheck, CalendarClock, Clock, Hash, MapPin, ReceiptText, RefreshCw, Wallet } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { useParams } from 'react-router-dom'

import { FormAlert } from '../components/auth/FormAlert'
import { Footer } from '../components/layout/Footer'
import { Navbar } from '../components/layout/Navbar'
import { Button, ButtonLink } from '../components/ui/Button'
import { Container } from '../components/ui/Container'
import { useBookingDetail } from '../hooks/useBookingDetail'
import { usePageTitle } from '../hooks/usePageTitle'
import { formatAmount, formatBookingDate, formatBookingStatus, formatDuration, formatSportType, formatTime } from '../lib/format/dashboard'
import type { BookingDetail } from '../lib/api/bookings'

function Field({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-2xl border border-ink/5 bg-cream/60 p-4">
      <p className="text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-stone">{label}</p>
      <div className="mt-1.5 break-words text-sm font-semibold text-ink">{value}</div>
    </div>
  )
}

function statusClass(status: BookingDetail['status']): string {
  if (status === 'pending') return 'border-gold/30 bg-gold/15 text-forest'
  if (status === 'confirmed') return 'border-moss/20 bg-lime/25 text-forest'
  if (status === 'cancelled') return 'border-danger/20 bg-danger-soft text-danger'
  return 'border-ink/10 bg-ink/5 text-stone'
}

function VenueImage({ booking }: { booking: BookingDetail }) {
  const [failed, setFailed] = useState(false)
  if (!booking.venue_image_url || failed) {
    return (
      <div className="grid min-h-64 place-items-center rounded-2xl border border-ink/10 bg-gradient-to-br from-sand to-cream p-6 text-center">
        <div>
          <BadgeCheck className="mx-auto size-8 text-moss/50" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold text-ink/70">No venue image available</p>
        </div>
      </div>
    )
  }
  return (
    <img
      src={booking.venue_image_url}
      alt={`${booking.venue_name} venue`}
      onError={() => setFailed(true)}
      className="min-h-64 w-full rounded-2xl border border-ink/10 object-cover"
    />
  )
}

function Skeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading booking">
      <div className="animate-pulse rounded-3xl border border-ink/10 bg-white/60 p-6">
        <div className="h-64 rounded-2xl bg-ink/5" />
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="h-20 rounded-2xl bg-ink/5" />
          ))}
        </div>
      </div>
      <span className="sr-only">Loading booking…</span>
    </div>
  )
}

export function BookingDetailPage() {
  const params = useParams<{ id: string }>()
  const id = params.id && /^\d+$/.test(params.id) ? Number(params.id) : null
  const { booking, error, notFound, isLoading, reload } = useBookingDetail(id)
  usePageTitle(booking ? `Booking #${booking.id} — SportBooking` : 'Booking details — SportBooking')

  return (
    <>
      <a href="#main" className="sr-only z-[60] rounded-full bg-ink px-4 py-2 text-sm font-semibold text-cream focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to content
      </a>
      <Navbar />
      <main id="main" className="min-h-dvh bg-cream pb-20 pt-28">
        <Container>
          <div className="mb-8">
            <ButtonLink href="/dashboard" variant="ghost" size="sm" className="mb-4 px-0 text-stone hover:bg-transparent hover:text-ink">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to dashboard
            </ButtonLink>
            <h1 className="font-display text-3xl font-extrabold leading-[1.08] tracking-[-0.03em] text-ink sm:text-4xl">
              Booking details
            </h1>
          </div>

          {notFound ? (
            <div className="max-w-2xl rounded-3xl border border-ink/10 bg-white/70 p-6">
              <FormAlert>This booking was not found, or you don’t have access to it.</FormAlert>
              <ButtonLink href="/dashboard" variant="outline" className="mt-5">Go to dashboard</ButtonLink>
            </div>
          ) : error ? (
            <div className="max-w-2xl rounded-3xl border border-ink/10 bg-white/70 p-6">
              <FormAlert>{error}</FormAlert>
              <Button type="button" className="mt-5" onClick={reload}>
                <RefreshCw className="size-4" aria-hidden="true" />
                Try again
              </Button>
            </div>
          ) : isLoading || !booking ? (
            <Skeleton />
          ) : (
            <div className="space-y-6">
              <section className="overflow-hidden rounded-3xl border border-ink/10 bg-white/70 p-6 shadow-[0_20px_60px_-45px_rgb(10_31_22/0.55)]">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-[0.7rem] font-semibold uppercase tracking-[0.18em] text-moss">Booking #{booking.id}</p>
                    <h2 className="mt-1 font-display text-2xl font-extrabold tracking-[-0.03em] text-ink">{booking.venue_name}</h2>
                    <p className="mt-1 text-sm font-medium text-stone">{booking.pitch_name}</p>
                  </div>
                  <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${statusClass(booking.status)}`}>
                    {formatBookingStatus(booking.status)}
                  </span>
                </div>
                <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
                  <VenueImage booking={booking} />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Tracking code" value={<span className="inline-flex items-center gap-2"><Hash className="size-4 text-moss" />{booking.tracking_code || '—'}</span>} />
                    <Field label="Sport" value={formatSportType(booking.sport_type)} />
                    <Field label="Venue address" value={<span className="inline-flex items-start gap-2"><MapPin className="mt-0.5 size-4 shrink-0 text-moss" />{booking.venue_address ?? 'Address not provided'}</span>} />
                    <Field label="Booking date" value={<span className="inline-flex items-center gap-2"><CalendarCheck className="size-4 text-moss" />{formatBookingDate(booking.booking_date)}</span>} />
                    <Field label="Time" value={<span className="inline-flex items-center gap-2"><Clock className="size-4 text-moss" />{formatTime(booking.start_time)} – {formatTime(booking.end_time)}</span>} />
                    <Field label="Duration" value={<span className="inline-flex items-center gap-2"><CalendarClock className="size-4 text-moss" />{formatDuration(booking.duration_minutes)}</span>} />
                    <Field label="Total price" value={<span className="inline-flex items-center gap-2"><ReceiptText className="size-4 text-moss" />{formatAmount(booking.total_price)}</span>} />
                    <Field label="Payment status" value={<span className="inline-flex items-center gap-2"><Wallet className="size-4 text-moss" />{booking.payment_status ?? 'No payment'}</span>} />
                    <Field label="Payment amount" value={booking.payment_amount ? formatAmount(booking.payment_amount) : '—'} />
                    <Field label="Created" value={formatBookingDate(booking.created_at.slice(0, 10))} />
                    <Field label="Expires" value={booking.expires_at ? formatBookingDate(booking.expires_at.slice(0, 10)) : '—'} />
                    <Field label="Pitch" value={booking.pitch_name} />
                  </div>
                </div>
              </section>
            </div>
          )}
        </Container>
      </main>
      <Footer />
    </>
  )
}
