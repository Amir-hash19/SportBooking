import { useCallback, useEffect, useState } from 'react'

import { ApiError } from '../lib/api/client'

const UNEXPECTED_ERROR = 'We couldn’t load these details. Please try again.'

type Failure = {
  key: string
  message: string
  status: number | null
}

type DetailFetcher<T> = (id: number, signal?: AbortSignal) => Promise<T>

/** Shared single-record fetcher for SuperAdmin detail dialogs. */
export function useAdminDetail<T>(
  id: number | null,
  fetcher: DetailFetcher<T>,
  unexpectedError = UNEXPECTED_ERROR,
) {
  const [requestId, setRequestId] = useState(0)
  const key = `${id ?? 'none'}:${requestId}`

  const [loaded, setLoaded] = useState<{ key: string; data: T } | null>(null)
  const [failure, setFailure] = useState<Failure | null>(null)
  const [completedKey, setCompletedKey] = useState<string | null>(null)

  const reload = useCallback(() => {
    setRequestId((current) => current + 1)
  }, [])

  useEffect(() => {
    if (id === null) return
    const controller = new AbortController()
    let active = true

    fetcher(id, controller.signal)
      .then((result) => {
        if (active) setLoaded({ key, data: result })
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- key captures id/requestId
  }, [key, fetcher, unexpectedError])

  const currentFailure = failure?.key === key ? failure : null

  return {
    data: loaded?.key === key ? loaded.data : null,
    error: currentFailure?.message ?? null,
    errorStatus: currentFailure?.status ?? null,
    isLoading: id !== null && completedKey !== key,
    reload,
  }
}
