'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { FormField } from '@/components/ui/FormField'
import type { PersonData, PersonLite, PoolLite } from '@/lib/staff/types'
import { count } from '@/lib/staff/words'
import { Actions, area, Ask, Find, TypeBack, typedBack, useIsSuper } from './Act'
import { useStaff } from './data'

type Open = 'code' | 'add' | 'note' | 'unflag' | 'delete' | null

export function PersonActions({ d }: { d: PersonData }) {
  const { base } = useStaff()
  const router = useRouter()
  const boss = useIsSuper()
  const [open, setOpen] = useState<Open>(null)
  const [pool, setPool] = useState<PoolLite | null>(null)
  const [note, setNote] = useState('')
  const [flag, setFlag] = useState(false)
  const [typed, setTyped] = useState('')
  const close = () => {
    setOpen(null)
    setPool(null)
    setNote('')
    setFlag(false)
    setTyped('')
  }
  const { id, username, email } = d.person
  const word = username || email
  const runs = d.pools.filter((p) => p.owner)
  return (
    <>
      <Actions
        items={[
          d.signsInWith.length > 0 && { label: 'Send a password code', open: () => setOpen('code') },
          boss && { label: 'Add to a pool', open: () => setOpen('add') },
          { label: d.flagged ? 'Add a note' : 'Add a note or flag', open: () => setOpen('note') },
          d.flagged && { label: 'Take the flag off', open: () => setOpen('unflag') },
          boss && { label: 'Delete account', danger: true, open: () => setOpen('delete') },
        ]}
      />
      {open === 'code' && <Ask title="Send a password code" sub={`Goes to ${d.signInEmail ?? email}.`} button="Send code" path={`/person/${id}/do/code`} onClose={close} />}
      {open === 'add' && (
        <Ask title="Add to a pool" button="Add" path={`/pool/${pool?.id}/do/add`} body={{ userId: id }} ready={!!pool} onClose={close}>
          <Find kind="pool" label="Pool or code" picked={pool} onPick={(p) => setPool(p as PoolLite | null)} />
        </Ask>
      )}
      {open === 'note' && (
        <Ask title="Add a note" sub="Only staff see it." button="Add note" why={null} path={`/person/${id}/do/note`} body={{ note, flag }} ready={note.trim() !== ''} onClose={close}>
          <FormField label="Note"><textarea value={note} onChange={(e) => setNote(e.target.value)} rows={4} maxLength={4000} className={area} /></FormField>
          {!d.flagged && (
            <label className="flex items-center gap-2.5 text-sm font-bold text-ink">
              <input type="checkbox" checked={flag} onChange={(e) => setFlag(e.target.checked)} className="size-5 accent-primary-600" />
              Flag this account
            </label>
          )}
        </Ask>
      )}
      {open === 'unflag' && <Ask title="Take the flag off" button="Take off" path={`/person/${id}/do/unflag`} onClose={close} />}
      {open === 'delete' && (
        <Ask
          title="Delete account"
          sub="Their account, picks and messages go. This can’t be undone."
          warning={runs.length ? `${runs.length === 1 ? `${runs[0].pool.name} needs` : `${count(runs.length, 'pool')} need`} a new admin first.` : undefined}
          button="Delete account"
          danger
          path={`/person/${id}/delete`}
          body={{ confirm: typed.trim() }}
          ready={typedBack(word, typed)}
          onClose={close}
          onDone={() => router.replace(base)}
        >
          {!runs.length && <TypeBack word={word} value={typed} onChange={setTyped} />}
        </Ask>
      )}
    </>
  )
}

/** Shared by the entry page and a pool's members. */
export const RemoveFromPool = ({ person, pool, onClose, onDone }: { person: PersonLite; pool: PoolLite; onClose: () => void; onDone?: () => void }) => (
  <Ask title={`Remove ${person.name}`} sub={`From ${pool.name}. They’re told, and their picks come back if they rejoin.`} button="Remove" danger path={`/pool/${pool.id}/do/remove`} body={{ userId: person.id }} onClose={onClose} onDone={onDone} />
)
