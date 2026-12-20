import Link from 'next/link'
import { Icon } from '@/components/ui/Icon'
import type { LandingState } from '@/lib/pools/landing'

// The page a landing address shows when its pool's page isn't live (lib/pools/landing.ts): turned
// off, or the pool has finished. SportPool's own look, not the pool's: the design belongs to a page
// that is on. Mockup: Customize Design canvas → More screens → "Landing page turned off".

const COPY = {
  off: {
    icon: 'eye.slash',
    title: 'This pool’s page is turned off',
    text: 'Its admin has switched it off. If someone invited you, ask them for the pool’s code and join from SportPool.',
  },
  removed: {
    icon: 'eye.slash',
    title: 'This page isn’t available',
    text: 'It has been taken down.',
  },
  finished: {
    icon: 'trophy',
    title: 'This pool has finished',
    text: 'Its page closed when the pool ended.',
  },
} as const

export function LandingOff({ state }: { state: Exclude<LandingState, 'live'> }) {
  const copy = COPY[state]
  return (
    <div className="light-scope flex min-h-screen flex-col bg-snow">
      <nav aria-label="SportPool" className="border-b border-border-subtle bg-surface">
        <div className="mx-auto flex h-[60px] max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="text-2xl font-black text-ink">
            Sport<span className="text-primary-text">Pool</span>
          </Link>
          <Link
            href="/login"
            className="inline-flex h-[38px] items-center rounded-control border border-border-default bg-surface px-4 text-sm font-extrabold text-ink"
          >
            Sign in
          </Link>
        </div>
      </nav>
      <main className="flex flex-1 justify-center px-4 py-12 sm:px-6 sm:py-24">
        <div className="flex w-full max-w-[480px] flex-col items-center gap-3.5 self-start rounded-card border border-border-subtle bg-surface p-7 text-center shadow-card sm:p-9">
          <span aria-hidden="true" className="grid h-16 w-16 place-items-center rounded-[20px] bg-mist text-muted">
            <Icon name={copy.icon} size={28} />
          </span>
          <h1 className="text-2xl font-black text-ink sm:text-3xl">{copy.title}</h1>
          <p className="text-base text-muted">{copy.text}</p>
          <div className="mt-1.5 flex w-full flex-col gap-2.5">
            {state === 'off' ? (
              <Link
                href="/pools?join=1"
                className="inline-flex h-12 items-center justify-center rounded-control bg-primary-fill px-5 font-extrabold text-on-primary"
              >
                Join with a code
              </Link>
            ) : null}
            <Link
              href="/"
              className={`inline-flex h-12 items-center justify-center rounded-control px-5 font-extrabold ${
                state === 'off' ? 'border border-border-default bg-surface text-ink' : 'bg-primary-fill text-on-primary'
              }`}
            >
              Go to SportPool
            </Link>
          </div>
        </div>
      </main>
    </div>
  )
}
