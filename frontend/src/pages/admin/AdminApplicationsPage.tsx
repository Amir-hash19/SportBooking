import { useState } from 'react'
import { Inbox, RefreshCw } from 'lucide-react'

import { ApplicationStatusBadge } from '../../components/admin/ApplicationStatusBadge'
import { FormAlert } from '../../components/auth/FormAlert'
import { Button, ButtonLink } from '../../components/ui/Button'
import { useManagerApplications } from '../../hooks/useManagerApplications'
import { usePageTitle } from '../../hooks/usePageTitle'
import type { ManagerApplicationStatus } from '../../lib/api/adminApplications'
import { formatAdminTimestamp } from '../../lib/format/admin'

const statusOptions: Array<{
  value: ManagerApplicationStatus | ''
  label: string
}> = [
  { value: '', label: 'All statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
]

export function AdminApplicationsPage() {
  usePageTitle('Manager applications — SportBooking Admin')

  const [status, setStatus] = useState<ManagerApplicationStatus | ''>('')
  const [page, setPage] = useState(1)
  const { data, error, isLoading, isForbidden, reload } =
    useManagerApplications(status, page)

  function changeStatus(value: ManagerApplicationStatus | '') {
    setStatus(value)
    setPage(1)
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-3 text-[0.7rem] font-semibold uppercase tracking-[0.22em] text-moss">
            <span className="h-px w-7 bg-moss/50" aria-hidden="true" />
            Review queue
          </span>
          <h1 className="mt-4 font-display text-3xl font-extrabold tracking-[-0.03em] text-ink sm:text-4xl">
            Manager applications
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-stone">
            Review venue manager requests submitted from user accounts.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label
              htmlFor="application-status-filter"
              className="block text-xs font-semibold uppercase tracking-wide text-stone"
            >
              Status
            </label>
            <select
              id="application-status-filter"
              value={status}
              onChange={(event) =>
                changeStatus(event.target.value as ManagerApplicationStatus | '')
              }
              className="mt-2 h-11 rounded-full border border-ink/15 bg-white/80 px-4 text-sm font-medium text-ink outline-none transition-colors focus:border-moss focus:ring-2 focus:ring-moss/20"
            >
              {statusOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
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
        </div>
      </header>

      {isForbidden ? (
        <div className="max-w-2xl rounded-3xl border border-ink/10 bg-white/70 p-6">
          <FormAlert>{error}</FormAlert>
          <ButtonLink href="/dashboard" variant="outline" className="mt-5">
            Back to dashboard
          </ButtonLink>
        </div>
      ) : error ? (
        <div className="max-w-2xl rounded-3xl border border-ink/10 bg-white/70 p-6">
          <FormAlert>{error}</FormAlert>
          <Button type="button" className="mt-5" onClick={reload}>
            <RefreshCw className="size-4" aria-hidden="true" />
            Try again
          </Button>
        </div>
      ) : isLoading || !data ? (
        <ApplicationListSkeleton />
      ) : data.results.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-ink/15 bg-white/50 px-6 py-16 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-sand text-stone">
            <Inbox className="size-6" aria-hidden="true" />
          </span>
          <h2 className="mt-4 font-display text-xl font-bold text-ink">
            No applications found
          </h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-stone">
            {status
              ? 'There are no applications with this status right now.'
              : 'No venue manager applications have been submitted yet.'}
          </p>
          {status ? (
            <Button
              type="button"
              variant="outline"
              className="mt-5"
              onClick={() => changeStatus('')}
            >
              Clear filter
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-8">
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm text-stone">
              <span className="font-semibold text-ink">{data.count}</span>{' '}
              {data.count === 1 ? 'application' : 'applications'}
            </p>
            <p className="text-sm text-stone">Page {page}</p>
          </div>

          <ul className="space-y-3">
            {data.results.map((application) => (
              <li
                key={application.id}
                className="rounded-2xl border border-ink/10 bg-white/75 p-5 shadow-[0_18px_50px_-45px_rgb(10_31_22/0.6)] transition-colors hover:border-moss/30"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <h2 className="font-display text-lg font-bold tracking-[-0.01em] text-ink">
                        {application.user.full_name}
                      </h2>
                      <span className="text-xs font-medium text-stone">
                        #{application.id}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-sm text-stone">
                      {application.user.phone_number}
                      {application.user.email ? ` · ${application.user.email}` : ''}
                    </p>
                  </div>
                  <ApplicationStatusBadge status={application.status} />
                </div>

                <dl className="mt-5 grid gap-4 border-t border-ink/5 pt-4 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-stone">
                      Submitted
                    </dt>
                    <dd className="mt-1 text-ink">
                      {formatAdminTimestamp(application.created_at)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-stone">
                      Reviewed by
                    </dt>
                    <dd className="mt-1 text-ink">
                      {application.reviewed_by ?? 'Not reviewed'}
                    </dd>
                    <dd className="mt-0.5 text-xs text-stone">
                      {formatAdminTimestamp(application.reviewed_at)}
                    </dd>
                  </div>
                  <div className="sm:col-span-1">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-stone">
                      Review note
                    </dt>
                    <dd className="mt-1 line-clamp-2 text-ink">
                      {application.review_note || '—'}
                    </dd>
                  </div>
                </dl>

                <div className="mt-5 flex justify-end">
                  <ButtonLink
                    href={`/admin/applications/${application.id}`}
                    variant="outline"
                    size="sm"
                  >
                    View details
                  </ButtonLink>
                </div>
              </li>
            ))}
          </ul>

          <nav
            aria-label="Application pagination"
            className="flex items-center justify-between gap-3 border-t border-ink/10 pt-6"
          >
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!data.previous || isLoading}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              Previous
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!data.next || isLoading}
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </Button>
          </nav>
        </div>
      )}
    </div>
  )
}

function ApplicationListSkeleton() {
  return (
    <div role="status" aria-label="Loading manager applications" aria-busy="true">
      <span className="sr-only">Loading manager applications…</span>
      <div className="space-y-3">
        {[0, 1, 2, 3].map((item) => (
          <div
            key={item}
            className="animate-pulse rounded-2xl border border-ink/10 bg-white/70 p-5"
          >
            <div className="h-5 w-1/3 rounded bg-sand" />
            <div className="mt-3 h-4 w-1/2 rounded bg-sand/80" />
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <div className="h-10 rounded bg-sand/70" />
              <div className="h-10 rounded bg-sand/70" />
              <div className="h-10 rounded bg-sand/70" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
