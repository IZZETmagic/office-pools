import { createAdminClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { roundLabel } from '@/lib/competitionRounds'
import { fetchRoundMatches } from '@/lib/roundMatches'
import { sendEmail } from '@/lib/email/send'
import { roundSubmittedTemplate } from '@/lib/email/templates'
import { withPerfLogging } from '@/lib/api-perf'

// =============================================================
// PUT /api/pools/:poolId/predictions/round - Submit round predictions
// =============================================================
// ⚠ DEPRECATED 2026-08-29. The web flow no longer calls it; mobile stops once
// the OTA lands. Submitting is not an act any more — picks save as they are
// made, POST /predictions sets the flag on the first save, and the round's
// deadline is the only thing that closes it.
//
// It stays reachable so that app builds older than the OTA keep working. Its
// writes are now redundant rather than wrong.
//
// ⚠ IT NEVER WORKED FOR A LEAGUE POOL, and that is not fixed here because
// nothing should reach it. The mode guard below admits only `progressive`,
// while every league pool is `league_pickem` (app/api/pools/create:123) — and
// even past that, the count below reads `predictions`, where a league pool has
// no rows because its picks live in `league_predictions`. The web league flow
// rendered a Submit button that could only ever return 400; removing that
// button is what actually closed this.
async function handlePUT(
  request: NextRequest,
  { params }: { params: Promise<{ pool_id: string }> }
) {
  const { pool_id } = await params

  const auth = await requireAuth()
  if (auth.error) return auth.error
  const { supabase, userData } = auth.data

  // Fetch additional user fields needed for confirmation email
  // Emails are read with the server's client, their own included
  const { data: userProfile } = await createAdminClient()
    .from('users')
    .select('email, username, full_name')
    .eq('user_id', userData.user_id)
    .single()

  const { data: membership } = await supabase
    .from('pool_members')
    .select('member_id')
    .eq('pool_id', pool_id)
    .eq('user_id', userData.user_id)
    .single()

  if (!membership) return NextResponse.json({ error: 'Not a member' }, { status: 403 })

  const body = await request.json()
  const { entryId, roundKey } = body as { entryId: string; roundKey: string }

  if (!entryId || !roundKey) {
    return NextResponse.json({ error: 'entryId and roundKey are required' }, { status: 400 })
  }

  // Verify pool is progressive
  const { data: pool } = await supabase
    .from('pools')
    .select('prediction_mode, tournament_id, pool_name')
    .eq('pool_id', pool_id)
    .single()

  if (!pool || pool.prediction_mode !== 'progressive') {
    return NextResponse.json({ error: 'Pool is not in progressive mode' }, { status: 400 })
  }

  // Verify entry belongs to this user
  const { data: entry } = await supabase
    .from('pool_entries')
    .select('entry_id, entry_name')
    .eq('entry_id', entryId)
    .eq('member_id', membership.member_id)
    .single()

  if (!entry) return NextResponse.json({ error: 'Entry not found' }, { status: 404 })

  // Verify round is open and deadline hasn't passed
  const { data: roundState } = await supabase
    .from('pool_round_states')
    .select('*')
    .eq('pool_id', pool_id)
    .eq('round_key', roundKey)
    .single()

  if (!roundState) {
    return NextResponse.json({ error: 'Round not found' }, { status: 404 })
  }

  if (roundState.state !== 'open') {
    return NextResponse.json({ error: `Round is not open for predictions (current state: ${roundState.state})` }, { status: 403 })
  }

  if (roundState.deadline && new Date(roundState.deadline) < new Date()) {
    return NextResponse.json({ error: 'Round deadline has passed' }, { status: 403 })
  }

  // Check if already submitted for this round
  const { data: existingSubmission } = await supabase
    .from('entry_round_submissions')
    .select('id, has_submitted, submitted_at, prediction_count')
    .eq('entry_id', entryId)
    .eq('round_key', roundKey)
    .single()

  // 200 rather than the old 403 — same reasoning as the sibling route: an old
  // client that saved and then submitted has its picks stored either way, and
  // an error on that screen would describe a failure that did not happen. The
  // stored values are echoed back rather than zeroes, so the caller shows what
  // the row actually holds.
  if (existingSubmission?.has_submitted) {
    return NextResponse.json({
      submitted: true,
      roundKey,
      submittedAt: existingSubmission.submitted_at,
      predictedCount: existingSubmission.prediction_count ?? 0,
    })
  }

  // Get matches for this round, via the round selector. A matchweek's fixtures
  // all share stage 'regular_season' and are told apart by round_number, so the
  // old `.in('stage', ROUND_MATCH_STAGES[key] ?? [])` selected NOTHING for a
  // league round — submitting a matchweek would have saved zero predictions and
  // reported success.
  const { data: roundMatches, error: roundMatchesError } = await fetchRoundMatches<{ match_id: string }>(
    supabase,
    { tournamentId: pool.tournament_id, roundKey, columns: 'match_id' }
  )
  if (roundMatchesError) {
    return NextResponse.json({ error: roundMatchesError }, { status: 400 })
  }

  const roundMatchIds = (roundMatches ?? []).map(m => m.match_id)
  const totalRoundMatches = roundMatchIds.length

  // Count predictions for this round's matches
  const { count: predictedCount } = await supabase
    .from('predictions')
    .select('*', { count: 'exact', head: true })
    .eq('entry_id', entryId)
    .in('match_id', roundMatchIds)

  if ((predictedCount ?? 0) < totalRoundMatches) {
    return NextResponse.json({
      error: `Not all matches predicted for this round. ${predictedCount}/${totalRoundMatches} completed.`,
      predicted: predictedCount,
      total: totalRoundMatches,
    }, { status: 400 })
  }

  // Create or update submission record
  const now = new Date().toISOString()
  if (existingSubmission) {
    await supabase
      .from('entry_round_submissions')
      .update({
        has_submitted: true,
        submitted_at: now,
        prediction_count: predictedCount ?? 0,
        updated_at: now,
      })
      .eq('id', existingSubmission.id)
  } else {
    await supabase
      .from('entry_round_submissions')
      .insert({
        entry_id: entryId,
        round_key: roundKey,
        has_submitted: true,
        submitted_at: now,
        prediction_count: predictedCount ?? 0,
      })
  }

  // Update the entry: last-saved timestamp + the legacy submitted flag.
  // Half the app (Results tab, Form tab, prediction modals, mobile)
  // decides "submitted or not" from has_submitted_predictions, and
  // historically only the deadline auto-submit sweep set it for
  // progressive entries — manual round submitters showed "not
  // submitted" everywhere despite scoring correctly (June 12 incident).
  // Setting it here restores the flag's invariant: true once the entry
  // has submitted anything.
  await supabase
    .from('pool_entries')
    .update({
      predictions_last_saved_at: now,
      has_submitted_predictions: true,
    })
    .eq('entry_id', entryId)

  // predictions_submitted_at is a rank tiebreaker — set it only on the
  // entry's first-ever submission; later rounds keep the original time.
  await supabase
    .from('pool_entries')
    .update({ predictions_submitted_at: now })
    .eq('entry_id', entryId)
    .is('predictions_submitted_at', null)

  // Send confirmation email (fire-and-forget)
  const roundName = roundLabel(roundKey)
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://sportpool.io'
  const { subject, html } = roundSubmittedTemplate({
    userName: userProfile?.full_name || userProfile?.username,
    poolName: pool.pool_name,
    roundName,
    entryName: entry.entry_name || 'Entry',
    matchCount: predictedCount ?? 0,
    poolUrl: `${appUrl}/pools/${pool_id}?tab=predictions`,
  })
  sendEmail({
    to: userProfile?.email,
    subject,
    html,
    kind: 'round_submitted',
    userId: userData.user_id,
    poolId: pool_id,
    tags: [{ name: 'category', value: 'round_submitted' }],
  }).catch(console.error)

  return NextResponse.json({
    submitted: true,
    roundKey,
    submittedAt: now,
    predictedCount: predictedCount ?? 0,
  })
}

export const PUT = withPerfLogging('/api/pools/[id]/predictions/round', handlePUT)
