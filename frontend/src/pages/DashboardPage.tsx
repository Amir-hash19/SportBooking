import {
  BadgeCheck,
  Bell,
  CalendarCheck,
  CalendarClock,
  Clock,
  ReceiptText,
  RefreshCw,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

import { FormAlert } from '../components/auth/FormAlert'
import { DashboardSkeleton } from '../components/dashboard/DashboardSkeleton'
import {
  NextBookingCard,
  NextBookingEmptyState,
} from '../components/dashboard/NextBookingCard'
import { StatCard } from '../components/dashboard/StatCard'
import { Footer } from '../components/layout/Footer'
import { Navbar } from '../components/layout/Navbar'
import { Button } from '../components/ui/Button'
import { Container } from '../components/ui/Container'
import { useDashboardStats } from '../hooks/useDashboardStats'
import { usePageTitle } from '../hooks/usePageTitle'
import { formatAmount } from '../lib/format/dashboard'
import { useAuth } from '../lib/auth/authContext'
import type { DashboardStats } from '../lib/api/dashboard'

type StatCardConfig = {
  label: string
  value: string
  icon: LucideIcon
  featured?: boolean
}

function buildStatCards(stats: DashboardStats): StatCardConfig[] {
  return [
    {
      label: 'Total bookings',
      value: String(stats.total_bookings),
      icon: CalendarCheck,
      featured: true,
    },
    {
      label: 'Upcoming bookings',
      value: String(stats.upcoming_bookings),
      icon: CalendarClock,
    },
    {
      label: 'Pending bookings',
      value: String(stats.pending_bookings),
      icon: Clock,
    },
    {
      label: 'Confirmed bookings',
      value: String(stats.confirmed_bookings),
      icon: BadgeCheck,
    },
    {
      label: 'Total paid',
      value: formatAmount(stats.total_paid),
      icon: ReceiptText,
    },
    {
      label: 'Unread notifications',
      value: String(stats.unread_notifications_count),
      icon: Bell,
    },
  ]
}

export function DashboardPage() {
  usePageTitle('Dashboard — SportBooking')

  const { user } = useAuth()
  const { stats, error, isLoading, reload } = useDashboardStats()

  return (
    <>
      <a
        href="#main"
        className="sr-only z-[60] rounded-full bg-ink px-4 py-2 text-sm font-semibold text-cream focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>
      <Navbar />

      <main id="main" className="min-h-dvh bg-cream pb-20 pt-28">
        <Container>
          <header className="mb-8 max-w-2xl sm:mb-10">
            <span className="inline-flex items-center gap-3 text-[0.7rem] font-semibold uppercase tracking-[0.22em] text-moss">
              <span className="h-px w-7 bg-moss/50" aria-hidden="true" />
              Dashboard
            </span>
            <h1 className="mt-5 font-display text-3xl font-extrabold leading-[1.08] tracking-[-0.03em] text-ink sm:text-4xl">
              Welcome back{user?.name ? `, ${user.name}` : ''}
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-stone sm:text-base">
              Your booking activity at a glance.
            </p>
          </header>

          {error ? (
            <div className="max-w-2xl rounded-3xl border border-ink/10 bg-white/70 p-6">
              <FormAlert>{error}</FormAlert>
              <Button type="button" className="mt-5" onClick={reload}>
                <RefreshCw className="size-4" aria-hidden="true" />
                Try again
              </Button>
            </div>
          ) : isLoading || !stats ? (
            <DashboardSkeleton />
          ) : (
            <div className="space-y-8">
              <section aria-labelledby="stats-heading">
                <h2 id="stats-heading" className="sr-only">
                  Booking statistics
                </h2>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {buildStatCards(stats).map((card) => (
                    <StatCard key={card.label} {...card} />
                  ))}
                </div>
              </section>

              {stats.next_upcoming_booking ? (
                <NextBookingCard booking={stats.next_upcoming_booking} />
              ) : (
                <NextBookingEmptyState />
              )}
            </div>
          )}
        </Container>
      </main>

      <Footer />
    </>
  )
}
