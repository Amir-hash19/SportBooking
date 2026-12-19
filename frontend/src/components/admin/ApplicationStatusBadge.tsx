import { CheckCircle2, Clock3, XCircle } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

import type { ManagerApplicationStatus } from '../../lib/api/adminApplications'

const statusStyles: Record<ManagerApplicationStatus, string> = {
  pending: 'border-gold/35 bg-gold/15 text-forest',
  approved: 'border-moss/25 bg-lime/25 text-forest',
  rejected: 'border-danger/20 bg-danger-soft text-danger',
}

const statusIcons: Record<ManagerApplicationStatus, LucideIcon> = {
  pending: Clock3,
  approved: CheckCircle2,
  rejected: XCircle,
}

export function ApplicationStatusBadge({
  status,
}: {
  status: ManagerApplicationStatus
}) {
  const Icon = statusIcons[status]

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold capitalize ${statusStyles[status]}`}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {status}
    </span>
  )
}
