import { useCallback, useEffect, useState } from 'react'

import { ApiError } from '../lib/api/client'
import { getMyProfile } from '../lib/api/profile'
import type { UserMe } from '../lib/api/profile'

const UNEXPECTED_ERROR = 'We couldn’t load your profile. Please try again.'

export function useMyProfile() {
  const [profile, setProfile] = useState<UserMe | null>(null)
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

    getMyProfile(controller.signal)
      .then((data) => {
        if (active) setProfile(data)
      })
      .catch((cause: unknown) => {
        if (!active || controller.signal.aborted) return
        setProfile(null)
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

  return { profile, setProfile, error, isLoading, reload }
}
