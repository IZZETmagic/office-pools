// fetchEntryPicks / countEntryPicks — the website's one-entry read (recommendation 4, step 2).
// Pinned: a league entry's taps come back beside its scorelines and both count as picks (the
// pool-wide read never held taps, so a Results pool's entries counted 0); "not revealed yet"
// (the route's 403 with `locked`) is an empty, locked answer, not an error; any other failure
// throws, so a screen can say the picks did not load instead of showing none.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { countEntryPicks, fetchEntryPicks } from '../useEntryPicks'

const answer = (status: number, body: unknown) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })))

afterEach(() => { vi.unstubAllGlobals() })

describe('fetchEntryPicks', () => {
  it('returns scorelines and taps, taps by fixture', async () => {
    answer(200, {
      predictions: [{ match_id: 'f1', predicted_home_score: 2, predicted_away_score: 1 }],
      outcomes: [{ match_id: 'f2', outcome: 'draw' }],
    })
    const picks = await fetchEntryPicks('p1', 'e1')
    expect(picks.locked).toBe(false)
    expect(picks.predictions.map((p) => p.match_id)).toEqual(['f1'])
    expect([...picks.outcomes]).toEqual([['f2', 'draw']])
    expect(fetch).toHaveBeenCalledWith('/api/pools/p1/entries/e1/predictions', { cache: 'no-store' })
  })

  it('reads "not revealed yet" as locked and empty, not as a failure', async () => {
    answer(403, { locked: true, error: 'These predictions unlock once the pool closes for everyone.' })
    expect(await fetchEntryPicks('p1', 'e1')).toEqual({ predictions: [], outcomes: new Map(), locked: true })
  })

  it('throws on any other refusal or failure', async () => {
    answer(403, { error: 'Not a member of this pool' })
    await expect(fetchEntryPicks('p1', 'e1')).rejects.toThrow('403')
    answer(500, { error: 'boom' })
    await expect(fetchEntryPicks('p1', 'e1')).rejects.toThrow('500')
  })
})

describe('countEntryPicks', () => {
  it('counts a tap as a pick, as it counts a scoreline', async () => {
    answer(200, {
      predictions: [{ match_id: 'f1' }, { match_id: 'f3' }],
      outcomes: [{ match_id: 'f2', outcome: 'home' }],
    })
    expect(await countEntryPicks('p1', 'e1')).toBe(3)
  })
})
