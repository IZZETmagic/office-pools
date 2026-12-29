'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { ActionMenu } from '@/components/ui/ActionMenu'
import { FormField } from '@/components/ui/FormField'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import type { MemberRow, PersonLite, PoolData, PoolLite } from '@/lib/staff/types'
import { count } from '@/lib/staff/words'
import { Actions, Ask, Find, TypeBack, typedBack, useIsSuper } from './Act'
import { useLoad, useStaff } from './data'
import { Load } from './parts'
import { RemoveFromPool } from './PersonActions'

type Open = 'code' | 'joining' | 'hand' | 'add' | 'archive' | 'delete' | null

export function PoolActions({ d }: { d: PoolData }) {
  const { base } = useStaff()
  const router = useRouter()
  const boss = useIsSuper()
  const [open, setOpen] = useState<Open>(null)
  const [text, setText] = useState('')
  const [person, setPerson] = useState<PersonLite | null>(null)
  if (!boss) return null
  const { id, code, name, state, members } = d.pool
  const close = () => {
    setOpen(null)
    setText('')
    setPerson(null)
  }
  const does = (what: string) => `/pool/${id}/do/${what}`
  const archived = state === 'archived'
  const live = !archived && state !== 'finished'
  return (
    <>
      <Actions
        items={[
          !archived && { label: 'Edit pool code', open: () => setOpen('code') },
          live && { label: d.joining ? 'Close joining' : 'Open joining', open: () => setOpen('joining') },
          members > 0 && { label: 'Hand over to another member', open: () => setOpen('hand') },
          live && d.joining && { label: 'Add a member', open: () => setOpen('add') },
          { label: archived ? 'Bring pool back' : 'Archive pool', open: () => setOpen('archive') },
          { label: 'Delete pool', danger: true, open: () => setOpen('delete') },
        ]}
      />
      {open === 'code' && (
        <Ask title="Edit pool code" sub="The old code stops working." button="Save" path={does('code')} body={{ code: text }} ready={text.trim().length >= 4 && text.trim() !== code} onClose={close}>
          <FormField label="New code" helperText={`Now ${code}`}><Input value={text} onChange={(e) => setText(e.target.value.toUpperCase())} maxLength={20} autoComplete="off" spellCheck={false} /></FormField>
        </Ask>
      )}
      {open === 'joining' && <Ask title={d.joining ? 'Close joining' : 'Open joining'} sub={d.joining ? 'Nobody new can join.' : 'Anyone with the code can join.'} button={d.joining ? 'Close' : 'Open'} path={does('joining')} body={{ open: !d.joining }} onClose={close} />}
      {open === 'hand' && <HandOver pool={d.pool} owner={d.runBy} onClose={close} />}
      {open === 'add' && (
        <Ask title="Add a member" button="Add" path={does('add')} body={{ userId: person?.id }} ready={!!person} onClose={close}>
          <Find kind="person" label="Name or email" picked={person} onPick={(p) => setPerson(p as PersonLite | null)} />
        </Ask>
      )}
      {open === 'archive' && <Ask title={archived ? 'Bring pool back' : 'Archive pool'} sub={archived ? 'Its members are told.' : 'Members can still open it, read only. They’re told.'} button={archived ? 'Bring back' : 'Archive'} path={does('archive')} body={{ archived: !archived }} onClose={close} />}
      {open === 'delete' && (
        <Ask title="Delete pool" sub={`${name}: ${count(members, 'member')}, their picks and points go. This can’t be undone.`} button="Delete pool" danger path={does('delete')} body={{ confirm: text.trim() }} ready={typedBack(code, text)} onClose={close} onDone={() => router.replace(base)}>
          <TypeBack word={code} value={text} onChange={setText} />
        </Ask>
      )}
    </>
  )
}

function HandOver({ pool, owner, onClose }: { pool: PoolLite; owner: PersonLite | null; onClose: () => void }) {
  const names = useLoad<Array<{ id: string; name: string; username: string }>>(`/pool/${pool.id}/members/names`)
  const [to, setTo] = useState('')
  return (
    <Ask title="Hand over" sub={owner ? `${owner.name} becomes a member.` : undefined} button="Hand over" path={`/pool/${pool.id}/do/hand-over`} body={{ userId: to }} ready={to !== ''} onClose={onClose}>
      <Load of={names}>
        {(list) => (
          <FormField label="New admin">
            <Select fullWidth value={to} onChange={(e) => setTo(e.target.value)}>
              <option value="">Choose</option>
              {list.filter((m) => m.id !== owner?.id).map((m) => <option key={m.id} value={m.id}>{`${m.name} (${m.username})`}</option>)}
            </Select>
          </FormField>
        )}
      </Load>
    </Ask>
  )
}

/** What can be done to one member, on their row. */
export function MemberMenu({ r, pool }: { r: MemberRow; pool: PoolLite }) {
  const [open, setOpen] = useState<'role' | 'hand' | 'remove' | null>(null)
  const close = () => setOpen(null)
  const role = r.runs ? 'player' : 'admin'
  const does = (what: string) => `/pool/${pool.id}/do/${what}`
  return (
    <>
      <ActionMenu
        items={[
          ...(r.owner && r.runs ? [] : [{ key: 'role', label: r.runs ? 'Make a member' : 'Make an admin', onSelect: () => setOpen('role') }, { key: 'hand', label: 'Hand the pool over', onSelect: () => setOpen('hand') }]),
          { key: 'remove', label: 'Remove from pool', onSelect: () => setOpen('remove'), destructive: true, disabled: r.runs || r.owner },
        ]}
      />
      {open === 'role' && <Ask title={r.runs ? 'Make a member' : 'Make an admin'} sub={r.person.name} button={r.runs ? 'Make a member' : 'Make an admin'} path={does('role')} body={{ userId: r.person.id, role }} onClose={close} />}
      {open === 'hand' && <Ask title="Hand over" sub={`${r.person.name} runs it from now on.`} button="Hand over" path={does('hand-over')} body={{ userId: r.person.id }} onClose={close} />}
      {open === 'remove' && <RemoveFromPool person={r.person} pool={pool} onClose={close} />}
    </>
  )
}
