import { useState } from 'react'
import type { InputHTMLAttributes } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

import { FormField } from './FormField'

type PasswordFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  label: string
  error?: string
  hint?: string
  icon?: LucideIcon
}

export function PasswordField({
  label,
  error,
  hint,
  icon,
  ...props
}: PasswordFieldProps) {
  const [isVisible, setIsVisible] = useState(false)

  return (
    <FormField
      {...props}
      label={label}
      error={error}
      hint={hint}
      icon={icon}
      type={isVisible ? 'text' : 'password'}
      trailing={
        <button
          type="button"
          onClick={() => setIsVisible((visible) => !visible)}
          className="grid size-10 place-items-center rounded-xl text-stone transition-colors hover:bg-ink/5 hover:text-ink"
          aria-label={`${isVisible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
          aria-pressed={isVisible}
        >
          {isVisible ? (
            <EyeOff className="size-[1.1rem]" aria-hidden="true" />
          ) : (
            <Eye className="size-[1.1rem]" aria-hidden="true" />
          )}
        </button>
      }
    />
  )
}
