// The old admin's log says who was staff from the row itself (233), not from the account today: that
// account stops being a super admin, and what it did as staff mustn't turn into a pool admin's change.
import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'
import { fakeDb } from '@/lib/crews/__tests__/fakeDb'
import { readActivity } from '../read/activity'

const row = (id: string, by_staff: boolean, day: string) => ({
  id, performed_at: `2026-12-${day}T10:00:00Z`, action: 'update_design', summary: `Change ${id}`, by_staff,
  performed_by: 'sam', performer: { user_id: 'sam', full_name: 'Sam Lee', username: 'sam' }, person: null, pool: null,
})
const read = async (filter: 'all' | 'staff' | 'admins') => {
  const db = fakeDb({ admin_audit_log: [row('then', true, '01'), row('since', false, '02')], staff_log: [], pool_membership_events: [] })
  return (await readActivity(db.client as unknown as SupabaseClient, filter, null)).rows.map((r) => [r.text, r.who])
}

describe('the old log', () => {
  it('labels each row by what it was when it was written, for one person doing both', async () => {
    expect(await read('all')).toEqual([['Change since', 'admin'], ['Change then', 'staff']])
  })
  it('filters the same way', async () => {
    expect(await read('staff')).toEqual([['Change then', 'staff']])
    expect(await read('admins')).toEqual([['Change since', 'admin']])
  })
})
