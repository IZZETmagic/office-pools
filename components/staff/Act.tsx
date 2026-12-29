'use client'

import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { FormField } from '@/components/ui/FormField'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import type { PersonLite, PoolLite } from '@/lib/staff/types'
import { cn } from '@/lib/utils/cn'
import { Refused, useStaff } from './data'
import { Face, ModeTile, Panel } from './parts'

export const area = 'w-full rounded-control border border-transparent bg-mist px-4 py-3 text-base text-ink transition-colors placeholder:text-muted/70 focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-600/20 disabled:opacity-50'

const SAID: Record<string, string> = { role: 'Only a super admin can do this.', not_found: 'It isn’t here any more.' }
// A lost connection looks the same as a failure, and the work may have gone through
const UNSURE = 'That didn’t finish. Check the page before you try again.'

/**
 * One thing to do, and why. The button locks while it runs. Done: it closes, says so, and the page
 * reads again. Not done: it stays open with the reason and everything typed.
 */
export function Ask({ title, sub, warning, button, danger, path, body, ready = true, why = 'Why', whyNote, children, onClose, onDone }: {
  title: string
  sub?: string
  /** Why it can't be done yet. The button stays off. */
  warning?: string
  button: string
  danger?: boolean
  path: string
  body?: Record<string, unknown>
  ready?: boolean
  /** The label of the reason, or null for the few that don't ask. */
  why?: string | null
  whyNote?: string
  children?: ReactNode
  onClose: () => void
  onDone?: () => void
}) {
  const { api, onSignedOut, onChanged } = useStaff()
  const { showToast } = useToast()
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // After a refusal the page is read again only once this is closed: a report somebody else dealt with
  // leaves the list, and would take this and its reason with it
  const [stale, setStale] = useState(false)
  const close = () => {
    if (busy) return
    onClose()
    if (stale) onChanged()
  }
  const can = ready && !warning && (why === null || reason.trim() !== '')

  async function send(e: FormEvent) {
    e.preventDefault()
    if (!can || busy) return
    setBusy(true)
    setError(null)
    try {
      const answer = await api.act(path, { ...body, ...(why !== null && { why: reason.trim() }) })
      showToast(answer.but ? `${answer.done}. ${answer.but}` : answer.done, answer.but ? 'warning' : 'success')
      onClose()
      onDone?.()
      onChanged()
    } catch (e) {
      const refused = e instanceof Refused ? e : null
      if (refused && ['signed_out', 'needs_code', 'not_staff'].includes(refused.reason)) return onSignedOut()
      setError(refused?.words ?? SAID[refused?.reason ?? ''] ?? UNSURE)
      setBusy(false)
      setStale(true)
    }
  }

  return (
    <Modal isOpen onClose={close} title={title} size="sm">
      <form onSubmit={send} aria-busy={busy} className="flex flex-col gap-4 overflow-y-auto px-4 py-5 sm:px-6">
        {sub && <p className="text-sm text-muted">{sub}</p>}
        {warning && <Alert variant="warning" className="">{warning}</Alert>}
        <fieldset disabled={busy} className="contents">
          {children}
          {why !== null && (
            <FormField label={why} helperText={whyNote}>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} autoComplete="off" />
            </FormField>
          )}
        </fieldset>
        {error && <Alert variant="error" className="">{error}</Alert>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="gray" onClick={close} disabled={busy}>Cancel</Button>
          <Button type="submit" variant={danger ? 'danger' : 'primary'} disabled={!can} loading={busy}>{button}</Button>
        </div>
      </form>
    </Modal>
  )
}

/** Type the name back, for the two things that can't be undone. */
export function TypeBack({ word, value, onChange }: { word: string; value: string; onChange: (v: string) => void }) {
  return (
    <FormField label={`Type ${word} to confirm`}>
      <Input value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} />
    </FormField>
  )
}
export const typedBack = (word: string, value: string) => word !== '' && value.trim().toLowerCase() === word.toLowerCase()

type Found = { kind: 'person'; it: PersonLite } | { kind: 'pool'; it: PoolLite }

/** Search for one person or pool and choose it. Chosen by row, never by what was typed. */
export function Find({ kind, label, picked, onPick }: { kind: Found['kind']; label: string; picked: Found['it'] | null; onPick: (it: Found['it'] | null) => void }) {
  const { api } = useStaff()
  const [q, setQ] = useState('')
  const [got, setGot] = useState<{ q: string; list: Found[] | null } | null>(null)
  const list = useId()
  const asked = q.trim()

  useEffect(() => {
    if (asked.length < 2) return
    let current = true
    const timer = setTimeout(() => {
      api.search(asked).then(
        (r) => current && setGot({ q: asked, list: (kind === 'person' ? r.people.map((it) => ({ kind: 'person', it }) as const) : r.pools.map((it) => ({ kind: 'pool', it }) as const)).slice(0, 5) }),
        () => current && setGot({ q: asked, list: null }),
      )
    }, 250)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [api, asked, kind])

  const face = (f: Found) => (f.kind === 'person' ? <Face person={f.it} size={32} /> : <ModeTile mode={f.it.mode} />)
  const under = (f: Found) => (f.kind === 'person' ? [f.it.username, f.it.email] : [f.it.competition, f.it.code]).filter(Boolean).join(' · ')
  const row = (f: Found) => (
    <>
      {face(f)}
      <span className="flex min-w-0 flex-1 flex-col text-left">
        <span className="font-bold text-ink [overflow-wrap:anywhere]">{f.it.name}</span>
        <span className="text-13 text-muted [overflow-wrap:anywhere]">{under(f)}</span>
      </span>
    </>
  )
  if (picked) {
    return (
      <div className="flex items-center gap-3 rounded-control bg-mist p-3">
        {row({ kind, it: picked } as Found)}
        <Button type="button" variant="ghost" size="sm" onClick={() => onPick(null)}>Change</Button>
      </div>
    )
  }
  const shown = asked.length >= 2 ? got : null
  return (
    <div className="flex flex-col gap-2">
      <FormField label={label}>
        <Input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          // Enter would send the form; here it means "search"
          onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
          autoComplete="off"
          maxLength={100}
          aria-controls={list}
        />
      </FormField>
      <div id={list} role="status" className={cn('flex flex-col gap-1', !shown && 'sr-only')}>
        {shown?.list === null && <p className="text-13 text-muted">The search didn’t work.</p>}
        {shown?.list?.length === 0 && <p className="text-13 text-muted">Nothing matches.</p>}
        {shown?.list?.map((f) => (
          <button key={f.it.id} type="button" onClick={() => onPick(f.it)} className="flex items-center gap-3 rounded-control p-2 transition-colors hover:bg-mist focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40">
            {row(f)}
          </button>
        ))}
      </div>
    </div>
  )
}

export type Action = { label: string; danger?: boolean; open: () => void } | false | null | undefined

export function Actions({ items }: { items: Action[] }) {
  const shown = items.filter((i): i is Exclude<Action, false | null | undefined> => !!i)
  if (shown.length === 0) return null
  return (
    <Panel title="Actions">
      <div className="flex flex-col gap-2 px-4 pb-5 sm:px-6">
        {shown.map((a) => (
          <Button key={a.label} type="button" variant="gray" fullWidth onClick={a.open} className={a.danger ? 'text-red-text' : undefined}>{a.label}</Button>
        ))}
      </div>
    </Panel>
  )
}

export const useIsSuper = () => useStaff().me?.role === 'super_admin'
