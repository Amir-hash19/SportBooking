import { useEffect } from 'react'

/**
 * Escape handling for stacked dialogs. Confirmation dialogs use the capture
 * phase and preventDefault so a single Escape closes only the topmost dialog.
 */
export function useEscapeKey(
  onClose: () => void,
  disabled = false,
  capture = false,
) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || disabled || event.defaultPrevented) return
      if (capture) event.preventDefault()
      onClose()
    }
    document.addEventListener('keydown', onKeyDown, capture)
    return () => document.removeEventListener('keydown', onKeyDown, capture)
  }, [disabled, onClose, capture])
}
