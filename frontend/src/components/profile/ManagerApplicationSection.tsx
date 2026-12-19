import { Building2, CheckCircle2, Clock3, Send } from 'lucide-react'

import { useManagerRequest } from '../../hooks/useManagerRequest'
import type { ManagerRequestViewState } from '../../hooks/useManagerRequest'
import { FormAlert } from '../auth/FormAlert'
import { Button } from '../ui/Button'

const stateLabels: Record<ManagerRequestViewState, string> = {
  idle: 'Not submitted',
  pending: 'Pending',
  already_submitted: 'Already submitted',
  approved: 'Approved',
}

const stateStyles: Record<ManagerRequestViewState, string> = {
  idle: 'border-ink/10 bg-cream/70 text-stone',
  pending: 'border-gold/30 bg-gold/15 text-forest',
  already_submitted: 'border-ink/10 bg-cream/70 text-stone',
  approved: 'border-moss/20 bg-lime/25 text-forest',
}

function StateBadge({ state }: { state: ManagerRequestViewState }) {
  const Icon = state === 'pending' ? Clock3 : state === 'approved' ? CheckCircle2 : Send
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${stateStyles[state]}`}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {stateLabels[state]}
    </span>
  )
}

export function ManagerApplicationSection({
  isComplexManager,
}: {
  isComplexManager: boolean
}) {
  const {
    state,
    confirming,
    submitting,
    message,
    error,
    requestId,
    startConfirmation,
    cancelConfirmation,
    submit,
  } = useManagerRequest(isComplexManager)

  return (
    <section
      aria-labelledby="manager-application-title"
      className="overflow-hidden rounded-3xl border border-ink/10 bg-white/70 shadow-[0_20px_60px_-45px_rgb(10_31_22/0.55)]"
    >
      <div className="flex flex-col gap-4 border-b border-ink/5 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-moss/10 text-moss">
            <Building2 className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h2
              id="manager-application-title"
              className="font-display text-xl font-bold tracking-[-0.02em] text-ink"
            >
              Apply to Become a Venue Manager
            </h2>
            <p className="mt-1 text-sm text-stone">
              Send an application from your account. No venue details are needed yet.
            </p>
          </div>
        </div>
        <StateBadge state={state} />
      </div>

      <div className="space-y-4 p-6">
        {message ? <FormAlert tone="success">{message}</FormAlert> : null}
        {error ? <FormAlert>{error}</FormAlert> : null}

        {state === 'approved' ? (
          <p className="text-sm leading-relaxed text-stone">
            Your account is already marked as a venue manager, so no application is needed.
          </p>
        ) : state === 'pending' || state === 'already_submitted' ? (
          <p className="text-sm leading-relaxed text-stone">
            {state === 'pending'
              ? 'Your application is Pending review. You don’t need to apply again.'
              : 'An application already exists for your account, so another submission isn’t available.'}
          </p>
        ) : confirming ? (
          <div
            role="group"
            aria-label="Confirm venue manager application"
            className="rounded-2xl border border-ink/10 bg-cream/60 p-4"
          >
            <p className="text-sm font-semibold text-ink">Submit your application?</p>
            <p className="mt-1 text-sm leading-relaxed text-stone">
              We’ll send a manager request for this account. It starts as Pending; venue name,
              address, and sports type aren’t required at this step.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Button type="button" onClick={submit} disabled={submitting}>
                {submitting ? 'Submitting…' : 'Confirm and submit'}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={cancelConfirmation}
                disabled={submitting}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <>
            <p className="text-sm leading-relaxed text-stone">
              Want to list a venue? Submit an application and our team will review it. If a
              previous application was rejected, you can apply again; the new application
              starts as Pending.
            </p>
            <Button type="button" onClick={startConfirmation}>
              Apply to Become a Venue Manager
            </Button>
          </>
        )}

        {requestId ? (
          <p className="text-xs text-stone">Application reference: {requestId}</p>
        ) : null}
      </div>
    </section>
  )
}
