import { useCallback, useEffect, useState } from 'react'

import { ApiError } from '../lib/api/client'

const UNEXPECTED_ERROR = 'We couldn’t load this details page. Please try again.'

type DetailState<T> = {
  key: string
  loading: boolean
  data: T | null
  error: string | null
  status: number | null
}

type DetailFetcher<T> = (id: number, signal?: AbortSignal) => Promise<T>

/** Shared abortable request hook for customer discovery detail pages. */
export function useDiscoveryDetail<T>(
  id: number | null,
  fetcher: DetailFetcher<T>,
  unexpectedError = UNEXPECTED_ERROR,
) {
  const [requestId, setRequestId] = useState(0)
  const key = `${id ?? 'none'}:${requestId}`
  const [state, setState] = useState<DetailState<T>>({
    key,
    loading: id !== null,
    data: null,
    error: null,
    status: null,
  })

  const reload = useCallback(() => {
    setRequestId((current) => current + 1)
  }, [])

  useEffect(() => {
    if (id === null) return

    const controller = new AbortController()
    let active = true

    fetcher(id, controller.signal)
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
    // key captures id and reload counter; fetcher is a stable module-level function
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const current = state.key === key ? state : { key, loading: id !== null, data: null, error: null, status: null }

  return {
    data: current.data,
    error: current.error,
    status: current.status,
    notFound: current.status === 404,
    isLoading: current.loading,
    reload,
  }
}
