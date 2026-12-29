'use client'

import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import type { Me, Waiting } from '@/lib/staff/types'
import { Activity } from './Activity'
import { Broadcast } from './Broadcast'
import { Dashboard } from './Dashboard'
import { liveApi, Refused, StaffContext, type StaffApi } from './data'
import { DesignPages } from './DesignPages'
import { Entry } from './Entry'
import { Finance } from './Finance'
import { Health } from './Health'
import { Home } from './Home'
import { Person } from './Person'
import { Pool } from './Pool'
import { Reports } from './Reports'
import { Shell } from './Shell'
import { SignIn } from './SignIn'
import { Team } from './Team'

/**
 * The staff portal. Lives in the layout, so moving about keeps the sign-in and the last search.
 * The server decides who gets anything (`lib/staff/gate.ts`); this only decides what to draw.
 */
export function StaffApp({ api = liveApi, base = '/staff' }: { api?: StaffApi; base?: string }) {
  const path = (usePathname() ?? base).slice(base.length).replace(/\/$/, '')
  const [me, setMe] = useState<Me | 'out' | 'failed' | null>(null)
  const [turn, setTurn] = useState(0)
  const [q, setQ] = useState('')
  const [changes, setChanges] = useState(0)
  const [designWhy, setDesignWhy] = useState<{ poolId: string; why: string } | null>(null)
  const [waiting, setWaiting] = useState<Waiting | null>(null)

  useEffect(() => {
    let current = true
    api.load<Me>('/me').then(
      (m) => current && setMe(m),
      (e) => current && setMe(e instanceof Refused && e.reason !== 'failed' ? 'out' : 'failed'),
    )
    return () => {
      current = false
    }
  }, [api, turn])

  // The menu's count: read on the way in, after a change, and whenever a page opens
  const signedIn = me !== null && typeof me === 'object' ? me : null
  useEffect(() => {
    if (!signedIn) return
    let current = true
    api.load<Waiting>('/reports/count').then((w) => current && setWaiting(w), () => current && setWaiting(null))
    return () => {
      current = false
    }
  }, [api, signedIn, changes, path])

  const onSignedOut = useCallback(() => setMe('out'), [])
  const again = useCallback(() => {
    setMe(null)
    setTurn((t) => t + 1)
  }, [])
  const onChanged = useCallback(() => setChanges((n) => n + 1), [])
  const context = useMemo(
    () => ({ api, base, onSignedOut, q, setQ, me: signedIn, changes, onChanged, designWhy, setDesignWhy, waiting }),
    [api, base, onSignedOut, q, signedIn, changes, onChanged, designWhy, waiting],
  )

  async function signOut() {
    try {
      await api.signOut()
      setQ('')
      setDesignWhy(null)
      setMe('out')
    } catch {
      setMe('failed')
    }
  }

  const [, kind, id, tab = '', part = ''] = path.split('/')
  return (
    <StaffContext.Provider value={context}>
      {me === null ? (
        <main className="grid min-h-dvh place-items-center bg-snow"><p role="status" className="text-muted">Loading…</p></main>
      ) : me === 'failed' ? (
        <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-snow">
          <p role="alert" className="text-muted">That didn’t load.</p>
          <Button variant="gray" size="sm" onClick={again}>Try again</Button>
        </main>
      ) : me === 'out' ? (
        <SignIn onIn={again} />
      ) : (
        <Shell me={me} path={path} onSignOut={signOut}>
          {!kind ? <Home me={me} />
            : kind === 'activity' ? <Activity />
            : kind === 'reports' ? <Reports />
            : kind === 'broadcast' ? <Broadcast />
            : kind === 'finance' ? <Finance />
            : kind === 'health' ? <Health />
            : kind === 'dashboard' ? <Dashboard />
            : kind === 'staff' ? <Team />
            : kind === 'pool' && id && tab === 'customize' ? <DesignPages key={id} id={id} part={part} />
            : kind === 'person' && id ? <Person key={id} id={id} tab={tab} />
            : kind === 'entry' && id ? <Entry key={id} id={id} />
            : kind === 'pool' && id ? <Pool key={id} id={id} tab={tab} />
            : <p className="py-10 text-center text-muted">There’s nothing here.</p>}
        </Shell>
      )}
    </StaffContext.Provider>
  )
}
