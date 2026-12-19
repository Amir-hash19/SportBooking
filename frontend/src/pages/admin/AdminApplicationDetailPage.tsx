import { useCallback, useState } from 'react'
import {
  ArrowLeft,
  CheckCircle2,
  RefreshCw,
  XCircle,
} from 'lucide-react'
import { useParams } from 'react-router-dom'

import { ApplicationStatusBadge } from '../../components/admin/ApplicationStatusBadge'
import { ReviewConfirmationDialog } from '../../components/admin/ReviewConfirmationDialog'
import { FormAlert } from '../../components/auth/FormAlert'
import { Button, ButtonLink } from '../../components/ui/Button'
import { useManagerApplicationDetail } from '../../hooks/useManagerApplicationDetail'
import { usePageTitle } from '../../hooks/usePageTitle'
import type { ReviewDecision } from '../../lib/api/adminApplications'
import { formatAdminTimestamp } from '../../lib/format/admin'

export function AdminApplicationDetailPage() {
  usePageTitle('Application details — SportBooking Admin')

  const { id } = useParams()
  const applicationId = id && /^\d+$/.test(id) ? Number(id) : null
  const {
    application,
    error,
    errorStatus,
    isLoading,
    isReviewing,
    reload,
    review,
    reviewError,
    reviewFieldErrors,
    reviewSuccess,
    clearReviewFeedback,
  } = useManagerApplicationDetail(applicationId)

  const [decision, setDecision] = useState<ReviewDecision | null>(null)

  const closeDialog = useCallback(() => setDecision(null), [])

  async function handleConfirm(note: string) {
    if (!decision) return

    const succeeded = await review({
      status: decision,
      review_note: note.trim() || undefined,
    })
    if (succeeded) closeDialog()
  }

  function openDialog(nextDecision: ReviewDecision) {
    clearReviewFeedback()
    setDecision(nextDecision)
  }

  if (applicationId === null) {
    return (
      <ProblemState
        title="Invalid application"
        message="That application reference is not valid."
      />
    )
  }

  if (errorStatus === 403) {
    return (
      <ProblemState
        title="Access denied"
        message="You do not have permission to view this application."
      />
    )
  }

  if (errorStatus === 404) {
    return (
      <ProblemState
        title="Application not found"
        message="This application may have been removed or the link is incorrect."
      />
    )
  }

  if (error) {
    return (
      <div className="max-w-2xl rounded-3xl border border-ink/10 bg-white/70 p-6">
        <FormAlert>{error}</FormAlert>
        <Button type="button" className="mt-5" onClick={reload}>
          <RefreshCw className="size-4" aria-hidden="true" />
          Try again
        </Button>
      </div>
    )
  }

  if (isLoading && !application) return <DetailSkeleton />

  if (!application) return <DetailSkeleton />

  const canApprove = application.status === 'pending'
  const canReject =
    application.status === 'pending' || application.status === 'approved'

  return (
    <div className="space-y-7">
      <ButtonLink href="/admin/applications" variant="ghost" size="sm">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to applications
      </ButtonLink>

      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-[0.7rem] font-semibold uppercase tracking-[0.22em] text-moss">
            Application #{application.id}
          </p>
          <h1 className="mt-3 font-display text-3xl font-extrabold tracking-[-0.03em] text-ink">
            {application.user.full_name}
          </h1>
          <p className="mt-2 text-sm text-stone">
            Submitted {formatAdminTimestamp(application.created_at)}
          </p>
        </div>
        <ApplicationStatusBadge status={application.status} />
      </header>

      {reviewSuccess ? <FormAlert tone="success">{reviewSuccess}</FormAlert> : null}
      {reviewError ? <FormAlert>{reviewError}</FormAlert> : null}

      <section
        aria-labelledby="applicant-heading"
        className="rounded-2xl border border-ink/10 bg-white/75 p-6"
      >
        <h2
          id="applicant-heading"
          className="font-display text-xl font-bold tracking-[-0.01em] text-ink"
        >
          Applicant
        </h2>
        <dl className="mt-5 grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          <DetailField label="Full name" value={application.user.full_name} />
          <DetailField label="Phone number" value={application.user.phone_number} />
          <DetailField label="Email" value={application.user.email} />
          <DetailField label="Account ID" value={String(application.user.id)} />
          <DetailField
            label="Manager access"
            value={application.user.is_complex_manager ? 'Active' : 'Not active'}
          />
          <DetailField
            label="SuperAdmin"
            value={application.user.is_super_admin ? 'Yes' : 'No'}
          />
          <DetailField
            label="Joined"
            value={formatAdminTimestamp(application.user.date_created)}
          />
          <DetailField
            label="Address"
            value={application.user.profile?.address}
          />
          <DetailField
            label="Secondary phone"
            value={application.user.profile?.second_number}
          />
        </dl>
      </section>

      <section
        aria-labelledby="review-heading"
        className="rounded-2xl border border-ink/10 bg-white/75 p-6"
      >
        <h2
          id="review-heading"
          className="font-display text-xl font-bold tracking-[-0.01em] text-ink"
        >
          Review details
        </h2>
        <dl className="mt-5 grid gap-x-6 gap-y-5 sm:grid-cols-2">
          <DetailField label="Status" value={application.status} />
          <DetailField label="Reviewed by" value={application.reviewed_by} />
          <DetailField
            label="Reviewed at"
            value={formatAdminTimestamp(application.reviewed_at)}
          />
          <DetailField
            label="Last updated"
            value={formatAdminTimestamp(application.updated_at)}
          />
          <div className="sm:col-span-2">
            <DetailField
              label="Review note"
              value={application.review_note}
              wide
            />
          </div>
        </dl>
      </section>

      <section
        aria-labelledby="review-actions-heading"
        className="rounded-2xl border border-ink/10 bg-white/75 p-6"
      >
        <h2
          id="review-actions-heading"
          className="font-display text-xl font-bold tracking-[-0.01em] text-ink"
        >
          Review actions
        </h2>

        {canApprove || canReject ? (
          <>
            <p className="mt-2 text-sm leading-relaxed text-stone">
              Decisions are sent to the server and reflected here after confirmation.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              {canApprove ? (
                <Button
                  type="button"
                  onClick={() => openDialog('approved')}
                  disabled={isReviewing}
                >
                  <CheckCircle2 className="size-4" aria-hidden="true" />
                  Approve
                </Button>
              ) : null}
              {canReject ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => openDialog('rejected')}
                  disabled={isReviewing}
                >
                  <XCircle className="size-4" aria-hidden="true" />
                  {application.status === 'approved'
                    ? 'Revoke approval'
                    : 'Reject'}
                </Button>
              ) : null}
            </div>
          </>
        ) : (
          <p className="mt-2 text-sm leading-relaxed text-stone">
            This application is final. No further review actions are available.
          </p>
        )}
      </section>

      {decision ? (
        <ReviewConfirmationDialog
          key={`${application.id}:${decision}`}
          decision={decision}
          applicationId={application.id}
          isSubmitting={isReviewing}
          error={reviewError}
          fieldErrors={reviewFieldErrors}
          onCancel={closeDialog}
          onConfirm={handleConfirm}
        />
      ) : null}
    </div>
  )
}

function DetailField({
  label,
  value,
  wide = false,
}: {
  label: string
  value: string | null
  wide?: boolean
}) {
  return (
    <div className={wide ? 'sm:col-span-2' : undefined}>
      <dt className="text-xs font-semibold uppercase tracking-wide text-stone">
        {label}
      </dt>
      <dd className="mt-1 break-words text-sm text-ink">{value || '—'}</dd>
    </div>
  )
}

function ProblemState({
  title,
  message,
}: {
  title: string
  message: string
}) {
  return (
    <div className="mx-auto max-w-xl rounded-3xl border border-ink/10 bg-white/70 p-8 text-center">
      <h1 className="font-display text-2xl font-extrabold tracking-[-0.02em] text-ink">
        {title}
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-stone">{message}</p>
      <ButtonLink href="/admin/applications" className="mt-6">
        Back to applications
      </ButtonLink>
    </div>
  )
}

function DetailSkeleton() {
  return (
    <div role="status" aria-label="Loading application details" aria-busy="true">
      <span className="sr-only">Loading application details…</span>
      <div className="space-y-6">
        <div className="h-4 w-32 animate-pulse rounded bg-sand" />
        <div className="h-10 w-64 animate-pulse rounded bg-sand" />
        {[0, 1].map((section) => (
          <div
            key={section}
            className="animate-pulse rounded-2xl border border-ink/10 bg-white/70 p-6"
          >
            <div className="h-6 w-40 rounded bg-sand" />
            <div className="mt-5 grid gap-5 sm:grid-cols-3">
              {[0, 1, 2].map((field) => (
                <div key={field} className="h-12 rounded bg-sand/70" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
