import type { ReactNode } from 'react'
import { AlertCircle, CheckCircle2, Info } from 'lucide-react'

type AlertTone = 'error' | 'info' | 'success'

type FormAlertProps = {
  tone?: AlertTone
  children: ReactNode
  className?: string
}

const toneStyles: Record<AlertTone, string> = {
  error: 'border-danger/20 bg-danger-soft text-danger',
  info: 'border-ink/10 bg-white/60 text-ink/75',
  success: 'border-moss/20 bg-lime/20 text-forest',
}

const toneIcons = {
  error: AlertCircle,
  info: Info,
  success: CheckCircle2,
}

export function FormAlert({
  tone = 'error',
  children,
  className = '',
}: FormAlertProps) {
  const Icon = toneIcons[tone]

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm leading-relaxed ${toneStyles[tone]} ${className}`}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0">{children}</div>
    </div>
  )
}
