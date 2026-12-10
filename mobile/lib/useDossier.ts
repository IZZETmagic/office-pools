import { fetchDossier, type DossierResponse } from './api';
import { useScreenQuery } from './screenQuery';

// =============================================================
// The opponent dossier, fetched
// =============================================================
// ⚠ THE SEAL IS THE SERVER'S AND THIS HOOK ADDS NOTHING TO IT. Only picks whose
// matchweek has locked are ever counted, decided against
// `league_matchweeks.lock_at` inside `readOpponentPicks`. There is deliberately
// no gate here: a second copy of the rule is a second place for it to be wrong,
// and the caller passing an entry id is not the caller being entitled to it —
// the route decides that too.
//
// ⚠ NOT LAZY, UNLIKE the picks reads in `useLeaguePool` (`useMatchweekPicks`,
// `useEntryPicks`), which are gated on there being something revealed to read.
// (Until 2026-12-08 the app pulled every revealed pick in the pool here — thousands
// of rows by May.) This is one entry's finished summary: a few hundred bytes, computed
// in the database, and it is only ever fetched because somebody opened a screen
// that is entirely made of it.
// =============================================================

export function useDossier(poolId: string | undefined, entryId: string | undefined) {
  // Cached per entry (screenQuery.ts): reopening the same scout report is free.
  return useScreenQuery<DossierResponse>({
    queryKey: ['dossier', poolId, entryId],
    enabled: !!poolId && !!entryId,
    refetchOnMount: true,
    label: '[useDossier]',
    errorMessage: 'Failed to load the scout report',
    queryFn: () => fetchDossier(poolId as string, entryId as string),
  });
}
