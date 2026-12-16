import { createAdminClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { withPerfLogging } from '@/lib/api-perf'
import { leaveAllCrews } from '@/lib/crews/store'
import { removeContactFromResend } from '@/lib/email/contacts'

async function handleDELETE() {
  const auth = await requireAuth()
  if (auth.error) return auth.error
  const { supabase, user, userData } = auth.data

  // Use admin client for the ownership check and the deletions (bypasses RLS,
  // and can delete auth users).
  const adminSupabase = createAdminClient()

  // ⚠ THIS CHECK RUNS FIRST, AND THE ORDER IS THE WHOLE POINT.
  //
  // Pool ownership blocks deletion: pools.admin_user_id is NOT NULL with NO
  // ACTION on the FK to users.user_id. Deleting an admin would orphan their
  // pool for every other member, so we require ownership transfer first.
  //
  // Until 2026-09-02 this check sat at the END of the function, after every
  // delete below had already run. So a pool admin who tapped Delete Account
  // got a 400 telling them to transfer admin first — having already lost every
  // prediction, every score and every entry in every pool they were ever in,
  // irreversibly, while keeping the account. The 400 read like a refusal and
  // was actually a receipt.
  //
  // It is also the one door in the destruction class that `pool_entries.
  // retired_at` (migrations 056/057) does NOT defend, because this route hard-
  // deletes rather than retiring. That is a separate, open question — see
  // Gate A2 in SPORTPOOL_PROGRAMME.md, which asks whether account deletion
  // needs a different answer from the other three doors. Nothing here decides
  // it; this only stops the destruction happening BEFORE we know we are
  // allowed to destroy anything.
  //
  // ⚠ Not transactional: a pool could be handed to this user between the check
  // and the deletes. That window is milliseconds and the failure is the old
  // orphaned-pool one, not data loss. Closing it properly means doing the whole
  // delete in one Postgres function, which is the same fix R1's "proper fix"
  // asks for and is not this change.
  const { data: ownedPools, error: ownedErr } = await adminSupabase
    .from('pools')
    .select('pool_id, pool_name')
    .eq('admin_user_id', userData.user_id)
    .returns<{ pool_id: string; pool_name: string }[]>()
  // ⚠ A FAILED CHECK MUST NOT READ AS "OWNS NOTHING". The discarded-error
  // pattern (`const { data } = await …`) is how this codebase has shipped
  // silent 400s before; here it would mean an unreadable `pools` table opens
  // the delete path for everyone.
  if (ownedErr) {
    return NextResponse.json(
      { error: 'Could not verify pool ownership. Nothing was deleted.' },
      { status: 500 },
    )
  }
  if (ownedPools && ownedPools.length > 0) {
    return NextResponse.json(
      {
        error: 'You still administer one or more pools. Transfer admin to another member before deleting your account.',
        ownedPools: ownedPools.map((p) => ({ poolId: p.pool_id, poolName: p.pool_name })),
      },
      { status: 400 },
    )
  }

  // Crews (154): crew_members cascades with the users row, which on its own could
  // leave a crew with no captain. Leave every crew first, exactly as a person
  // leaving does — the captaincy passes on and a last member's crew closes. If
  // that fails, stop here.
  //
  // ⚠ HERE, BEFORE ANY DELETE — for the reason the ownership check above gives.
  // Everything below is irreversible, so a refusal after it would be a receipt.
  const crews = await leaveAllCrews(adminSupabase, userData.user_id)
  if (crews.failed.length > 0) {
    console.error('[account/delete] leaving crews failed:', crews.failed)
    return NextResponse.json(
      { error: 'Could not hand over your crews. Your account was not deleted — please try again.' },
      { status: 500 },
    )
  }

  // The address to take off the email list, read NOW because the row it lives on is deleted
  // below. Every Resend sync creates the contact from `users.email` (sign-up, joins,
  // preferences, admin sync). A failed read must not stop someone leaving — the sign-in
  // email is removed regardless — so it is logged, not returned.
  const { data: emailRow, error: emailErr } = await adminSupabase
    .from('users')
    .select('email')
    .eq('user_id', userData.user_id)
    .maybeSingle<{ email: string | null }>()
  if (emailErr) console.error('[account/delete] reading the email for Resend failed:', emailErr.message)

  // Collect all member_ids for this user across all pools
  const { data: members } = await supabase
    .from('pool_members')
    .select('member_id')
    .eq('user_id', userData.user_id)

  const memberIds = members ? members.map((m: any) => m.member_id) : []

  // Collect all entry_ids for this user's members
  let entryIds: string[] = []
  if (memberIds.length > 0) {
    const { data: entries } = await supabase
      .from('pool_entries')
      .select('entry_id')
      .in('member_id', memberIds)
    entryIds = entries ? entries.map((e: any) => e.entry_id) : []
  }

  // Delete in FK-safe order: entry-level data first, then entries, then members
  if (entryIds.length > 0) {
    const { error: e1 } = await adminSupabase
      .from('match_scores')
      .delete()
      .in('entry_id', entryIds)
    if (e1) return NextResponse.json({ error: 'Failed to delete match scores' }, { status: 500 })

    const { error: e2 } = await adminSupabase
      .from('bonus_scores')
      .delete()
      .in('entry_id', entryIds)
    if (e2) return NextResponse.json({ error: 'Failed to delete bonus scores' }, { status: 500 })

    const { error: e3 } = await adminSupabase
      .from('predictions')
      .delete()
      .in('entry_id', entryIds)
    if (e3) return NextResponse.json({ error: 'Failed to delete predictions' }, { status: 500 })

    const { error: e4 } = await adminSupabase
      .from('group_predictions')
      .delete()
      .in('entry_id', entryIds)
    if (e4) return NextResponse.json({ error: 'Failed to delete group predictions' }, { status: 500 })

    const { error: e5 } = await adminSupabase
      .from('special_predictions')
      .delete()
      .in('entry_id', entryIds)
    if (e5) return NextResponse.json({ error: 'Failed to delete special predictions' }, { status: 500 })

    const { error: e6 } = await adminSupabase
      .from('player_scores')
      .delete()
      .in('entry_id', entryIds)
    if (e6) return NextResponse.json({ error: 'Failed to delete player scores' }, { status: 500 })
  }

  // Delete pool entries
  if (memberIds.length > 0) {
    const { error: eEntries } = await adminSupabase
      .from('pool_entries')
      .delete()
      .in('member_id', memberIds)
    if (eEntries) return NextResponse.json({ error: 'Failed to delete pool entries' }, { status: 500 })
  }

  // Delete pool memberships
  const { error: e7 } = await adminSupabase
    .from('pool_members')
    .delete()
    .eq('user_id', userData.user_id)
  if (e7) return NextResponse.json({ error: 'Failed to delete pool memberships' }, { status: 500 })

  // (The pool-ownership guard used to live here, after everything above had
  // already been destroyed. It is now the first thing this route does.)

  // Clear nullable NO-ACTION refs that would otherwise block the users delete.
  // (broadcast_log.sent_by, match_reset_log.reset_by_user_id,
  //  pool_round_states.opened_by, sync_settings.updated_by are all nullable + NO ACTION.)
  //
  // The delivery record (migration 176) needs no line for its user_id — the foreign key sets it
  // null when the users row goes. What it keeps by ADDRESS (an invitation sent before this person
  // had an account) is cleared here. notification_log, which nothing ever wrote, is retired.
  await Promise.all([
    user.email
      ? adminSupabase.from('notification_deliveries').update({ address: null }).eq('address', user.email.trim().toLowerCase())
      : Promise.resolve(),
    adminSupabase.from('broadcast_log').update({ sent_by: null }).eq('sent_by', userData.user_id),
    adminSupabase.from('match_reset_log').update({ reset_by_user_id: null }).eq('reset_by_user_id', userData.user_id),
    adminSupabase.from('pool_round_states').update({ opened_by: null }).eq('opened_by', userData.user_id),
    adminSupabase.from('sync_settings').update({ updated_by: null }).eq('updated_by', userData.user_id),
  ])

  // Clean up NOT-NULL NO-ACTION refs by deleting the audit/announcement rows.
  // admin_audit_log: performed_by is NOT NULL, target_user_id is SET NULL (no manual cleanup needed).
  // sent_announcements: sent_by is NOT NULL.
  await adminSupabase
    .from('admin_audit_log')
    .delete()
    .eq('performed_by', userData.user_id)

  await adminSupabase
    .from('sent_announcements')
    .delete()
    .eq('sent_by', userData.user_id)

  // Delete the users table record
  const { error: e9 } = await adminSupabase
    .from('users')
    .delete()
    .eq('user_id', userData.user_id)
  if (e9) return NextResponse.json({ error: 'Failed to delete user record: ' + e9.message }, { status: 500 })

  // Delete the Supabase Auth user
  const { error: authError } = await adminSupabase.auth.admin.deleteUser(user.id)
  if (authError) return NextResponse.json({ error: 'Failed to delete auth user' }, { status: 500 })

  // Off the email list (second full review, R11-02). Until 2026-12-15 nothing called this, so
  // every deleted account stayed in Resend's General segment and the next Broadcast reached it.
  //
  // ⚠ HERE, AFTER BOTH DELETES, ON PURPOSE. If deletion fails part-way the account still exists,
  // and so should its place on the list. And it never blocks: a Resend outage must not stop
  // someone leaving, so a failure is logged and the deletion still succeeds.
  //
  // Both addresses, when they differ: the contact was made from `users.email`, but a profile
  // email change can leave the sign-in email on an older address that was synced first.
  const addresses = [...new Set(
    [emailRow?.email, user.email].map((e) => e?.trim() ?? '').filter((e) => e.length > 0),
  )]
  for (const address of addresses) {
    const { error: resendErr } = await removeContactFromResend(address)
    if (resendErr) console.error('[account/delete] Resend contact not removed:', resendErr)
  }

  // Sign out to clear cookies
  await supabase.auth.signOut()

  return NextResponse.json({ deleted: true })
}

export const DELETE = withPerfLogging('/api/account/delete', handleDELETE)
