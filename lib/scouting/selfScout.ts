// =============================================================
// YOUR OWN SCOUTING REPORT — one read, for the app and the website
// =============================================================
// How YOU pick, across every league pool you have played in: the lifetime half of the pool
// dossier (`buildOpponentDossier` over `readLifetimePicks`) pointed inward. It was the body of
// GET /api/me/scouting (the app's Scouting Report); since the website got its own Scouting Report
// page (Profile hub step 3, 2026-12-19) both call this, so the two can never compute it twice.
//
// ## ⚠⚠ ONLY THE LIFETIME FIELDS LEAVE HERE
//
// "How someone picks is a lifetime trait. How they are doing is a pool fact." Hit rate, points per
// fixture, the form strip and missed picks are POOL facts — pool depth changes what a point is
// worth, and interleaving two pools' matchweeks makes a timeline that never happened — so they are
// not in a `SelfScoutDossier` at all.
//
// ## ⚠ THE SUBJECT IS ALWAYS THE CALLER
//
// Callers pass the signed-in member's own id, resolved from the session. The reveal seal still
// applies inside `readLifetimePicks` (`lock_at <= now()`), so your open-week picks are not counted
// either — the same numbers an opponent's dossier shows about you.
//
// ## ⚠ LEAGUE PICKS ONLY — World Cup pools have no `league_season_id` and are not counted.
// =============================================================

import 'server-only'

import { buildOpponentDossier, THIN_LIFETIME, type OpponentDossier } from '@/lib/scouting/opponent'
import { readCrowdMajority, readLifetimePicks } from '@/lib/scouting/readOpponent'
import type { createAdminClient } from '@/lib/supabase/server'

type Admin = ReturnType<typeof createAdminClient>

/** The fields of a dossier that describe HOW someone picks. See the header. */
export type SelfScoutDossier = Pick<
  OpponentDossier,
  'mostBacked' | 'mostOpposed' | 'blindSpot' | 'baseline' | 'fingerprint' | 'contrarian' | 'read'
> & {
  lifetime: NonNullable<OpponentDossier['lifetime']>
}

/**
 * Throws when the picks cannot be read — there is no report without them. The crowd is
 * best-effort, as it is on the pool dossier: without it the contrarian card is absent and every
 * other card still renders.
 */
export async function readSelfScoutDossier(admin: Admin, userId: string): Promise<SelfScoutDossier> {
  const span = await readLifetimePicks(admin, userId)

  let crowdMajority
  try {
    crowdMajority = await readCrowdMajority(
      admin,
      span.picks.map((p) => p.fixtureId),
    )
  } catch (e) {
    console.error('[scouting] crowd unavailable —', (e as Error).message)
    crowdMajority = undefined
  }

  const full = buildOpponentDossier(span.picks, { crowdMajority })

  return {
    mostBacked: full.mostBacked,
    mostOpposed: full.mostOpposed,
    blindSpot: full.blindSpot,
    baseline: full.baseline,
    fingerprint: full.fingerprint,
    contrarian: full.contrarian,
    read: full.read,
    lifetime: {
      picks: full.picks,
      pools: span.pools,
      competitions: span.competitions,
      droppedConflicts: span.droppedConflicts,
      thin: full.picks < THIN_LIFETIME,
    },
  }
}
