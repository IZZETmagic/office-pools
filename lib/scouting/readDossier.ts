// =============================================================
// One member's scouting report, read and merged — the server half of Scout
// =============================================================
// Moved here from the dossier route (2026-12-19) so the Showdown walk-out's
// announcer lines read the SAME report the Scout screen shows. Two copies of
// these reads would drift, and then the walk-out could call somebody an
// optimist that the Scout card two taps away does not.
//
// The comments below travelled with the code; the reasons are unchanged.
//
// ⚠⚠ ADMIN CLIENT, SO THE CALLER OWNS THE GUARDS. This reads another member's
// picks. Before calling it, establish that the caller is in the pool and that
// the subject is in the same pool — see the dossier route's header. The third
// guard, only revealed picks, is enforced inside `readOpponentPicks`.
// =============================================================

import 'server-only'

import type { createAdminClient } from '@/lib/supabase/server'
import { buildOpponentDossier, mergeDossierScopes, type OpponentDossier } from './opponent'
import { readCrowdMajority, readLifetimePicks, readOpponentPicks } from './readOpponent'

type Admin = ReturnType<typeof createAdminClient>

export type DossierSubject = {
  entryId: string
  /** Null is normal: an entry can outlive its user row. No user, no lifetime. */
  userId: string | null
  /** `pool_entries.created_at` — when they joined, for the missed-picks window. */
  joinedAt: string
}

/**
 * The merged report: lifetime tendencies, this pool's standing.
 *
 * ⚠ THROWS only when the subject's own picks cannot be read — there is no
 * report without them. Every other read is best-effort and logs instead, so a
 * missing crowd or lifetime degrades the report rather than killing it.
 */
export async function readScoutDossier(
  admin: Admin,
  poolId: string,
  subject: DossierSubject,
): Promise<OpponentDossier> {
  const picks = await readOpponentPicks(admin, subject.entryId)

  // ⚠ THE DENOMINATOR FOR MISSED PICKS, AND IT MUST COVER THE SAME WINDOW THE
  // PICKS DO — fixtures in matchweeks that have LOCKED. Counting every fixture
  // in the season would report a member in matchweek six as having missed three
  // hundred games, and counting only played ones would miss a postponement.
  // Without it `reliability` is null, which reads as "we did not look" rather
  // than as "missed none" — the two must not collapse.
  let available: number | undefined
  try {
    available = await countAvailableFixtures(admin, poolId, subject.joinedAt)
  } catch (e) {
    console.error('[dossier] available count unavailable —', (e as Error).message)
    available = undefined
  }

  // ⚠ THE CROWD IS BEST-EFFORT AND ITS FAILURE IS NOT THE DOSSIER'S. Migration
  // 142 must be applied before this deploys; if it has not been, the contrarian
  // section is absent and every other section still renders. A dossier that
  // 500s because one of its nine cards could not be built is worse than one
  // that arrives with eight.
  let crowdMajority
  try {
    crowdMajority = await readCrowdMajority(admin, picks.map((p) => p.fixtureId))
  } catch (e) {
    console.error('[dossier] crowd unavailable —', (e as Error).message)
    crowdMajority = undefined
  }

  const poolDossier = buildOpponentDossier(picks, { crowdMajority, available })

  /**
   * The same member's picks across every league pool they are in.
   *
   * ## ⚠⚠ ONLY THE TENDENCY CARDS USE IT — see `mergeDossierScopes`
   *
   * "How someone picks is a lifetime trait. How they are doing is a pool fact."
   * Club bias, the fingerprint and the contrarian index widen; the standing,
   * accuracy, the matchweek strip and missed picks stay in this pool.
   *
   * ⚠ BEST-EFFORT, LIKE THE CROWD. A failed lifetime read degrades to the
   * pool-scoped dossier, which is exactly what shipped before it existed — the
   * cards then correctly label themselves "This pool". A dossier that 500s
   * because the wider read failed is worse than one scoped a little narrower
   * than it could have been.
   *
   * ⚠ NO USER, NO LIFETIME. An entry can outlive its user row, and there is
   * nothing to key a history on.
   */
  let lifetimeDossier: OpponentDossier | null = null
  let lifetimeSpan: { pools: number; competitions: number; droppedConflicts: number } | null =
    null

  if (subject.userId) {
    try {
      const span = await readLifetimePicks(admin, subject.userId)

      // ⚠ ONE POOL IS NOT A LIFETIME. A member in a single pool has an identical
      // pick set, and labelling those figures "All time" would be true and
      // useless — it invites the reader to think a wider net was cast than was.
      if (span.pools > 1 && span.picks.length > picks.length) {
        // ⚠ THE CROWD IS RE-READ OVER THE WIDER FIXTURE SET. The contrarian
        // index is a lifetime field, and computing it against only this pool's
        // fixtures would measure a whole history against a slice of football.
        let wideCrowd
        try {
          wideCrowd = await readCrowdMajority(admin, span.picks.map((p) => p.fixtureId))
        } catch (e) {
          console.error('[dossier] lifetime crowd unavailable —', (e as Error).message)
          wideCrowd = undefined
        }

        lifetimeDossier = buildOpponentDossier(span.picks, { crowdMajority: wideCrowd })
        lifetimeSpan = {
          pools: span.pools,
          competitions: span.competitions,
          droppedConflicts: span.droppedConflicts,
        }
      }
    } catch (e) {
      console.error('[dossier] lifetime unavailable —', (e as Error).message)
    }
  }

  return mergeDossierScopes(poolDossier, lifetimeDossier, lifetimeSpan)
}

/**
 * Fixtures in this pool's season whose matchweek has already locked.
 *
 * ⚠ THE POOL'S SEASON, NOT THE ENTRY'S PICKS. Deriving it from the picks would
 * make the denominator move with the numerator — somebody who picked nothing
 * would have missed nothing, which is the one member this number exists to
 * describe.
 */
async function countAvailableFixtures(
  admin: Admin,
  poolId: string,
  /**
   * When this entry joined the pool.
   *
   * ## ⚠⚠ WITHOUT IT A LATE JOINER IS REPORTED FOR WEEKS THEY COULD NOT PICK
   *
   * This counted every locked fixture in the season, so somebody who joined in
   * matchweek six was told they had missed all of one to five. `reliability` is
   * justified in the design note precisely because it is "a competitive fact — a
   * missed pick has already changed results", and for a late joiner it was
   * simply false. It is also the stat an opponent is most likely to repeat out
   * loud, which is the worst place for a number that is wrong.
   *
   * ⚠ THE TEST IS ON `lock_at`, NOT ON KICKOFF. A member who joined while a
   * matchweek was still open could pick it, and one who joined after it locked
   * could not — the lock is the moment the opportunity closed.
   */
  joinedAt: string,
): Promise<number | undefined> {
  const { data: pool, error: poolErr } = await admin
    .from('pools')
    .select('league_season_id')
    .eq('pool_id', poolId)
    .maybeSingle()

  if (poolErr) throw new Error(poolErr.message)
  // A pool with no season is a World Cup pool; it has no league fixtures and
  // `reliability` should stay null rather than read zero.
  if (!pool?.league_season_id) return undefined

  const { count, error } = await admin
    .from('league_fixtures')
    .select('fixture_id, league_matchweeks!inner(lock_at)', { count: 'exact', head: true })
    .eq('season_id', pool.league_season_id)
    .not('league_matchweeks.lock_at', 'is', null)
    .gte('league_matchweeks.lock_at', joinedAt)
    .lte('league_matchweeks.lock_at', new Date().toISOString())

  if (error) throw new Error(error.message)
  return count ?? undefined
}
