// =============================================================
// SEASONS — every competition you've played, grouped (the website's copy)
// =============================================================
// Profile hub step 2 (drafts/2026-12-19_profile_web_hub_plan.md). The app's Seasons page is
// mobile/app/profile/seasons.tsx over `groupSeasons`, `groupByMode`, `seasonRowCells` and
// `seasonsTeaser` in mobile/lib/profileHub.ts. The app cannot import lib/, so — as with the pool
// card's rules (lib/pools/appCardBlocks.ts) — the website keeps its own copy, and
// lib/profile/__tests__/seasons.parity.test.ts runs BOTH over the same pools and fails if they ever
// give different answers. The reasoning below is the app's, carried over.
//
// PURE — no React, no Supabase.
// =============================================================

import { ordinal } from '@/lib/crews/words'
import { poolCardBlocks, type BlockInput } from '@/lib/pools/appCardBlocks'

export type SeasonTournament = {
  tournamentId: string
  name: string
  startDate: string | null
  endDate: string | null
}

/** What grouping needs of a pool. The page passes whole cards; the hub's count passes just these. */
export type SeasonGroupInput = {
  poolId: string
  poolName: string
  status: string
  tournamentId: string
}

export type SeasonPoolInput = BlockInput & SeasonGroupInput & { memberCount: number }

export type SeasonSection<P extends SeasonGroupInput = SeasonPoolInput> = {
  tournamentId: string
  name: string
  /**
   * ⚠ DERIVED FROM YOUR POOLS, NOT `tournaments.status`. That column is not maintained — the World
   * Cup still reads "upcoming" after its final. A competition is live for you while any of your
   * pools in it is still open.
   */
  live: boolean
  pools: P[]
}

/**
 * Pools grouped by competition. Live competitions first, then finished ones, each newest first by
 * end date; pools inside a section open first, then by name.
 *
 * ⚠ ARCHIVED POOLS ARE LEFT OUT. They have their own place (Profile → Archived Pools), and Seasons,
 * like the Trophy Room, is the record of what you are still showing (Ryan, 2026-09-28).
 */
export function groupSeasons<P extends SeasonGroupInput>(
  pools: P[],
  tournaments: SeasonTournament[],
  archivedIds: ReadonlySet<string>,
): SeasonSection<P>[] {
  const byId = new Map(tournaments.map((t) => [t.tournamentId, t]))
  const sections = new Map<string, SeasonSection<P>>()

  for (const p of pools) {
    if (archivedIds.has(p.poolId)) continue
    let section = sections.get(p.tournamentId)
    if (!section) {
      section = {
        tournamentId: p.tournamentId,
        name: byId.get(p.tournamentId)?.name ?? 'Competition',
        live: false,
        pools: [],
      }
      sections.set(p.tournamentId, section)
    }
    section.pools.push(p)
    if (p.status !== 'completed') section.live = true
  }

  const endOf = (id: string) => byId.get(id)?.endDate ?? byId.get(id)?.startDate ?? ''
  const out = [...sections.values()]
  for (const s of out) {
    s.pools.sort(
      (a, b) =>
        Number(a.status === 'completed') - Number(b.status === 'completed') ||
        a.poolName.localeCompare(b.poolName),
    )
  }
  out.sort(
    (a, b) =>
      Number(b.live) - Number(a.live) ||
      endOf(b.tournamentId).localeCompare(endOf(a.tournamentId)) ||
      a.name.localeCompare(b.name),
  )
  return out
}

/** One cell of a Seasons row: a bold figure with an optional small line under it. */
export type SeasonCell = { value: string; sub?: string; muted?: boolean }

/**
 * A Seasons row's two cells, plus the column headers they sit under.
 *
 * Built from `poolCardBlocks`, the same per-mode blocks the pool card uses, so the two surfaces
 * cannot disagree about a figure.
 *
 * ⚠ THE LABELS MOVE TO THE HEADER: rows in one mode group share headers, so each cell is just the
 * figure and the bold numbers line up (Ryan, 2026-09-28).
 * ⚠ THE RANK COLUMN IS ALWAYS THE RANK. Before scoring starts it reads "—" rather than letting
 * Points slide into the rank column.
 * ⚠ LAST MAN STANDING HAS NO RANK BLOCK — `poolCardBlocks` decides that, and it is inherited here:
 * its columns are Rounds and Clubs.
 */
export function seasonRowCells(p: BlockInput): {
  headers: [string, string]
  cells: [SeasonCell, SeasonCell]
} {
  const blocks = poolCardBlocks(p)
  const stats = blocks.filter((b): b is Extract<(typeof blocks)[number], { kind: 'stat' }> => b.kind === 'stat')
  const statCell = (i: number): SeasonCell =>
    stats[i] ? { value: stats[i].value, sub: stats[i].sub, muted: stats[i].muted } : { value: '—', muted: true }
  const header = (i: number) => stats[i]?.label ?? ''

  const rank = blocks.find((b): b is Extract<(typeof blocks)[number], { kind: 'rank' }> => b.kind === 'rank')
  if (rank) {
    const rankCell: SeasonCell =
      rank.show && rank.rank !== null
        ? { value: ordinal(rank.rank), sub: `of ${rank.totalEntries}` }
        : { value: '—', muted: true }
    return { headers: ['Rank', header(0)], cells: [rankCell, statCell(0)] }
  }
  // The season score leads where a game has one (Last Man Standing's rounds won), so a Seasons row
  // shows what the season is played for before this week's state.
  const lead = stats.findIndex((b) => b.icon === 'trophy')
  if (lead > 0) return { headers: [header(lead), header(0)], cells: [statCell(lead), statCell(0)] }
  return { headers: [header(0), header(1)], cells: [statCell(0), statCell(1)] }
}

export type SeasonModeGroup<P extends SeasonPoolInput = SeasonPoolInput> = {
  /** Mode + headers — two pools only share a group when their columns match. */
  key: string
  predictionMode: string | null
  leagueMode: string | null
  headers: [string, string]
  pools: P[]
}

/** Order a competition's modes read in: the weekly games first, the season-long ones after. */
const MODE_ORDER = ['pickem', 'showdown', 'table', 'last_man_standing']

/**
 * A competition's pools split by mode, so each group can carry its column headers once. Pool order
 * inside a group is kept (open first, then name).
 *
 * ⚠ KEYED ON MODE *AND* HEADERS. A Showdown pool whose duel facts have not arrived falls back to
 * Pick'em blocks; grouping on mode alone would put one figure under another's header.
 */
export function groupByMode<P extends SeasonPoolInput>(pools: P[]): SeasonModeGroup<P>[] {
  const groups = new Map<string, SeasonModeGroup<P>>()
  for (const p of pools) {
    const { headers } = seasonRowCells(p)
    const mode = p.league?.leagueMode ?? p.leagueMode ?? p.predictionMode ?? ''
    const key = `${mode}|${headers.join('|')}`
    let g = groups.get(key)
    if (!g) {
      g = { key, predictionMode: p.predictionMode, leagueMode: p.leagueMode, headers, pools: [] }
      groups.set(key, g)
    }
    g.pools.push(p)
  }
  const rankOf = (g: SeasonModeGroup<P>) => {
    const i = MODE_ORDER.indexOf(g.key.split('|')[0])
    return i === -1 ? MODE_ORDER.length : i
  }
  return [...groups.values()].sort((a, b) => rankOf(a) - rankOf(b) || a.key.localeCompare(b.key))
}

/** The Seasons tile's teaser — "2 live · 1 finished". Null while loading. */
export function seasonsTeaser(sections: { live: boolean }[] | null): string | null {
  if (sections === null) return null
  if (sections.length === 0) return 'Your competitions will collect here'
  const live = sections.filter((s) => s.live).length
  const done = sections.length - live
  const parts: string[] = []
  if (live > 0) parts.push(`${live} live`)
  if (done > 0) parts.push(`${done} finished`)
  return parts.join(' · ')
}
