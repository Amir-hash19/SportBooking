import { useCallback, useEffect, useState } from 'react'

import { ApiError } from '../lib/api/client'
import { listAdminUsers } from '../lib/api/adminUsers'
import type { AdminUserListFilters, PaginatedAdminUsers } from '../lib/api/adminUsers'

const UNEXPECTED_ERROR = 'We couldn’t load users. Please try again.'

type Failure = {
  key: string
  message: string
  status: number | null
}

export function useAdminUsers(filters: AdminUserListFilters) {
  const [requestId, setRequestId] = useState(0)
  const key = JSON.stringify({
    page: filters.page ?? 1,
    search: filters.search ?? '',
    is_active: filters.is_active,
    is_complex_manager: filters.is_complex_manager,
    is_staff: filters.is_staff,
    requestId,
  })

  const [data, setData] = useState<PaginatedAdminUsers | null>(null)
  const [failure, setFailure] = useState<Failure | null>(null)
  const [completedKey, setCompletedKey] = useState<string | null>(null)

  const reload = useCallback(() => {
    setRequestId((current) => current + 1)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    listAdminUsers(filters, controller.signal)
      .then((result) => {
        if (active) setData(result)
      })
      .catch((cause: unknown) => {
        if (!active || controller.signal.aborted) return
        if (cause instanceof ApiError) {
          setFailure({ key, message: cause.message, status: cause.status })
        } else {
          setFailure({ key, message: UNEXPECTED_ERROR, status: null })
        }
      })
      .finally(() => {
        if (active) setCompletedKey(key)
      })

    return () => {
      active = false
      controller.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- key captures filter values
  }, [key])

  const currentFailure = failure?.key === key ? failure : null

  return {
    data,
    error: currentFailure?.message ?? null,
    errorStatus: currentFailure?.status ?? null,
    isLoading: completedKey !== key,
    isForbidden: currentFailure?.status === 403,
    reload,
  }
}
