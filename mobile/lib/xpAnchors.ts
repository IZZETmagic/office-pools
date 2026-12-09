// =============================================================
// Which entries the Activity feed asks for XP.
// =============================================================
// The feed builds its "+XP" and badge rows from one `/analytics` call per
// entry (useActivity → appendXPEvents), at app start, on every tab focus after
// 30 seconds, on pull-to-refresh and after every pick save. The splash waits
// for all of them when there is no cached feed.
//
// ⚠ A LEAGUE ENTRY IS NEVER ASKED (2026-12-09). XP exists only for World Cup
// pools: `/api/pools/:id/entries/:id/analytics` has no league branch, reads the
// World Cup tables, and always answers a league entry with zero XP. Measured on
// 9 December, 85 of the 106 entries held by this season's league players were
// league entries — four in five of those calls returned nothing, at 1.2 s each.
// No row in anyone's feed came from them, so skipping them changes no feed.
// Recommendation 5, step 1 (drafts/2026-12-09_activity_without_per_entry_calls_plan.md).
//
// If league XP is ever designed, it does not go back here: step 2 of that plan
// serves XP rows from stored data with the feed, and that is where it belongs.
// =============================================================

/** The slice of a membership row this needs. */
export type XpAnchorMembership = {
  joined_at: string;
  pools: {
    pool_id: string;
    pool_name: string;
    tournament_id: string | null;
    /** Set for a league pool — which has no XP to ask for. */
    league_season_id?: string | null;
  } | null;
  pool_entries: {
    entry_id: string;
    entry_name: string;
    predictions_submitted_at: string | null;
    created_at: string;
  }[];
};

export type XpAnchor = {
  poolId: string;
  entryId: string;
  entryName: string;
  poolName: string;
  tournamentId: string | null;
  // Carried into the badges fallback chain so an earned badge can still be
  // dated when the tournament has no completed matches yet.
  predictionsSubmittedAt: string | null;
  entryCreatedAt: string;
  joinedAt: string;
};

/** One anchor per World Cup entry; none for a league pool's entries. */
export function xpAnchors(memberships: readonly XpAnchorMembership[]): XpAnchor[] {
  const out: XpAnchor[] = [];
  for (const m of memberships) {
    if (!m.pools) continue;
    if (m.pools.league_season_id) continue;
    for (const e of m.pool_entries ?? []) {
      out.push({
        poolId: m.pools.pool_id,
        entryId: e.entry_id,
        entryName: e.entry_name,
        poolName: m.pools.pool_name,
        tournamentId: m.pools.tournament_id,
        predictionsSubmittedAt: e.predictions_submitted_at,
        entryCreatedAt: e.created_at,
        joinedAt: m.joined_at,
      });
    }
  }
  return out;
}
