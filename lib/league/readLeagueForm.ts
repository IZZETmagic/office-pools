import type { SupabaseClient } from '@supabase/supabase-js'

import { shortClubName } from '@/lib/league/clubName'
import type { FormFixture, LeagueForm } from '@/lib/league/formTab'

// =============================================================
// The league Form tab's numbers, worked out in the database (migration 224)
// =============================================================
// ⚠⚠ NEITHER FUNCTION ASKS WHO IS CALLING. Pass only an entry already checked to belong to the person
// signed in: /api/pools/[pool_id]/entries/[entry_id]/form is that check, and the only caller.
//
// ⚠ BOTH THROW on a database error, so a fault is never drawn as an empty season.
// =============================================================

/** The whole tab. Null when the entry is not in this pool, or its game has no Form tab. */
export async function readLeagueForm(admin: SupabaseClient, poolId: string, entryId: string): Promise<LeagueForm | null> {
  const { data, error } = await admin.rpc('league_entry_form', { p_pool_id: poolId, p_entry_id: entryId })
  if (error) throw new Error(`league_entry_form: ${error.message}`)
  return (data as LeagueForm | null) ?? null
}

/**
 * One opened week's matches. Null until that week has locked.
 *
 * Club names are shortened HERE, once, like every other club label we send: the app has no copy of
 * `shortClubName`, so doing it on the website's screen alone would leave the phone with full names.
 */
export async function readLeagueFormWeek(
  admin: SupabaseClient,
  poolId: string,
  entryId: string,
  matchweek: number,
): Promise<FormFixture[] | null> {
  const { data, error } = await admin.rpc('league_entry_form_week', {
    p_pool_id: poolId,
    p_entry_id: entryId,
    p_matchweek: matchweek,
  })
  if (error) throw new Error(`league_entry_form_week: ${error.message}`)
  const fixtures = (data as FormFixture[] | null) ?? null
  return (
    fixtures?.map((f) => ({
      ...f,
      home: { ...f.home, name: shortClubName(f.home.name) },
      away: { ...f.away, name: shortClubName(f.away.name) },
    })) ?? null
  )
}
