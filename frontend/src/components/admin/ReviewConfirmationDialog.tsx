import { useEffect, useState } from 'react'

import type { ReviewDecision } from '../../lib/api/adminApplications'
import { FormAlert } from '../auth/FormAlert'
import { Button } from '../ui/Button'

type ReviewConfirmationDialogProps = {
  decision: ReviewDecision
  applicationId: number
  isSubmitting: boolean
  error: string | null
  fieldErrors: Record<string, string[]>
  onCancel: () => void
  onConfirm: (note: string) => void
}

export function ReviewConfirmationDialog({
  decision,
  applicationId,
  isSubmitting,
  error,
  fieldErrors,
  onCancel,
  onConfirm,
}: ReviewConfirmationDialogProps) {
  const [note, setNote] = useState('')

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) onCancel()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [isSubmitting, onCancel])

  const isRejecting = decision === 'rejected'
  const hasNote = note.trim().length > 0
  const canConfirm = !isSubmitting && (!isRejecting || hasNote)
  const title = isRejecting ? 'Reject this application?' : 'Approve this application?'
  const description = isRejecting
    ? 'The applicant will not be a venue manager. A review note is required and will be saved with the decision.'
    : 'The applicant will be granted venue manager access. A review note is optional.'

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-ink/50 backdrop-blur-sm"
        aria-hidden="true"
        onClick={() => {
          if (!isSubmitting) onCancel()
        }}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="review-dialog-title"
        aria-describedby="review-dialog-description"
        className="relative w-full max-w-lg rounded-3xl border border-ink/10 bg-white p-6 shadow-[0_30px_100px_-40px_rgb(10_31_22/0.7)] sm:p-7"
      >
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-moss">
          Application #{applicationId}
        </p>
        <h2
          id="review-dialog-title"
          className="mt-3 font-display text-2xl font-extrabold tracking-[-0.02em] text-ink"
        >
          {title}
        </h2>
        <p
          id="review-dialog-description"
          className="mt-2 text-sm leading-relaxed text-stone"
        >
          {description}
        </p>

        {error ? <FormAlert className="mt-4">{error}</FormAlert> : null}

        <div className="mt-5">
          <label
            htmlFor="admin-review-note"
            className="block text-sm font-semibold text-ink"
          >
            Review note {isRejecting ? <span className="text-danger">*</span> : null}
          </label>
          <textarea
            id="admin-review-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={4}
            required={isRejecting}
            aria-invalid={Boolean(fieldErrors.review_note)}
            aria-describedby={
              fieldErrors.review_note ? 'admin-review-note-error' : undefined
            }
            placeholder={isRejecting ? 'Explain why this application was rejected' : 'Optional note for the applicant'}
            className="mt-2 w-full resize-y rounded-2xl border border-ink/15 bg-cream/50 px-4 py-3 text-sm text-ink outline-none transition-colors placeholder:text-stone/70 focus:border-moss focus:ring-2 focus:ring-moss/20"
          />
          {fieldErrors.review_note ? (
            <p id="admin-review-note-error" className="mt-2 text-sm text-danger">
              {fieldErrors.review_note.join(' ')}
            </p>
          ) : null}
        </div>

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() => onConfirm(note)}
            disabled={!canConfirm}
            aria-busy={isSubmitting}
            className="disabled:pointer-events-none disabled:opacity-50"
          >
            {isSubmitting
              ? 'Submitting…'
              : isRejecting
                ? 'Reject application'
                : 'Approve application'}
          </Button>
        </div>
      </div>
    </div>
  )
}
