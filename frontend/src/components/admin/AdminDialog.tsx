import { useEffect } from 'react'
import { X } from 'lucide-react'

import { FormAlert } from '../auth/FormAlert'
import { Button } from '../ui/Button'

function useEscapeKey(onClose: () => void, disabled = false) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !disabled) onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [disabled, onClose])
}

export function AdminDetailDialog({
  title,
  subtitle,
  isLoading,
  error,
  onClose,
  children,
}: {
  title: string
  subtitle?: string
  isLoading: boolean
  error: string | null
  onClose: () => void
  children: React.ReactNode
}) {
  useEscapeKey(onClose)

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-ink/50 backdrop-blur-sm"
        aria-hidden="true"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-detail-title"
        className="relative max-h-[calc(100dvh-2rem)] w-full max-w-2xl overflow-y-auto rounded-3xl border border-ink/10 bg-white p-6 shadow-[0_30px_100px_-40px_rgb(10_31_22/0.7)] sm:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-moss">
              {subtitle ?? 'Details'}
            </p>
            <h2
              id="admin-detail-title"
              className="mt-3 break-words font-display text-2xl font-extrabold tracking-[-0.02em] text-ink"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-9 shrink-0 place-items-center rounded-full border border-ink/10 text-stone hover:bg-ink/[0.04] hover:text-ink"
            aria-label="Close"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {error ? <FormAlert className="mt-5">{error}</FormAlert> : null}
        {isLoading ? (
          <p className="mt-6 text-sm text-stone">Loading details…</p>
        ) : !error ? (
          <div className="mt-6">{children}</div>
        ) : null}

        <div className="mt-6 flex justify-end">
          <Button type="button" variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  )
}

export function AdminConfirmDialog({
  title,
  description,
  subject,
  confirmLabel,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  title: string
  description: string
  subject?: string
  confirmLabel: string
  busy: boolean
  error: string | null
  onCancel: () => void
  onConfirm: () => void
}) {
  useEscapeKey(onCancel, busy)

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-ink/50 backdrop-blur-sm"
        aria-hidden="true"
        onClick={() => {
          if (!busy) onCancel()
        }}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-confirm-title"
        className="relative w-full max-w-lg rounded-3xl border border-ink/10 bg-white p-6 shadow-[0_30px_100px_-40px_rgb(10_31_22/0.7)]"
      >
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-moss">
          Confirm status change
        </p>
        <h2
          id="admin-confirm-title"
          className="mt-3 font-display text-2xl font-extrabold tracking-[-0.02em] text-ink"
        >
          {title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-stone">{description}</p>
        {subject ? (
          <div className="mt-4 rounded-2xl bg-sand/70 px-4 py-3 text-sm text-ink">
            {subject}
          </div>
        ) : null}

        {error ? <FormAlert className="mt-4">{error}</FormAlert> : null}

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={busy}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            aria-busy={busy}
            className="disabled:pointer-events-none disabled:opacity-50"
          >
            {busy ? 'Submitting…' : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}
