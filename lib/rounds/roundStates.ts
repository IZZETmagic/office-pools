// A World Cup pool's rounds: each one's state and deadline, for the reveal gate
// (`computeReveal`). The owning module for `pool_round_states` reads (see the
// confinement rule in eslint.config.mjs). Only progressive pools have any.
import type { SupabaseClient } from '@supabase/supabase-js'
import type { RevealRoundState } from '@/lib/predictions/revealGate'

export async function readRoundStates(client: SupabaseClient, poolId: string): Promise<RevealRoundState[]> {
  const { data, error } = await client
    .from('pool_round_states')
    .select('round_key, state, deadline')
    .eq('pool_id', poolId)
  if (error) throw new Error(`round states: ${error.message}`)
  return data as RevealRoundState[]
}
