'use client'

import { useState } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { FormField } from '@/components/ui/FormField'
import { Input } from '@/components/ui/Input'
import type { TeamMember } from '@/lib/staff/types'
import { whenWords } from '@/lib/staff/words'
import { Ask, type Action } from './Act'
import { useLoad } from './data'
import { Load, PageHead, Panel, Pills, Table } from './parts'

type Role = TeamMember['role']
const ROLES = [{ key: 'support', label: 'Support' }, { key: 'super_admin', label: 'Super admin' }] as const
const roleWords = (r: Role) => (r === 'super_admin' ? 'Super admin' : 'Support')

const CAN: Array<[string, boolean]> = [
  ['Search, people, pools and reports', true],
  ['Password codes, notes and flags', true],
  ['Activity log and System health', true],
  ['Change a pool or its members', false],
  ['Adjust points', false],
  ['Delete a person or pool', false],
  ['Broadcast', false],
  ['Pause match updates', false],
  ['Dashboard, Finance and Staff', false],
]

type Doing = { what: 'add' } | { what: 'role' | 'authenticator' | 'off' | 'on'; who: TeamMember }

export function Team() {
  const team = useLoad<TeamMember[]>('/staff')
  const [doing, setDoing] = useState<Doing | null>(null)
  const close = () => setDoing(null)
  return (
    <>
      <PageHead title="Staff and roles"><Button size="sm" onClick={() => setDoing({ what: 'add' })}>Add someone</Button></PageHead>
      <Panel title="Staff">
        <Load of={team}>
          {(list) => (
            <Table
              heads={[{ label: 'Person' }, { label: 'Role' }, { label: 'Last here' }, { label: 'Change', right: true, hidden: true }]}
              rows={list.map((s) => ({
                key: s.id,
                cells: [
                  <span key="n" className="flex flex-col"><span className="font-bold [overflow-wrap:anywhere]">{s.name}</span><span className="text-13 text-muted [overflow-wrap:anywhere]">{s.email}</span></span>,
                  s.active ? <Badge key="r" variant={s.role === 'super_admin' ? 'blue' : 'gray'}>{roleWords(s.role)}</Badge> : <Badge key="r" variant="gray">No access</Badge>,
                  s.last ? whenWords(s.last) : 'Never',
                  s.me ? <span key="c" className="text-muted">You</span> : <Buttons key="c" who={s} onPick={setDoing} />,
                ],
              }))}
            />
          )}
        </Load>
      </Panel>
      <Panel title="What each role can do">
        <Table
          heads={[{ label: 'Can' }, { label: 'Support' }, { label: 'Super admin' }]}
          rows={CAN.map(([what, support]) => ({ key: what, cells: [<span key="w" className="font-bold">{what}</span>, support ? 'Yes' : 'No', 'Yes'] }))}
        />
      </Panel>
      {doing?.what === 'add' && <Add onClose={close} />}
      {doing?.what === 'role' && <ChangeRole who={doing.who} onClose={close} />}
      {doing?.what === 'authenticator' && <Ask title="Reset authenticator" sub={`${doing.who.name} sets up a new one the next time they sign in`} button="Reset" danger path="/staff/do/authenticator" body={{ id: doing.who.id }} onClose={close} />}
      {doing?.what === 'off' && <Ask title="Turn off access" sub={`${doing.who.name} can’t get in from now`} button="Turn off" danger path="/staff/do/off" body={{ id: doing.who.id }} onClose={close} />}
      {doing?.what === 'on' && <Ask title="Turn on access" sub={`${doing.who.name}, ${roleWords(doing.who.role)}`} button="Turn on" path="/staff/do/on" body={{ id: doing.who.id }} onClose={close} />}
    </>
  )
}

function Buttons({ who, onPick }: { who: TeamMember; onPick: (d: Doing) => void }) {
  const items: Action[] = who.active
    ? [
        { label: 'Role', open: () => onPick({ what: 'role', who }) },
        { label: 'Authenticator', open: () => onPick({ what: 'authenticator', who }) },
        { label: 'Turn off', danger: true, open: () => onPick({ what: 'off', who }) },
      ]
    : [{ label: 'Turn on', open: () => onPick({ what: 'on', who }) }]
  return (
    <span className="flex flex-wrap justify-end gap-2">
      {items.map((a) => a && <Button key={a.label} size="sm" variant="gray" onClick={a.open} aria-label={`${a.label}: ${who.name}`} className={a.danger ? 'text-red-text' : undefined}>{a.label}</Button>)}
    </span>
  )
}

const RolePick = ({ value, onPick }: { value: Role; onPick: (r: Role) => void }) => (
  <div className="flex flex-col gap-1.5">
    <span className="t-caption text-muted">Role</span>
    <Pills<Role> label="Role" options={[...ROLES]} value={value} onPick={onPick} />
  </div>
)

function Add({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('support')
  return (
    <Ask title="Add someone" button="Add" why={null} path="/staff/do/add" body={{ name: name.trim(), email: email.trim(), role }} ready={!!name.trim() && !!email.trim()} onClose={onClose}>
      <FormField label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="off" /></FormField>
      <FormField label="Email"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={120} placeholder="name@sportpool.io" autoComplete="off" autoCapitalize="none" spellCheck={false} /></FormField>
      <RolePick value={role} onPick={setRole} />
    </Ask>
  )
}

function ChangeRole({ who, onClose }: { who: TeamMember; onClose: () => void }) {
  const [role, setRole] = useState<Role>(who.role)
  return (
    <Ask title="Change role" sub={who.name} button="Save" path="/staff/do/role" body={{ id: who.id, role }} ready={role !== who.role} onClose={onClose}>
      <RolePick value={role} onPick={setRole} />
    </Ask>
  )
}
