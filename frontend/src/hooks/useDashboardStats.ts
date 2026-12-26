import { useCallback, useEffect, useState } from 'react'

import { ApiError } from '../lib/api/client'
import { getDashboardStats } from '../lib/api/dashboard'
import type { DashboardStats } from '../lib/api/dashboard'

const UNEXPECTED_ERROR = 'We couldn’t load your dashboard. Please try again.'

type DashboardStatsResult = {
  stats: DashboardStats | null
  error: string | null
  isLoading: boolean
  reload: () => void
}

export function useDashboardStats(): DashboardStatsResult {
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [requestId, setRequestId] = useState(0)

  const reload = useCallback(() => {
    setError(null)
    setIsLoading(true)
    setRequestId((current) => current + 1)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    getDashboardStats(controller.signal)
      .then((data) => {
        if (active) setStats(data)
      })
      .catch((cause: unknown) => {
        if (!active || controller.signal.aborted) return
        setStats(null)
        setError(cause instanceof ApiError ? cause.message : UNEXPECTED_ERROR)
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [requestId])

  return { stats, error, isLoading, reload }
}
