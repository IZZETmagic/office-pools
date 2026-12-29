'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { FormField } from '@/components/ui/FormField'
import { Input } from '@/components/ui/Input'
import type { EntryData } from '@/lib/staff/types'
import { numberWords } from '@/lib/staff/words'
import { Actions, Ask, useIsSuper } from './Act'
import { useStaff } from './data'
import { RemoveFromPool } from './PersonActions'

export function EntryActions({ e }: { e: EntryData }) {
  const { base } = useStaff()
  const router = useRouter()
  const boss = useIsSuper()
  const [open, setOpen] = useState<'points' | 'remove' | null>(null)
  const [text, setText] = useState('')
  // One per opening: sending the same one again adds nothing
  const [key, setKey] = useState('')
  if (!boss || e.retired) return null
  const lms = e.pool.mode.leagueMode === 'last_man_standing'
  const amount = /^[+-]?\d{1,5}$/.test(text.trim()) ? Number(text) : 0
  const close = () => {
    setOpen(null)
    setText('')
  }
  return (
    <>
      <Actions
        items={[
          !lms && { label: 'Adjust points', open: () => { setKey(crypto.randomUUID()); setOpen('points') } },
          { label: 'Remove from pool', danger: true, open: () => setOpen('remove') },
        ]}
      />
      {open === 'points' && (
        <Ask title="Adjust points" button="Adjust" path={`/entry/${e.entryId}/points`} body={{ amount, key }} ready={amount !== 0} whyNote={`${e.person.name} sees this.`} onClose={close}>
          <FormField label="Points, like 50 or -50" helperText={`${numberWords(e.points.total)} now${amount ? `, ${numberWords(e.points.total + amount)} after` : ''}`}>
            <Input value={text} onChange={(x) => setText(x.target.value)} maxLength={6} autoComplete="off" />
          </FormField>
        </Ask>
      )}
      {open === 'remove' && <RemoveFromPool person={e.person} pool={e.pool} onClose={close} onDone={() => router.replace(`${base}/person/${e.person.id}`)} />}
    </>
  )
}
