'use client'

import Link from 'next/link'
import { createContext, useCallback, useContext, useEffect, useState, type ComponentProps } from 'react'
import type { SearchResult, SignInAnswer } from '@/lib/staff/types'

export type StaffApi = {
  /** `/person/<id>`, `/activity?filter=staff` … */
  load: <T>(path: string) => Promise<T>
  search: (q: string) => Promise<SearchResult>
  signIn: (body: Record<string, string>) => Promise<SignInAnswer>
  signOut: () => Promise<void>
}

/** A call the server refused. `reason` is the gate's word for it, or not_found / failed. */
export class Refused extends Error {
  constructor(public reason: string) {
    super(reason)
  }
}
const GATE = ['signed_out', 'needs_code', 'not_staff']

async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/staff/api${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  })
  const answer = await res.json().catch(() => ({ error: 'failed' }))
  if (!res.ok) throw new Refused(answer.error ?? 'failed')
  return answer as T
}

export const liveApi: StaffApi = {
  load: (path) => call(path),
  search: (q) => call('/search', { q }),
  signIn: (body) => call('/sign-in', body),
  signOut: () => call('/sign-out', {}),
}

type Context = { api: StaffApi; base: string; onSignedOut: () => void; q: string; setQ: (q: string) => void }
export const StaffContext = createContext<Context | null>(null)

export function useStaff(): Context {
  const c = useContext(StaffContext)
  if (!c) throw new Error('useStaff outside StaffApp')
  return c
}

export type Loaded<T> = { data: T | null; error: 'not_found' | 'failed' | null; retry: () => void }

/** One read. The old answer goes the moment the path changes, so one person is never shown as another. */
export function useLoad<T>(path: string | null): Loaded<T> {
  const { api, onSignedOut } = useStaff()
  const [got, setGot] = useState<{ path: string; data: T | null; error: Loaded<T>['error'] } | null>(null)
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    if (path === null) return
    let current = true
    api.load<T>(path).then(
      (data) => current && setGot({ path, data, error: null }),
      (e) => {
        if (!current) return
        const reason = e instanceof Refused ? e.reason : 'failed'
        if (GATE.includes(reason)) onSignedOut()
        else setGot({ path, data: null, error: reason === 'not_found' ? 'not_found' : 'failed' })
      },
    )
    return () => {
      current = false
    }
  }, [api, onSignedOut, path, turn])
  const retry = useCallback(() => {
    setGot(null)
    setTurn((t) => t + 1)
  }, [])
  const now = got?.path === path ? got : null
  return { data: now?.data ?? null, error: now?.error ?? null, retry }
}

export type Page<T> = { rows: T[]; next: string | null }

/** A list a page at a time: "Show more" adds the next page under it. */
export function usePages<T>(path: string) {
  const { api, onSignedOut } = useStaff()
  const first = useLoad<Page<T>>(path)
  const [more, setMore] = useState<{ path: string; rows: T[]; next: string | null } | null>(null)
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle')
  const mine = more?.path === path ? more : null
  const next = mine ? mine.next : first.data?.next ?? null
  const rows = first.data ? [...first.data.rows, ...(mine?.rows ?? [])] : null

  async function showMore() {
    if (!next || state === 'busy') return
    setState('busy')
    try {
      const page = await api.load<Page<T>>(`${path}${path.includes('?') ? '&' : '?'}before=${encodeURIComponent(next)}`)
      setMore({ path, rows: [...(mine?.rows ?? []), ...page.rows], next: page.next })
      setState('idle')
    } catch (e) {
      if (e instanceof Refused && GATE.includes(e.reason)) onSignedOut()
      setState('failed')
    }
  }
  return { ...first, rows, next, showMore, moreState: state }
}

/** A link inside the portal. */
export function StaffLink({ to, ...props }: Omit<ComponentProps<typeof Link>, 'href'> & { to: string }) {
  const { base } = useStaff()
  return <Link href={`${base}${to}`} prefetch={false} {...props} />
}
