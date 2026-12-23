import { useCallback, useEffect, useState } from 'react'

import { ApiError } from '../lib/api/client'
import type { PaginatedAdminResponse } from '../lib/api/adminVenues'

const UNEXPECTED_ERROR = 'We couldn’t load this list. Please try again.'

type Failure = {
  key: string
  message: string
  status: number | null
}

type ListFetcher<T, F> = (
  filters: F,
  signal?: AbortSignal,
) => Promise<PaginatedAdminResponse<T>>

/** Shared server-side paginated list hook for SuperAdmin API collections. */
export function useAdminList<T, F extends object>(
  fetcher: ListFetcher<T, F>,
  filters: F,
  unexpectedError = UNEXPECTED_ERROR,
) {
  const [requestId, setRequestId] = useState(0)
  const key = JSON.stringify({ filters, requestId })

  const [data, setData] = useState<PaginatedAdminResponse<T> | null>(null)
  const [failure, setFailure] = useState<Failure | null>(null)
  const [completedKey, setCompletedKey] = useState<string | null>(null)

  const reload = useCallback(() => {
    setRequestId((current) => current + 1)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    fetcher(filters, controller.signal)
      .then((result) => {
        if (active) setData(result)
      })
      .catch((cause: unknown) => {
        if (!active || controller.signal.aborted) return
        if (cause instanceof ApiError) {
          setFailure({ key, message: cause.message, status: cause.status })
        } else {
          setFailure({ key, message: unexpectedError, status: null })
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
  }, [key, fetcher, unexpectedError])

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
