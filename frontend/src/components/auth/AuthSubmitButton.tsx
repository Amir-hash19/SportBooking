import { ArrowRight, Loader2 } from 'lucide-react'

import { Button } from '../ui/Button'

type AuthSubmitButtonProps = {
  label: string
  loadingLabel: string
  loading: boolean
}

export function AuthSubmitButton({
  label,
  loadingLabel,
  loading,
}: AuthSubmitButtonProps) {
  return (
    <Button
      type="submit"
      size="lg"
      className="group w-full disabled:pointer-events-none disabled:opacity-60"
      disabled={loading}
      aria-busy={loading}
    >
      {loading ? (
        <>
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          {loadingLabel}
        </>
      ) : (
        <>
          {label}
          <ArrowRight
            className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </>
      )}
    </Button>
  )
}
