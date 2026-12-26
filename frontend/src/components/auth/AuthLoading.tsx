import { Loader2 } from 'lucide-react'

export function AuthLoading() {
  return (
    <div
      className="grid min-h-dvh place-items-center bg-cream"
      role="status"
      aria-label="Checking your session"
    >
      <Loader2 className="size-6 animate-spin text-moss" aria-hidden="true" />
    </div>
  )
}
