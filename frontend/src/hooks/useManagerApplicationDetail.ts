import { useCallback, useEffect, useState } from 'react'

import { ApiError } from '../lib/api/client'
import {
  getManagerApplication,
  reviewManagerApplication,
} from '../lib/api/adminApplications'
import type {
  ManagerApplicationDetail,
  ReviewApplicationPayload,
} from '../lib/api/adminApplications'

const UNEXPECTED_ERROR = 'We couldn’t load this application. Please try again.'
const REVIEW_ERROR = 'We couldn’t submit your review. Please try again.'

type Failure = {
  key: string
  message: string
  status: number | null
}

export function useManagerApplicationDetail(id: number | null) {
  const [requestId, setRequestId] = useState(0)
  const key = `${id ?? 'none'}:${requestId}`

  const [loaded, setLoaded] = useState<{
    key: string
    application: ManagerApplicationDetail
  } | null>(null)
  const [failure, setFailure] = useState<Failure | null>(null)
  const [completedKey, setCompletedKey] = useState<string | null>(null)

  const [isReviewing, setIsReviewing] = useState(false)
  const [reviewError, setReviewError] = useState<string | null>(null)
  const [reviewFieldErrors, setReviewFieldErrors] = useState<
    Record<string, string[]>
  >({})
  const [reviewSuccess, setReviewSuccess] = useState<string | null>(null)

  const reload = useCallback(() => {
    setRequestId((current) => current + 1)
  }, [])

  useEffect(() => {
    if (id === null) return

    const controller = new AbortController()
    let active = true

    getManagerApplication(id, controller.signal)
      .then((result) => {
        if (active) setLoaded({ key, application: result })
      })
      .catch((cause: unknown) => {
        if (!active || controller.signal.aborted) return
        if (cause instanceof ApiError) {
          setFailure({ key, message: cause.message, status: cause.status })
        } else {
          setFailure({ key, message: UNEXPECTED_ERROR, status: null })
        }
      })
      .finally(() => {
        if (active) setCompletedKey(key)
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [id, key])

  const review = useCallback(
    async (payload: ReviewApplicationPayload): Promise<boolean> => {
      if (id === null || isReviewing) return false

      setIsReviewing(true)
      setReviewError(null)
      setReviewFieldErrors({})
      setReviewSuccess(null)

      try {
        const result = await reviewManagerApplication(id, payload)
        setReviewSuccess(result.message || 'Review submitted successfully.')
        reload()
        return true
      } catch (cause: unknown) {
        if (cause instanceof ApiError) {
          setReviewError(cause.message)
          setReviewFieldErrors(cause.fieldErrors)
        } else {
          setReviewError(REVIEW_ERROR)
        }
        return false
      } finally {
        setIsReviewing(false)
      }
    },
    [id, isReviewing, reload],
  )

  const clearReviewFeedback = useCallback(() => {
    setReviewError(null)
    setReviewFieldErrors({})
    setReviewSuccess(null)
  }, [])

  const currentFailure = failure?.key === key ? failure : null

  return {
    application: loaded?.key === key ? loaded.application : null,
    error: currentFailure?.message ?? null,
    errorStatus: currentFailure?.status ?? null,
    isLoading: id !== null && completedKey !== key,
    isReviewing,
    reload,
    review,
    reviewError,
    reviewFieldErrors,
    reviewSuccess,
    clearReviewFeedback,
  }
}
