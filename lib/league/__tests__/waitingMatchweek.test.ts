// Has a Showdown pool finished playing a matchweek it cannot settle yet? The rule is the database's
// (league_in_play_is_over, 185). What is ours is when to ask, and what a failed answer means.

import { afterEach, describe, expect, it, vi } from 'vitest'

import { readWaitingMatchweek } from '../duels'

const admin = (answer: { data?: unknown; error?: { message: string } }) => {
  const rpc = vi.fn(async () => ({ data: null, error: null, ...answer }))
  return { client: { rpc } as never, rpc }
}
const season = { seasonId: 's1', inPlay: 18, open: 19 }

afterEach(() => vi.restoreAllMocks())

describe('readWaitingMatchweek', () => {
  it('names the matchweek once no game is still to come', async () => {
    const { client, rpc } = admin({ data: true })
    expect(await readWaitingMatchweek(client, season)).toBe(18)
    expect(rpc).toHaveBeenCalledWith('league_in_play_is_over', { p_season_id: 's1' })
  })

  it('is nothing while a game is still to come', async () => {
    expect(await readWaitingMatchweek(admin({ data: false }).client, season)).toBeNull()
  })

  it('does not ask between matchweeks', async () => {
    const { client, rpc } = admin({ data: true })
    expect(await readWaitingMatchweek(client, { ...season, inPlay: null })).toBeNull()
    expect(rpc).not.toHaveBeenCalled()
  })

  it('stays on the last matchweek of the season: there is no next one to move to', async () => {
    const { client, rpc } = admin({ data: true })
    expect(await readWaitingMatchweek(client, { ...season, open: null })).toBeNull()
    expect(rpc).not.toHaveBeenCalled()
  })

  it('a failed read leaves the matchweek on, and says so', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await readWaitingMatchweek(admin({ error: { message: 'no' } }).client, season)).toBeNull()
    expect(said).toHaveBeenCalledOnce()
  })
})
