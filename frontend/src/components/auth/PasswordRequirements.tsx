import { Check, X } from 'lucide-react'

import { getPasswordRequirements } from '../../lib/validation/auth'

type PasswordRequirementsProps = {
  password: string
}

/**
 * Live checklist for the backend's exact password policy. It makes it obvious
 * when a password is strong in general but uses a symbol the API rejects.
 */
export function PasswordRequirements({ password }: PasswordRequirementsProps) {
  if (!password) return null

  return (
    <ul
      aria-label="Password requirements"
      className="mt-2 grid gap-1.5 sm:grid-cols-2"
    >
      {getPasswordRequirements(password).map((requirement) => {
        const Icon = requirement.met ? Check : X

        return (
          <li
            key={requirement.id}
            className={`flex items-start gap-1.5 text-xs leading-snug ${
              requirement.met ? 'text-moss' : 'text-stone'
            }`}
          >
            <Icon
              className={`mt-px size-3.5 shrink-0 ${
                requirement.met ? 'text-leaf' : 'text-stone/70'
              }`}
              aria-hidden="true"
            />
            <span>
              {requirement.label}
              <span className="sr-only">
                {requirement.met ? ' — met' : ' — not met'}
              </span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}
