/**
 * Does this game have STANDINGS — an order of players that means something?
 *
 * Every game but Last Man Standing. Survival there is binary: three survivors
 * are equally alive, and numbering them would invent a hierarchy the football
 * hasn't produced. So "Share standings", which posts a ranked top 5, is not
 * offered in it.
 *
 * Takes the raw column: `null` is a World Cup pool, which has standings.
 * Item 9, step 3. The website keeps the same rule in `lib/leagueModeInfo.ts`
 * (`hasStandings`); `lib/__tests__/lmsHasNoStandings.guard.test.ts` keeps the two alike.
 */
export function hasStandings(leagueMode: string | null | undefined): boolean {
  return leagueMode !== 'last_man_standing';
}
