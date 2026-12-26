import { useCallback, useEffect, useRef, useState } from 'react'

import { ApiError } from '../lib/api/client'
import { createBooking } from '../lib/api/bookings'
import type { BookingCreatePayload, BookingDetail } from '../lib/api/bookings'

const UNEXPECTED_ERROR = 'We couldn’t create your booking. Please try again.'

type CreateBookingState = {
  isSubmitting: boolean
  booking: BookingDetail | null
  error: string | null
  status: number | null
  fieldErrors: Record<string, string[]>
}

const INITIAL_STATE: CreateBookingState = {
  isSubmitting: false,
  booking: null,
  error: null,
  status: null,
  fieldErrors: {},
}

/**
 * Creates a single pending booking with an in-flight guard so repeated clicks
 * cannot submit duplicate POSTs. Response updates are keyed and ignored after
 * unmount or reset.
 */
export function useCreateBooking() {
  const [state, setState] = useState<CreateBookingState>(INITIAL_STATE)
  const inFlightRef = useRef(false)
  const requestIdRef = useRef(0)
  const activeRef = useRef(true)

  useEffect(() => {
    activeRef.current = true
    return () => {
      activeRef.current = false
    }
  }, [])

  const reset = useCallback(() => {
    requestIdRef.current += 1
    inFlightRef.current = false
    if (activeRef.current) setState(INITIAL_STATE)
  }, [])

  const submit = useCallback(
    async (payload: BookingCreatePayload): Promise<BookingDetail | null> => {
      if (inFlightRef.current) return null

      const requestId = ++requestIdRef.current
      inFlightRef.current = true
      if (activeRef.current) {
        setState({
          isSubmitting: true,
          booking: null,
          error: null,
          status: null,
          fieldErrors: {},
        })
      }

      try {
        const booking = await createBooking(payload)
        if (activeRef.current && requestIdRef.current === requestId) {
          setState({
            isSubmitting: false,
            booking,
            error: null,
            status: null,
            fieldErrors: {},
          })
        }
        return booking
      } catch (cause: unknown) {
        const isApiError = cause instanceof ApiError
        const error = isApiError ? cause.message : UNEXPECTED_ERROR
        const status = isApiError ? cause.status : null
        const fieldErrors = isApiError ? cause.fieldErrors : {}
        if (activeRef.current && requestIdRef.current === requestId) {
          setState({
            isSubmitting: false,
            booking: null,
            error,
            status,
            fieldErrors,
          })
        }
        return null
      } finally {
        if (requestIdRef.current === requestId) inFlightRef.current = false
      }
    },
    [],
  )

  return {
    ...state,
    create: submit,
    reset,
  }
}
