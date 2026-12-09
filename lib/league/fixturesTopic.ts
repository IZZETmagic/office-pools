// =============================================================
// WHERE A SEASON'S LIVE FIXTURES ARE SENT
// =============================================================
// Migration 203: `broadcast_league_fixtures()` sends each fixture update once
// to this topic, and a read rule on `realtime.messages` lets any signed-in user
// join it. Until 203 the same message went to every pool's
// `pool:{id}:leaderboard` topic, once per pool.
//
// ⚠ MIRRORED in `mobile/lib/fixturesBroadcast.ts` (the app can't import from
// here). `lib/__tests__/seasonFixturesTopic.guard.test.ts` holds both copies
// and the migration's topic to the same string.
// =============================================================

/** The realtime topic a season's live fixture state is sent on. */
export function seasonFixturesTopic(seasonId: string): string {
  return `season:${seasonId}:fixtures`
}
