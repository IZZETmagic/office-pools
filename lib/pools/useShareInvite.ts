'use client'

import { useCallback } from 'react'

import { useToast } from '@/components/ui/Toast'

/**
 * Hand an invite to the device's own share sheet, or copy it where there isn't one.
 * The message carries the link itself, so it goes as text alone — adding `url` would send it twice.
 */
export function useShareInvite(): (message: string) => Promise<void> {
  const { showToast } = useToast()
  return useCallback(async (message) => {
    if (navigator.share) {
      // Closing the share sheet rejects too; there is nothing to say about it.
      await navigator.share({ text: message }).catch(() => {})
      return
    }
    try {
      await navigator.clipboard.writeText(message)
      showToast('Invite copied', 'success')
    } catch {
      showToast('Could not copy the invite', 'error')
    }
  }, [showToast])
}
