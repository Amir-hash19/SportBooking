import { useCallback, useEffect, useState } from 'react'

import { ApiError } from '../lib/api/client'
import type { PaginatedResponse } from '../lib/api/discovery'

const UNEXPECTED_ERROR = 'We couldn’t load this list. Please try again.'

type ListState<T> = {
  key: string
  loading: boolean
  data: PaginatedResponse<T> | null
  error: string | null
  status: number | null
}

type ListFetcher<T, F> = (
  filters: F,
  signal?: AbortSignal,
) => Promise<PaginatedResponse<T>>

/** Shared abortable request hook for paginated customer discovery lists. */
export function useDiscoveryList<T, F extends object>(
  fetcher: ListFetcher<T, F>,
  filters: F,
  unexpectedError = UNEXPECTED_ERROR,
) {
  const [requestId, setRequestId] = useState(0)
  const key = JSON.stringify({ filters, requestId })
  const [state, setState] = useState<ListState<T>>({
    key,
    loading: true,
    data: null,
    error: null,
    status: null,
  })

  const reload = useCallback(() => {
    setRequestId((current) => current + 1)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    fetcher(filters, controller.signal)
      .then((data) => {
        if (active) setState({ key, loading: false, data, error: null, status: null })
      })
      .catch((cause: unknown) => {
        if (!active || controller.signal.aborted) return
        setState({
          key,
          loading: false,
          data: null,
          error: cause instanceof ApiError ? cause.message : unexpectedError,
          status: cause instanceof ApiError ? cause.status : null,
        })
      })

    return () => {
      active = false
      controller.abort()
    }
    // key captures the filter values; fetcher is a stable module-level function
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const current = state.key === key ? state : { key, loading: true, data: null, error: null, status: null }

  return {
    data: current.data,
    error: current.error,
    status: current.status,
    notFound: current.status === 404,
    isLoading: current.loading,
    reload,
  }
}
