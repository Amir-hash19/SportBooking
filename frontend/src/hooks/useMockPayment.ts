import { useCallback, useEffect, useRef, useState } from 'react'

import { ApiError } from '../lib/api/client'
import { payForBooking } from '../lib/api/payments'
import type { Payment } from '../lib/api/payments'

const UNEXPECTED_ERROR = 'We couldn’t process the payment. Please try again.'

type MockPaymentState = {
  isSubmitting: boolean
  payment: Payment | null
  error: string | null
  status: number | null
}

const INITIAL_STATE: MockPaymentState = {
  isSubmitting: false,
  payment: null,
  error: null,
  status: null,
}

/**
 * Calls the backend mock payment endpoint with an in-flight guard, keyed
 * response handling and unmount protection. Duplicate requests are also
 * idempotent on the backend for already-paid bookings.
 */
export function useMockPayment() {
  const [state, setState] = useState<MockPaymentState>(INITIAL_STATE)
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

  const pay = useCallback(async (bookingId: number): Promise<Payment | null> => {
    if (inFlightRef.current) return null

    const requestId = ++requestIdRef.current
    inFlightRef.current = true
    if (activeRef.current) {
      setState({ isSubmitting: true, payment: null, error: null, status: null })
    }

    try {
      const payment = await payForBooking(bookingId)
      if (activeRef.current && requestIdRef.current === requestId) {
        setState({
          isSubmitting: false,
          payment,
          error: null,
          status: null,
        })
      }
      return payment
    } catch (cause: unknown) {
      const isApiError = cause instanceof ApiError
      const error = isApiError ? cause.message : UNEXPECTED_ERROR
      const status = isApiError ? cause.status : null
      if (activeRef.current && requestIdRef.current === requestId) {
        setState({
          isSubmitting: false,
          payment: null,
          error,
          status,
        })
      }
      return null
    } finally {
      if (requestIdRef.current === requestId) inFlightRef.current = false
    }
  }, [])

  return {
    ...state,
    pay,
    reset,
  }
}
