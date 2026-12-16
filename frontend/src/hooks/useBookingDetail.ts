import { useCallback, useEffect, useState } from 'react'

import { ApiError } from '../lib/api/client'
import { getBookingDetail } from '../lib/api/bookings'
import type { BookingDetail } from '../lib/api/bookings'

const UNEXPECTED_ERROR = 'We couldn’t load this booking. Please try again.'

type RequestState = {
  key: string
  loading: boolean
  booking: BookingDetail | null
  error: string | null
}

export function useBookingDetail(id: number | null) {
  const [requestId, setRequestId] = useState(0)
  const key = `${id ?? 'none'}:${requestId}`
  const [state, setState] = useState<RequestState>({
    key,
    loading: id !== null,
    booking: null,
    error: null,
  })

  const reload = useCallback(() => {
    setRequestId((current) => current + 1)
  }, [])

  useEffect(() => {
    if (id === null) return

    const controller = new AbortController()
    let active = true

    getBookingDetail(id, controller.signal)
      .then((data) => {
        if (active) setState({ key, loading: false, booking: data, error: null })
      })
      .catch((cause: unknown) => {
        if (!active || controller.signal.aborted) return
        setState({
          key,
          loading: false,
          booking: null,
          error:
            cause instanceof ApiError && cause.status === 404
              ? 'NOT_FOUND'
              : cause instanceof ApiError
                ? cause.message
                : UNEXPECTED_ERROR,
        })
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [id, key])

  const current = state.key === key ? state : { key, loading: id !== null, booking: null, error: null }

  return {
    booking: current.booking,
    error: current.error,
    notFound: current.error === 'NOT_FOUND',
    isLoading: current.loading,
    reload,
  }
}
