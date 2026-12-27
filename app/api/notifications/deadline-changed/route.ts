import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/server'
import { sendBatchEmails } from '@/lib/email/send'
import { deadlineChangedTemplate } from '@/lib/email/templates'
import { sendPushToUsers } from '@/lib/push/apns'

// =============================================================
// POST /api/notifications/deadline-changed — "the deadline moved", to every member
// =============================================================
// Called by the admin Settings screen after it saves a new `prediction_deadline` on a World
// Cup–style pool (league pools never: Table mode announces from its own server route).
//
// ⚠ IT ANNOUNCES THE POOL'S STORED DEADLINE, ONCE PER VALUE (second full review, R1-03; fix 4 of
// drafts/2026-12-15_four_orange_fixes_plan.md). Until 2026-12-15 it checked only that the caller
// was the pool's admin, took the date from the request body, and could be repeated — so any admin
// could email and push every member "Deadline Changed" again and again, with any date. Now:
//   * the date announced is `pools.prediction_deadline`, read here; the body's date must agree
//     with it (within a minute) or nothing is sent;
//   * only a non-league, non-archived pool whose deadline is still ahead;
//   * once per deadline: `pools.prediction_deadline_announced` (migration 215) records what
//     members were last told, and the announcement is CLAIMED by a compare-and-set on it before
//     anything is sent, so a repeat — or two calls at once — sends nothing.
// A button press, sent in the same request, not through the outbox — the precedent
// `notifyTableDeadlineMoved` sets.
// =============================================================

const AGREE_WITHIN_MS = 60_000

type PoolRow = {
  pool_name: string
  league_season_id: string | null
  archived_at: string | null
  prediction_deadline: string | null
  prediction_deadline_announced: string | null
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth()
  if (auth.error) return auth.error
  const { supabase, userData } = auth.data

  const { pool_id, new_deadline } = await request.json()
  if (!pool_id || !new_deadline) {
    return NextResponse.json({ error: 'pool_id and new_deadline are required' }, { status: 400 })
  }

  const { data: adminMembership } = await supabase
    .from('pool_members')
    .select('role')
    .eq('pool_id', pool_id)
    .eq('user_id', userData.user_id)
    .single()

  if (!adminMembership || adminMembership.role !== 'admin') {
    return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
  }

  const admin = createAdminClient()
  const { data: poolData, error: poolErr } = await admin
    .from('pools')
    .select('pool_name, league_season_id, archived_at, prediction_deadline, prediction_deadline_announced')
    .eq('pool_id', pool_id)
    .maybeSingle()
  if (poolErr) return NextResponse.json({ error: 'Could not read the pool' }, { status: 500 })
  const pool = poolData as PoolRow | null
  if (!pool) return NextResponse.json({ error: 'Pool not found' }, { status: 404 })

  // ── Nothing is sent unless every one of these holds ──────────────────────────────────────
  const refuse = (reason: string) => NextResponse.json({ sent: false, count: 0, reason }, { status: 409 })
  if (pool.league_season_id) return refuse('league pools announce their own deadlines')
  if (pool.archived_at) return refuse('the pool is archived')
  const stored = pool.prediction_deadline
  const storedMs = stored ? Date.parse(stored) : NaN
  if (!stored || Number.isNaN(storedMs)) return refuse('the pool has no deadline')
  if (storedMs <= Date.now()) return refuse('the deadline has passed')
  const askedMs = Date.parse(String(new_deadline))
  if (Number.isNaN(askedMs) || Math.abs(askedMs - storedMs) > AGREE_WITHIN_MS) {
    return refuse('the date sent is not the pool’s deadline')
  }
  const announced = pool.prediction_deadline_announced
  if (announced && Date.parse(announced) === storedMs) return refuse('members were already told about this deadline')

  // ── Claim it: compare-and-set, so a repeat or a race sends nothing ───────────────────────
  let claim = admin
    .from('pools')
    .update({ prediction_deadline_announced: stored })
    .eq('pool_id', pool_id)
    .eq('prediction_deadline', stored)
  claim = announced === null ? claim.is('prediction_deadline_announced', null) : claim.eq('prediction_deadline_announced', announced)
  const { data: claimed, error: claimErr } = await claim.select('pool_id')
  if (claimErr) return NextResponse.json({ error: 'Could not record the announcement' }, { status: 500 })
  if (!claimed || (claimed as unknown[]).length === 0) return refuse('members were already told about this deadline')

  // Get all pool members (excluding the admin who made the change)
  const { data: members } = await supabase
    .from('pool_members')
    .select('user_id, users!inner(email, username, full_name)')
    .eq('pool_id', pool_id)
    .neq('user_id', userData.user_id)

  if (!members || members.length === 0) {
    return NextResponse.json({ sent: true, count: 0 })
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://sportpool.io'
  // ⚠ `timeZoneName` is not decoration. This renders on a Vercel runtime whose
  // clock is UTC, so without it every member was emailed a UTC time formatted
  // as though it were their own — the exact defect `components/LocalTime` was
  // written for on the web side, and which the pool screen already avoids. An
  // email cannot run that, so naming the zone is the only honest option: the
  // screen said 16:00, this said 19:00, and neither admitted which was which.
  const formattedDeadline = new Date(storedMs).toLocaleString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  })

  const emails = members.map((member) => {
    const u = member.users as unknown as { email: string; username: string | null; full_name: string | null }
    const { subject, html } = deadlineChangedTemplate({
      userName: u.full_name || u.username || 'there',
      poolName: pool.pool_name,
      newDeadline: formattedDeadline,
      poolUrl: `${appUrl}/pools/${pool_id}`,
    })
    return {
      to: u.email,
      subject,
      html,
      kind: 'deadline_changed' as const,
      userId: member.user_id,
      poolId: pool_id,
      tags: [{ name: 'category', value: 'admin' }],
    }
  })

  // Send email + push in parallel
  const memberUserIds = members.map((m) => m.user_id)

  const [emailResult] = await Promise.allSettled([
    sendBatchEmails(emails),
    sendPushToUsers(
      memberUserIds,
      {
        title: 'Deadline Changed',
        body: `${pool.pool_name}: new deadline is ${formattedDeadline}`,
        // Not 'admin': the app reads an 'admin' push as "you were removed from this pool".
        data: { type: 'deadline_changed', pool_id },
      },
      // The registry kind — the transport takes its switch from there, so push
      // and email can't disagree again: until 2026-10-05 this push followed
      // Predictions while the email followed Admin.
      'deadline_changed',
    ),
  ])

  const result = emailResult.status === 'fulfilled' ? emailResult.value : { success: false }
  return NextResponse.json({ sent: result.success, count: emails.length })
}
