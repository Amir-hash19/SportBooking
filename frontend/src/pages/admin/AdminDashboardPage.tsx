import {
  Activity,
  BadgeCheck,
  Building2,
  CalendarCheck2,
  CalendarDays,
  CircleDollarSign,
  Clock3,
  Landmark,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

import { AdminBookingTrendChart } from '../../components/admin/AdminBookingTrendChart'
import { AdminDashboardSkeleton } from '../../components/admin/AdminDashboardSkeleton'
import { FormAlert } from '../../components/auth/FormAlert'
import { StatCard } from '../../components/dashboard/StatCard'
import { Button } from '../../components/ui/Button'
import { useAdminDashboardStats } from '../../hooks/useAdminDashboardStats'
import { usePageTitle } from '../../hooks/usePageTitle'
import type { AdminDashboardStats } from '../../lib/api/adminDashboard'
import { formatAmount, formatCount } from '../../lib/format/adminDashboard'

type Metric = {
  label: string
  value: string
  hint?: string
}

export function AdminDashboardPage() {
  usePageTitle('Dashboard — SportBooking Admin')
  const { stats, error, isLoading, reload } = useAdminDashboardStats()

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-3 text-[0.7rem] font-semibold uppercase tracking-[0.22em] text-moss">
            <span className="h-px w-7 bg-moss/50" aria-hidden="true" />
            Overview
          </span>
          <h1 className="mt-4 font-display text-3xl font-extrabold tracking-[-0.03em] text-ink sm:text-4xl">
            Admin dashboard
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-stone">
            Live platform statistics from the admin reporting API. Counts are
            aggregated server-side and reflect the current system state.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={reload}
          disabled={isLoading}
        >
          <RefreshCw
            className={isLoading ? 'size-4 animate-spin' : 'size-4'}
            aria-hidden="true"
          />
          Refresh
        </Button>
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
        <AdminDashboardSkeleton />
      ) : (
        <DashboardContent stats={stats} />
      )}
    </div>
  )
}

function DashboardContent({ stats }: { stats: AdminDashboardStats }) {
  return (
    <div className="space-y-8">
      <section aria-labelledby="overview-heading">
        <SectionTitle
          id="overview-heading"
          title="System overview"
          description="Key totals across users, bookings, venues, and applications."
        />
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Total users"
            value={formatCount(stats.users.total_users)}
            icon={Users}
            featured
          />
          <StatCard
            label="Total bookings"
            value={formatCount(stats.bookings.total_bookings)}
            icon={CalendarCheck2}
          />
          <StatCard
            label="Total venues"
            value={formatCount(stats.venues.total_venues)}
            icon={Building2}
          />
          <StatCard
            label="Pending applications"
            value={formatCount(stats.manager_applications.pending_applications)}
            icon={Clock3}
          />
        </div>
      </section>

      <section aria-labelledby="people-heading">
        <SectionTitle
          id="people-heading"
          title="Users & applications"
          description="Account health and manager-application review status."
        />
        <div className="mt-4 grid gap-6 xl:grid-cols-2">
          <BreakdownCard
            title="Users"
            icon={Users}
            metrics={[
              { label: 'Total users', value: formatCount(stats.users.total_users) },
              { label: 'Active users', value: formatCount(stats.users.active_users) },
              { label: 'Inactive users', value: formatCount(stats.users.inactive_users) },
              {
                label: 'Venue managers',
                value: formatCount(stats.users.venue_managers),
                hint: 'Users who currently own a venue.',
              },
              {
                label: 'SuperAdmins',
                value: formatCount(stats.users.super_admins),
                hint: 'Based on SuperAdmin group membership.',
              },
            ]}
          />
          <BreakdownCard
            title="Manager applications"
            icon={UserCheck}
            metrics={[
              {
                label: 'Total applications',
                value: formatCount(stats.manager_applications.total_applications),
              },
              {
                label: 'Pending',
                value: formatCount(stats.manager_applications.pending_applications),
              },
              {
                label: 'Approved',
                value: formatCount(stats.manager_applications.approved_applications),
              },
              {
                label: 'Rejected',
                value: formatCount(stats.manager_applications.rejected_applications),
              },
            ]}
          />
        </div>
      </section>

      <section aria-labelledby="inventory-heading">
        <SectionTitle
          id="inventory-heading"
          title="Venues & pitches"
          description="Inventory status across venues and their pitches."
        />
        <div className="mt-4 grid gap-6 xl:grid-cols-2">
          <BreakdownCard
            title="Venues"
            icon={Landmark}
            metrics={[
              { label: 'Total venues', value: formatCount(stats.venues.total_venues) },
              { label: 'Active venues', value: formatCount(stats.venues.active_venues) },
              { label: 'Inactive venues', value: formatCount(stats.venues.inactive_venues) },
              { label: 'Verified venues', value: formatCount(stats.venues.verified_venues) },
              {
                label: 'Unverified venues',
                value: formatCount(stats.venues.unverified_venues),
              },
            ]}
          />
          <BreakdownCard
            title="Pitches"
            icon={Building2}
            metrics={[
              { label: 'Total pitches', value: formatCount(stats.pitches.total_pitches) },
              { label: 'Active pitches', value: formatCount(stats.pitches.active_pitches) },
              {
                label: 'Inactive pitches',
                value: formatCount(stats.pitches.inactive_pitches),
              },
            ]}
          />
        </div>
      </section>

      <section aria-labelledby="bookings-heading">
        <SectionTitle
          id="bookings-heading"
          title="Bookings"
          description="Booking lifecycle totals from actual booking statuses."
        />
        <div className="mt-4 grid gap-6 xl:grid-cols-2">
          <BreakdownCard
            title="Booking status"
            icon={CalendarDays}
            metrics={[
              { label: 'Total bookings', value: formatCount(stats.bookings.total_bookings) },
              { label: 'Pending', value: formatCount(stats.bookings.pending_bookings) },
              { label: 'Confirmed', value: formatCount(stats.bookings.confirmed_bookings) },
              { label: 'Cancelled', value: formatCount(stats.bookings.cancelled_bookings) },
              { label: 'Expired', value: formatCount(stats.bookings.expired_bookings) },
            ]}
          />
          <BreakdownCard
            title="Recent activity"
            icon={Activity}
            metrics={[
              {
                label: 'Users registered today',
                value: formatCount(stats.time_based.users_registered_today),
              },
              {
                label: 'Users registered (last 7 days)',
                value: formatCount(stats.time_based.users_registered_last_7_days),
              },
              {
                label: 'Users registered (last 30 days)',
                value: formatCount(stats.time_based.users_registered_last_30_days),
              },
              {
                label: 'Bookings created today',
                value: formatCount(stats.time_based.bookings_created_today),
              },
              {
                label: 'Bookings created (last 7 days)',
                value: formatCount(stats.time_based.bookings_created_last_7_days),
              },
              {
                label: 'Bookings created (last 30 days)',
                value: formatCount(stats.time_based.bookings_created_last_30_days),
              },
            ]}
          />
        </div>
      </section>

      <section aria-labelledby="trends-heading">
        <SectionTitle
          id="trends-heading"
          title="Booking trends"
          description="Daily booking creation counts. Days with no bookings are shown as zero."
        />
        <div className="mt-4 grid gap-6 xl:grid-cols-2">
          <AdminBookingTrendChart
            title="Last 7 days"
            description="Bookings created per day (inclusive window)."
            points={stats.booking_trends.last_7_days}
          />
          <AdminBookingTrendChart
            title="Last 30 days"
            description="Bookings created per day (inclusive window)."
            points={stats.booking_trends.last_30_days}
          />
        </div>
      </section>

      <section aria-labelledby="payments-heading">
        <SectionTitle
          id="payments-heading"
          title="Payments (mock records)"
          description="Payment figures are derived from mock payment records in the current system. They are not provider-verified revenue."
        />
        <div className="mt-4 grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
          <div className="rounded-3xl border border-ink/10 bg-white/75 p-6 shadow-[0_20px_60px_-45px_rgb(10_31_22/0.55)]">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-2xl bg-moss/10 text-moss">
                <CircleDollarSign className="size-5" aria-hidden="true" />
              </span>
              <div>
                <h3 className="font-display text-lg font-bold tracking-[-0.01em] text-ink">
                  Payment records
                </h3>
                <p className="text-sm text-stone">
                  Source: <span className="font-medium text-ink">{stats.payments.data_source}</span>
                </p>
              </div>
            </div>

            <dl className="mt-6 grid gap-4 sm:grid-cols-2">
              <PaymentMetric
                label="Successful payment records"
                value={formatCount(stats.payments.successful_payment_records)}
                note="Count of records with status “success”."
              />
              <PaymentMetric
                label="Failed payment records"
                value={formatCount(stats.payments.failed_payment_records)}
                note="Count of records with status “failed”."
              />
              <PaymentMetric
                label="Pending payment records"
                value={formatCount(stats.payments.pending_payment_records)}
                note="Count of records with status “pending”."
              />
              <PaymentMetric
                label="Mock paid amount total"
                value={formatAmount(stats.payments.mock_paid_amount_total)}
                note="Sum of successful mock payment amounts. Not provider-verified revenue."
              />
              <PaymentMetric
                label="Verified revenue"
                value={formatNullableMoney(stats.payments.verified_revenue)}
                note="Unavailable: no real payment provider verification exists."
                muted={stats.payments.verified_revenue === null}
              />
              <PaymentMetric
                label="Refunded amount total"
                value={formatNullableMoney(stats.payments.refunded_amount_total)}
                note={
                  stats.payments.refunds_supported
                    ? 'Refund total reported by the API.'
                    : 'Unavailable: refund system is not supported.'
                }
                muted={stats.payments.refunded_amount_total === null}
              />
            </dl>
          </div>

          <div className="rounded-3xl border border-gold/30 bg-gold/10 p-6">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-2xl bg-white/70 text-forest">
                <ShieldCheck className="size-5" aria-hidden="true" />
              </span>
              <h3 className="font-display text-lg font-bold tracking-[-0.01em] text-ink">
                Data limitations
              </h3>
            </div>
            <ul className="mt-5 space-y-3 text-sm leading-relaxed text-ink/80">
              <li className="flex gap-3">
                <XCircle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
                <span>
                  <span className="font-semibold text-ink">Not provider verified.</span>{' '}
                  The current system uses mock payment records
                  {stats.payments.is_provider_verified ? '' : ' and no provider verification'}.
                </span>
              </li>
              <li className="flex gap-3">
                <XCircle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
                <span>
                  <span className="font-semibold text-ink">No refunds.</span>{' '}
                  Refunded totals are unavailable because refunds are not supported.
                </span>
              </li>
              <li className="flex gap-3">
                <BadgeCheck className="mt-0.5 size-4 shrink-0 text-moss" aria-hidden="true" />
                <span>
                  <span className="font-semibold text-ink">What is real:</span>{' '}
                  booking, user, venue, pitch, and application counts come from stored records.
                </span>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  )
}

function SectionTitle({
  id,
  title,
  description,
}: {
  id: string
  title: string
  description: string
}) {
  return (
    <div>
      <h2 id={id} className="font-display text-xl font-bold tracking-[-0.02em] text-ink">
        {title}
      </h2>
      <p className="mt-1 text-sm text-stone">{description}</p>
    </div>
  )
}

function BreakdownCard({
  title,
  icon: Icon,
  metrics,
}: {
  title: string
  icon: LucideIcon
  metrics: Metric[]
}) {
  return (
    <article className="rounded-3xl border border-ink/10 bg-white/75 p-6 shadow-[0_20px_60px_-45px_rgb(10_31_22/0.55)]">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-2xl bg-moss/10 text-moss">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <h3 className="font-display text-lg font-bold tracking-[-0.01em] text-ink">
          {title}
        </h3>
      </div>

      <dl className="mt-5 divide-y divide-ink/8">
        {metrics.map((metric) => (
          <div
            key={metric.label}
            className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0"
          >
            <div className="min-w-0">
              <dt className="text-sm font-medium text-ink">{metric.label}</dt>
              {metric.hint ? (
                <dd className="mt-0.5 text-xs leading-relaxed text-stone">
                  {metric.hint}
                </dd>
              ) : null}
            </div>
            <dd className="shrink-0 font-display text-lg font-bold tracking-[-0.01em] text-ink">
              {metric.value}
            </dd>
          </div>
        ))}
      </dl>
    </article>
  )
}

function PaymentMetric({
  label,
  value,
  note,
  muted = false,
}: {
  label: string
  value: string
  note: string
  muted?: boolean
}) {
  return (
    <div className="rounded-2xl border border-ink/8 bg-cream/50 p-4">
      <dt className="text-xs font-semibold uppercase tracking-[0.12em] text-stone">
        {label}
      </dt>
      <dd
        className={`mt-2 font-display text-2xl font-extrabold tracking-[-0.02em] ${
          muted ? 'text-stone' : 'text-ink'
        }`}
      >
        {value}
      </dd>
      <p className="mt-2 text-xs leading-relaxed text-stone">{note}</p>
    </div>
  )
}

function formatNullableMoney(value: string | null): string {
  if (value === null) return 'Unavailable'
  return formatAmount(value)
}

