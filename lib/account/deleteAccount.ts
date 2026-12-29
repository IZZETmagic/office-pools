import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { leaveAllCrews } from '@/lib/crews/store'
import { removeContactFromResend } from '@/lib/email/contacts'

// =============================================================
// Deleting an account — the one way, for a member (/api/account/delete) and for staff (/staff)
// =============================================================
// ⚠ THE OWNERSHIP CHECK RUNS FIRST, AND THE ORDER IS THE WHOLE POINT. `pools.admin_user_id` is NOT NULL
// with no action on delete, so somebody who runs a pool can't go. Until 2026-09-02 that was asked last:
// a pool admin was refused after every pick and score they had was already gone. The 400 read like a
// refusal and was actually a receipt. Crews come next, for the same reason.
//
// ⚠ Not one transaction. If a step fails part-way `started` is true: some of it has gone, and running
// it again carries on from there. Every step is safe to repeat.
//
// This hard-deletes, unlike leaving a pool, which retires entries (migrations 056/057).
// =============================================================

export type DeleteResult =
  | { ok: true }
  | {
      ok: false
      status: 400 | 500
      error: string
      /** Something had already been deleted when it stopped. */
      started: boolean
      ownedPools?: { poolId: string; poolName: string }[]
    }

/** Everything an entry holds that is deleted before the entry itself. */
const ENTRY_TABLES = [
  ['match_scores', 'match scores'],
  ['bonus_scores', 'bonus scores'],
  ['predictions', 'predictions'],
  ['group_predictions', 'group predictions'],
  ['special_predictions', 'special predictions'],
  ['player_scores', 'player scores'],
] as const

/** Records that outlive the person and only name them. Each blocks the delete until it's cleared. */
const CLEARED = [
  ['broadcast_log', 'sent_by'],
  ['match_reset_log', 'reset_by_user_id'],
  ['pool_round_states', 'opened_by'],
  ['sync_settings', 'updated_by'],
  // A pool they archived and then handed over, and a match they corrected
  ['pools', 'archived_by'],
  ['league_fixtures', 'manual_override_by'],
] as const

export async function deleteAccount(
  admin: SupabaseClient,
  a: { userId: string; /** Null for a profile that never had a sign-in. */ authUserId: string | null; authEmail: string | null | undefined },
): Promise<DeleteResult> {
  let started = false
  const stop = (error: string): DeleteResult => ({ ok: false, status: 500, error, started })

  const { data: ownedPools, error: ownedErr } = await admin
    .from('pools')
    .select('pool_id, pool_name')
    .eq('admin_user_id', a.userId)
    .returns<{ pool_id: string; pool_name: string }[]>()
  // ⚠ A failed check must not read as "runs nothing", which would open the delete to everybody
  if (ownedErr) return stop('Could not verify pool ownership. Nothing was deleted.')
  if (ownedPools && ownedPools.length > 0) {
    return {
      ok: false,
      status: 400,
      started,
      error: 'You still administer one or more pools. Transfer admin to another member before deleting your account.',
      ownedPools: ownedPools.map((p) => ({ poolId: p.pool_id, poolName: p.pool_name })),
    }
  }

  // Crews (154): crew_members goes with the users row, which on its own could leave a crew with no
  // captain. So they leave each one first, as a person leaving does.
  const crews = await leaveAllCrews(admin, a.userId)
  if (crews.failed.length > 0) {
    console.error('[deleteAccount] leaving crews failed:', crews.failed)
    return stop('Could not hand over your crews. Your account was not deleted — please try again.')
  }

  // The address to take off the email list, read now because its row is deleted below. A failed read
  // doesn't stop somebody leaving: the sign-in address is removed regardless.
  const { data: emailRow, error: emailErr } = await admin
    .from('users')
    .select('email')
    .eq('user_id', a.userId)
    .maybeSingle<{ email: string | null }>()
  if (emailErr) console.error('[deleteAccount] reading the email for Resend failed:', emailErr.message)

  const { data: members, error: membersErr } = await admin.from('pool_members').select('member_id').eq('user_id', a.userId)
  if (membersErr) return stop('Failed to read pool memberships')
  const memberIds = (members ?? []).map((m) => m.member_id as string)
  let entryIds: string[] = []
  if (memberIds.length > 0) {
    const { data: entries, error: entriesErr } = await admin.from('pool_entries').select('entry_id').in('member_id', memberIds)
    if (entriesErr) return stop('Failed to read pool entries')
    entryIds = (entries ?? []).map((e) => e.entry_id as string)
  }

  if (entryIds.length > 0) {
    started = true
    for (const [table, what] of ENTRY_TABLES) {
      const { error } = await admin.from(table).delete().in('entry_id', entryIds)
      if (error) return stop(`Failed to delete ${what}`)
    }
  }
  if (memberIds.length > 0) {
    started = true
    const { error } = await admin.from('pool_entries').delete().in('member_id', memberIds)
    if (error) return stop('Failed to delete pool entries')
  }
  const { error: leaveErr } = await admin.from('pool_members').delete().eq('user_id', a.userId)
  if (leaveErr) return stop('Failed to delete pool memberships')

  // The delivery record (176) needs no line for its user_id, which is set null with the users row. What
  // it keeps by ADDRESS (an invitation sent before they had an account) is cleared here.
  await Promise.all([
    a.authEmail
      ? admin.from('notification_deliveries').update({ address: null }).eq('address', a.authEmail.trim().toLowerCase())
      : Promise.resolve(),
    ...CLEARED.map(([table, column]) => admin.from(table).update({ [column]: null }).eq(column, a.userId)),
  ])
  // These two can't be cleared, only deleted: the column that names them is NOT NULL
  await admin.from('admin_audit_log').delete().eq('performed_by', a.userId)
  await admin.from('sent_announcements').delete().eq('sent_by', a.userId)

  started = true
  const { error: userErr } = await admin
    .from('users')
    .delete()
    .eq('user_id', a.userId)
  if (userErr) return stop('Failed to delete user record: ' + userErr.message)

  if (a.authUserId) {
    const { error: authError } = await admin.auth.admin.deleteUser(a.authUserId)
    if (authError) return stop('Failed to delete auth user')
  }

  // Off the email list (R11-02), after both deletes: if deletion fails the account still exists, and so
  // should its place on the list. A Resend outage never stops somebody leaving, so it's only logged.
  // Both addresses when they differ: a profile email change can leave the sign-in on the older one.
  const addresses = [...new Set([emailRow?.email, a.authEmail].map((e) => e?.trim() ?? '').filter((e) => e.length > 0))]
  for (const address of addresses) {
    const { error: resendErr } = await removeContactFromResend(address)
    if (resendErr) console.error('[deleteAccount] Resend contact not removed:', resendErr)
  }
  return { ok: true }
}
