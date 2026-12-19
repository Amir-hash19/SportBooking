import { useCallback, useState } from 'react'

import { ApiError } from '../lib/api/client'
import { submitManagerRequest } from '../lib/api/managerRequest'
import type { ManagerRequestResponse } from '../lib/api/managerRequest'

export type ManagerRequestViewState =
  | 'idle'
  | 'pending'
  | 'already_submitted'
  | 'approved'

type Failure = {
  state: ManagerRequestViewState
  message: string
}

function failureFrom(error: ApiError): Failure {
  const message = error.message.toLowerCase()

  if (message.includes('already a complex manager')) {
    return { state: 'approved', message: 'You are already a venue manager.' }
  }
  if (message.includes('pending request')) {
    return { state: 'pending', message: 'You already have a pending application.' }
  }
  if (message.includes('already have a request')) {
    return {
      state: 'already_submitted',
      message: 'You already have an application on file.',
    }
  }
  return { state: 'idle', message: error.message }
}

export function useManagerRequest(isComplexManager: boolean) {
  const [state, setState] = useState<ManagerRequestViewState>('idle')
  const [confirming, setConfirming] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [requestId, setRequestId] = useState<number | null>(null)

  const startConfirmation = useCallback(() => {
    setError(null)
    setMessage(null)
    setConfirming(true)
  }, [])

  const cancelConfirmation = useCallback(() => {
    setConfirming(false)
  }, [])

  const submit = useCallback(async () => {
    if (submitting) return
    setSubmitting(true)
    setError(null)
    setMessage(null)

    try {
      const result: ManagerRequestResponse = await submitManagerRequest()
      setRequestId(result.request_id)
      setState(result.status === 'approved' ? 'approved' : 'pending')
      setMessage(result.message || 'Your application has been submitted.')
      setConfirming(false)
    } catch (cause) {
      const failure = cause instanceof ApiError ? failureFrom(cause) : null
      setState(failure?.state ?? 'idle')
      setError(failure?.message ?? 'We couldn’t submit your application. Please try again.')
      setConfirming(false)
    } finally {
      setSubmitting(false)
    }
  }, [submitting])

  return {
    state: isComplexManager ? 'approved' : state,
    confirming,
    submitting,
    message,
    error,
    requestId,
    startConfirmation,
    cancelConfirmation,
    submit,
  }
}
