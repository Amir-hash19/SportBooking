import { useCallback, useEffect, useState } from 'react'

import { ApiError } from '../lib/api/client'
import { listManagerApplications } from '../lib/api/adminApplications'
import type {
  ManagerApplicationStatus,
  PaginatedManagerApplications,
} from '../lib/api/adminApplications'

const UNEXPECTED_ERROR = 'We couldn’t load manager applications. Please try again.'

type Failure = {
  key: string
  message: string
  status: number | null
}

export function useManagerApplications(
  status: ManagerApplicationStatus | '',
  page: number,
) {
  const [requestId, setRequestId] = useState(0)
  const key = `${status}:${page}:${requestId}`

  const [data, setData] = useState<PaginatedManagerApplications | null>(null)
  const [failure, setFailure] = useState<Failure | null>(null)
  const [completedKey, setCompletedKey] = useState<string | null>(null)

  const reload = useCallback(() => {
    setRequestId((current) => current + 1)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    listManagerApplications(
      { page, status: status || undefined },
      controller.signal,
    )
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
  }, [key, page, status])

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
