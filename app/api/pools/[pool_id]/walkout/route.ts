import { NextRequest, NextResponse } from 'next/server'

import { requireAuth } from '@/lib/auth'
import { withPerfLogging } from '@/lib/api-perf'
import { readPoolDuels } from '@/lib/league/duels'
import { readWalkoutLines } from '@/lib/league/readWalkoutLines'
import { createAdminClient } from '@/lib/supabase/server'

// =============================================================
// /api/pools/:pool_id/walkout?duel=<duel_id> — the announcer's three lines
// =============================================================
// The Showdown walk-out introduces your opponent in three lines before the
// hit names them (`lib/league/walkoutLines.ts`, the approved line bank). The
// website and the app both call this, so the two can never announce the same
// opponent differently.
//
// Everything else the walk-out shows — names, faces, records, points,
// standings — is already on both clients. Only the lines need the server: they
// read the opponent's scouting report.
//
// ## ⚠⚠ THREE GUARDS, AND THE ADMIN READS COME AFTER ALL OF THEM
//
//   1. THE DUEL IS READ WITH THE CALLER'S OWN CLIENT. Migration 116 withholds a
//      sealed matchweek's duels, so a duel the caller cannot see yet is a 404
//      here too — this route never opens the draw early.
//   2. THE CALLER IS ONE SIDE OF IT. A duel id from somebody else's bout
//      would otherwise return a report on a stranger's opponent.
//   3. ONLY REVEALED PICKS ARE COUNTED — inside `readOpponentPicks`, the one
//      owner of that seal.
//
// ⚠ A BYE HAS NO LINES. There is nobody to announce; the walk-out plays its
// bye version, whose words are fixed. `lines: null`, not an error.
//
// ## Cost
//
// One Scout report (picks, crowd, lifetime), the pool's totals, one matchweek's
// points and three small career counts — fetched once, when the walk-out is
// about to play, never on page load.
// =============================================================

export const dynamic = 'force-dynamic'

async function handler(
  req: NextRequest,
  { params }: { params: Promise<{ pool_id: string }> },
) {
  const { pool_id } = await params
  const duelId = req.nextUrl.searchParams.get('duel')
  if (!duelId) return NextResponse.json({ error: 'duel required' }, { status: 400 })

  const auth = await requireAuth()
  if (auth.error) return auth.error
  const { supabase, userData } = auth.data

  // ---- guard 1: the caller may see this duel -------------------------------
  // ⚠ The USER client, on purpose — the seal is RLS, and RLS only applies here.
  const { duels, error: duelErr } = await readPoolDuels(supabase, pool_id)
  if (duelErr) {
    console.error('[walkout] duels failed:', duelErr)
    return NextResponse.json({ error: 'Could not read duels' }, { status: 500 })
  }
  const duel = duels.find((d) => d.duel_id === duelId)
  // ⚠ 404, NOT 403: a 403 would confirm a sealed duel exists.
  if (!duel) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const admin = createAdminClient()

  // ---- guard 2: the caller is one side of it -------------------------------
  const sides = [duel.entry_a, duel.entry_b].filter((e): e is string => !!e)
  const { data: entries, error: entryErr } = await admin
    .from('pool_entries')
    .select('entry_id, user_id, created_at')
    .eq('pool_id', pool_id)
    .in('entry_id', sides)
  // ⚠ THE ERROR IS READ. `const { data } =` on a 400 would land in the "not
  // yours" branch and hide a schema change behind a 404.
  if (entryErr) {
    console.error('[walkout] entries failed:', entryErr.message)
    return NextResponse.json({ error: 'Could not read entries' }, { status: 500 })
  }
  const mine = (entries ?? []).find((e) => e.user_id === userData.user_id)
  if (!mine) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  if (!duel.entry_b) {
    return NextResponse.json({ duel_id: duel.duel_id, matchweek: duel.matchweek_number, lines: null })
  }

  const opponentEntry = mine.entry_id === duel.entry_a ? duel.entry_b : duel.entry_a
  const opponent = (entries ?? []).find((e) => e.entry_id === opponentEntry)
  if (!opponent) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  try {
    const { lines, kinds } = await readWalkoutLines(admin, {
      poolId: pool_id,
      matchweek: duel.matchweek_number,
      viewerEntry: mine.entry_id,
      opponent: {
        entryId: opponent.entry_id,
        userId: opponent.user_id,
        joinedAt: opponent.created_at,
      },
      duels,
    })
    return NextResponse.json(
      { duel_id: duel.duel_id, matchweek: duel.matchweek_number, lines, kinds },
      // Private: it is about one member's duel, read on one member's session.
      { headers: { 'Cache-Control': 'private, no-store' } },
    )
  } catch (e) {
    console.error('[walkout] lines failed for', duel.duel_id, '—', (e as Error).message)
    return NextResponse.json({ error: 'Could not build the lines' }, { status: 500 })
  }
}

export const GET = withPerfLogging('/api/pools/[pool_id]/walkout', handler)
