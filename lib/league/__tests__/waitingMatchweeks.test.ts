// Which matchweeks has a Showdown pool played but not settled? For the one in play the rule is the database's
// (league_in_play_is_over, 185), and what is ours is when to ask and what a failed answer means. Every older one is
// waiting by definition: the season has moved past it.

import { afterEach, describe, expect, it, vi } from 'vitest'

import { readWaitingMatchweeks, type DuelRow } from '../duels'

const admin = (answer: { data?: unknown; error?: { message: string } }) => {
  const rpc = vi.fn(async () => ({ data: null, error: null, ...answer }))
  return { client: { rpc } as never, rpc }
}
const NOW = Date.parse('2026-12-30T12:00:00Z')
/** Matchweeks 16, 17 and 18 have locked, in that order; 19 has not. */
const LOCKS: Array<[number, string | null]> = [
  [16, '2026-12-12T11:00:00Z'], [17, '2026-12-19T11:00:00Z'], [18, '2026-12-26T11:00:00Z'], [19, '2027-01-02T11:00:00Z'], [20, null],
]
const states = (locks = LOCKS) => locks.map(([n, deadline]) => ({ round_key: `mw_${n}`, deadline }))
const duels = (...unsettled: number[]) => [16, 17, 18, 19].map((n) => ({
  matchweek_number: n, settled_at: unsettled.includes(n) ? null : '2026-12-20T00:00:00Z',
} as DuelRow))
const pool = {
  seasonId: 's1',
  duels: duels(18, 19),
  view: {
    inPlayMatchweekNumber: 18 as number | null, openMatchweekNumber: 19 as number | null,
    roundStates: states(), matches: [] as Array<{ round_number: number | null; status: string }>,
  },
}
const over = () => admin({ data: true })

afterEach(() => vi.restoreAllMocks())

describe('readWaitingMatchweeks: the matchweek in play', () => {
  it('waits once no game is still to come', async () => {
    const { client, rpc } = over()
    expect(await readWaitingMatchweeks(client, pool, NOW)).toEqual([18])
    expect(rpc).toHaveBeenCalledWith('league_in_play_is_over', { p_season_id: 's1' })
  })

  it('is not waiting while a game is still to come', async () => {
    expect(await readWaitingMatchweeks(admin({ data: false }).client, pool, NOW)).toEqual([])
  })

  // The database rule stops counting a match three hours after its kickoff time, whatever is happening on the pitch.
  it('is not waiting while one of its games is being played, however late it runs', async () => {
    const on = (round_number: number) => ({ ...pool, view: { ...pool.view, matches: [{ round_number, status: 'live' }] } })
    expect(await readWaitingMatchweeks(over().client, on(18), NOW)).toEqual([])
    expect(await readWaitingMatchweeks(over().client, on(16), NOW)).toEqual([18])
  })

  it('is not asked about between matchweeks', async () => {
    const { client, rpc } = over()
    expect(await readWaitingMatchweeks(client, { ...pool, view: { ...pool.view, inPlayMatchweekNumber: null } }, NOW)).toEqual([])
    expect(rpc).not.toHaveBeenCalled()
  })

  it('stays when it is the last of the season: there is no next one to move to', async () => {
    const { client, rpc } = over()
    expect(await readWaitingMatchweeks(client, { ...pool, view: { ...pool.view, openMatchweekNumber: null } }, NOW)).toEqual([])
    expect(rpc).not.toHaveBeenCalled()
  })

  it('stays when the read fails, and says so', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await readWaitingMatchweeks(admin({ error: { message: 'no' } }).client, pool, NOW)).toEqual([])
    expect(said).toHaveBeenCalledOnce()
  })
})

describe('readWaitingMatchweeks: older ones', () => {
  it('wait until they settle, whatever is being played now', async () => {
    const behind = { ...pool, duels: duels(16, 17, 18, 19) }
    expect(await readWaitingMatchweeks(admin({ data: false }).client, behind, NOW)).toEqual([16, 17])
    expect(await readWaitingMatchweeks(over().client, behind, NOW)).toEqual([16, 17, 18])
    expect(await readWaitingMatchweeks(over().client, { ...behind, view: { ...pool.view, inPlayMatchweekNumber: null } }, NOW)).toEqual([16, 17])
  })

  it('are older by when they locked, not by their number', async () => {
    // Matchweek 18 was brought forward, and 16 is the one being played.
    const locks: Array<[number, string | null]> = [[18, '2026-12-12T11:00:00Z'], [17, '2026-12-19T11:00:00Z'], [16, '2026-12-26T11:00:00Z'], [19, '2027-01-02T11:00:00Z']]
    const moved = { ...pool, duels: duels(16, 18, 19), view: { ...pool.view, inPlayMatchweekNumber: 16, roundStates: states(locks) } }
    expect(await readWaitingMatchweeks(admin({ data: false }).client, moved, NOW)).toEqual([18])
  })
})
