import { Button } from '@/components/ui/Button'

/**
 * Any address that doesn't exist, and every `notFound()` (a pool or crew you can't see, a duel
 * that hasn't settled). Before this, Next drew its own unstyled 404.
 */
export default function NotFound() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center p-4 bg-surface-secondary">
      <div className="text-center max-w-md">
        <h1 className="text-2xl font-black text-ink mb-2">Page not found</h1>
        <p className="t-body text-muted mb-6">
          This page doesn&apos;t exist, or it isn&apos;t one you can see.
        </p>
        <Button href="/dashboard">Go to Home</Button>
      </div>
    </div>
  )
}
