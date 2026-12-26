import { useCallback, useEffect, useState } from 'react'

import { ApiError } from '../lib/api/client'
import {
  DEFAULT_SLOT_MINUTES,
  MAX_SLOT_MINUTES,
  MIN_SLOT_MINUTES,
  getPitchAvailability,
} from '../lib/api/availability'
import type { PitchAvailability } from '../lib/api/availability'
import {
  compareBookingDates,
  isValidBookingDate,
  todayInBookingTimeZone,
} from '../lib/date/bookingDate'
import type { BookingDate } from '../lib/date/bookingDate'

const UNEXPECTED_ERROR = 'We couldn’t load availability. Please try again.'

type AvailabilityState = {
  key: string
  loading: boolean
  data: PitchAvailability | null
  error: string | null
  status: number | null
}

type AvailabilityResult = {
  data: PitchAvailability | null
  error: string | null
  status: number | null
  notFound: boolean
  isLoading: boolean
  reload: () => void
}

/**
 * Fetches time slots for a pitch and calendar date.
 *
 * Requests are aborted and keyed so an older response can never overwrite a
 * newer selection, and past dates / invalid inputs never hit the network.
 */
export function useAvailability(
  pitchId: number | null,
  date: BookingDate | null,
  slotMinutes?: number,
): AvailabilityResult {
  const [requestId, setRequestId] = useState(0)
  const effectiveSlot = slotMinutes ?? DEFAULT_SLOT_MINUTES
  const key = `${pitchId ?? 'none'}:${date ?? 'none'}:${effectiveSlot}:${requestId}`

  const shouldFetch =
    pitchId !== null &&
    date !== null &&
    isValidBookingDate(date) &&
    compareBookingDates(date, todayInBookingTimeZone()) >= 0 &&
    MIN_SLOT_MINUTES <= effectiveSlot &&
    effectiveSlot <= MAX_SLOT_MINUTES

  const [state, setState] = useState<AvailabilityState>({
    key,
    loading: shouldFetch,
    data: null,
    error: null,
    status: null,
  })

  const reload = useCallback(() => {
    setRequestId((current) => current + 1)
  }, [])

  useEffect(() => {
    if (!shouldFetch || pitchId === null || date === null) return

    const controller = new AbortController()
    let active = true

    getPitchAvailability(pitchId, date, {
      slot: slotMinutes,
      signal: controller.signal,
    })
      .then((data) => {
        // Verify the response still belongs to the key that triggered it.
        if (active) {
          setState({ key, loading: false, data, error: null, status: null })
        }
      })
      .catch((cause: unknown) => {
        if (!active || controller.signal.aborted) return
        setState({
          key,
          loading: false,
          data: null,
          error: cause instanceof ApiError ? cause.message : UNEXPECTED_ERROR,
          status: cause instanceof ApiError ? cause.status : null,
        })
      })

    return () => {
      active = false
      controller.abort()
    }
    // key captures pitchId, date, slotMinutes and the reload counter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const current =
    state.key === key
      ? state
      : {
          key,
          loading: shouldFetch,
          data: null,
          error: null,
          status: null,
        }

  return {
    data: current.data,
    error: current.error,
    status: current.status,
    notFound: current.status === 404,
    isLoading: current.loading,
    reload,
  }
}
