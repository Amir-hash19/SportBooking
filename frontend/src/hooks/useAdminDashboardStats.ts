import { useCallback, useEffect, useState } from 'react'

import { ApiError } from '../lib/api/client'
import { getAdminDashboardStats } from '../lib/api/adminDashboard'
import type { AdminDashboardStats } from '../lib/api/adminDashboard'

const UNEXPECTED_ERROR = 'We couldn’t load the dashboard. Please try again.'

type AdminDashboardResult = {
  stats: AdminDashboardStats | null
  error: string | null
  isLoading: boolean
  reload: () => void
}

export function useAdminDashboardStats(): AdminDashboardResult {
  const [stats, setStats] = useState<AdminDashboardStats | null>(null)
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

    getAdminDashboardStats(controller.signal)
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
