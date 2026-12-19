import { useId } from 'react'
import type { InputHTMLAttributes, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

type FormFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> & {
  id?: string
  label: string
  error?: string
  hint?: string
  icon?: LucideIcon
  trailing?: ReactNode
  className?: string
}

export function FormField({
  id,
  label,
  error,
  hint,
  icon: Icon,
  trailing,
  className = '',
  ...props
}: FormFieldProps) {
  const generatedId = useId()
  const fieldId = id ?? generatedId
  const errorId = `${fieldId}-error`
  const hintId = `${fieldId}-hint`

  const describedBy =
    [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') ||
    undefined

  const inputClasses = [
    'h-12 w-full rounded-2xl border bg-white/80 text-base text-ink outline-none transition-colors placeholder:text-stone/60 disabled:cursor-not-allowed disabled:bg-sand/40',
    Icon ? 'pl-11' : 'pl-4',
    trailing ? 'pr-12' : 'pr-4',
    error
      ? 'border-danger/60 focus:border-danger focus:ring-4 focus:ring-danger/10'
      : 'border-ink/10 focus:border-moss focus:ring-4 focus:ring-leaf/15',
  ].join(' ')

  return (
    <div className={className}>
      <label
        htmlFor={fieldId}
        className="mb-2 block text-sm font-semibold text-ink"
      >
        {label}
      </label>

      <div className="relative">
        {Icon ? (
          <Icon
            className="pointer-events-none absolute left-4 top-1/2 size-[1.05rem] -translate-y-1/2 text-stone"
            aria-hidden="true"
          />
        ) : null}

        <input
          id={fieldId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={inputClasses}
          {...props}
        />

        {trailing ? (
          <div className="absolute inset-y-0 right-0 flex items-center pr-1.5">
            {trailing}
          </div>
        ) : null}
      </div>

      {error ? (
        <p id={errorId} className="mt-1.5 text-xs font-medium text-danger">
          {error}
        </p>
      ) : null}

      {hint ? (
        <p id={hintId} className="mt-1.5 text-xs leading-relaxed text-stone">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
