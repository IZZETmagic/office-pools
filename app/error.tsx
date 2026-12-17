'use client'

import { Button } from '@/components/ui/Button'

/**
 * A page that threw. Drawn from the kit so it looks like the rest of SportPool in both themes
 * (it used to be stock blue and grey, and sent people to "Dashboard", a name the menu dropped).
 * The error itself is never shown: it means nothing to a member, and Next logs it.
 */
export default function Error({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <div className="min-h-[60vh] flex items-center justify-center p-4 bg-surface-secondary">
      <div className="text-center max-w-md">
        <h1 className="text-2xl font-black text-ink mb-2">Something went wrong</h1>
        <p className="t-body text-muted mb-6">This page didn&apos;t load. Try again, or go back to Home.</p>
        <div className="flex gap-3 justify-center">
          <Button onClick={reset}>Try again</Button>
          <Button href="/dashboard" variant="secondary">
            Go to Home
          </Button>
        </div>
      </div>
    </div>
  )
}
