// =============================================================
// Where one entry stands in a progressive World Cup pool's rounds.
// =============================================================
// The owning module for `pool_round_states` reads (see the confinement rule in
// eslint.config.mjs). Used by the pool cards (lib/pools/cardRead.ts).
//
// A progressive pool opens its rounds one at a time, and the round flow never
// sets `pool_entries.has_submitted_predictions` — so "has this member done
// what is asked" is answered from the rounds instead.
//
// World Cup only: league pools have no `pool_round_states` rows; their weekly
// rhythm is the matchweek (lib/league/poolCards.ts).
// =============================================================

import type { SupabaseClient } from '@supabase/supabase-js'

export type RoundProgress = {
  /** Open rounds this entry has not submitted, in the order the table returns them. */
  openUnsubmitted: string[]
  /** How many rounds this entry has submitted, open or not. */
  submittedCount: number
}

export async function readRoundProgress(
  client: SupabaseClient,
  poolId: string,
  entryId: string,
): Promise<RoundProgress> {
  const [{ data: roundStates }, { data: roundSubs }] = await Promise.all([
    client.from('pool_round_states').select('round_key, state').eq('pool_id', poolId),
    client.from('entry_round_submissions').select('round_key, has_submitted').eq('entry_id', entryId),
  ])
  const submitted = new Set(
    ((roundSubs ?? []) as Array<{ round_key: string; has_submitted: boolean }>)
      .filter((s) => s.has_submitted)
      .map((s) => s.round_key),
  )
  const openUnsubmitted = ((roundStates ?? []) as Array<{ round_key: string; state: string }>)
    .filter((r) => r.state === 'open')
    .map((r) => r.round_key)
    .filter((rk) => !submitted.has(rk))
  return { openUnsubmitted, submittedCount: submitted.size }
}
