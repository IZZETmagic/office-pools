import { describe, it, expect } from 'vitest'

import { lmsHomeLine, lmsOut, poolCardBlocks, type BlockInput } from '../poolCardBlocks'

const base: BlockInput = {
  predictionMode: 'league_pickem',
  leagueMode: null,
  currentRank: 3,
  totalEntries: 10,
  totalPoints: 1200,
  hasScoringStarted: true,
  level: null,
  formResults: ['exact', 'winner', 'miss'],
  league: null,
}

const league = (over: Partial<NonNullable<BlockInput['league']>>) =>
  ({
    leagueMode: null,
    openMatchweek: 3,
    matchweekCount: 38,
    showdown: null,
    lms: null,
    table: null,
    ...over,
  }) as NonNullable<BlockInput['league']>

const labels = (p: BlockInput) =>
  poolCardBlocks(p).map((b) => (b.kind === 'rank' ? 'Rank' : b.label))

describe('poolCardBlocks — each mode shows what its engine writes', () => {
  it('World Cup keeps the five it always had', () => {
    // ⚠ Reached whenever the server sent no league facts, which includes an API
    // older than the field. Falling back to the shape that has always worked
    // beats blanking a card.
    expect(labels({ ...base, league: null, level: { number: 3, name: 'Rookie' } }))
      .toEqual(['Rank', 'Points', 'Rookie', 'Form', 'Picks'])
  })

  it('a World Cup pool with no level drops that block rather than showing Lv.1', () => {
    expect(labels({ ...base, league: null, level: null }))
      .toEqual(['Rank', 'Points', 'Form', 'Picks'])
  })

  it("league Pick'em swaps Level for the matchweek", () => {
    // Level is the one World Cup block that goes: `entry_xp_state` is never
    // written for a league, so it would be a permanent "Lv.1".
    expect(labels({ ...base, leagueMode: 'pickem', league: league({ leagueMode: 'pickem' }) }))
      .toEqual(['Rank', 'Points', 'Matchweek', 'Form', 'Picks'])
  })

  it('the matchweek denominator is READ, never assumed to be 38', () => {
    // Twenty clubs play 38 rounds; the Bundesliga and Ligue 1 are eighteen and 34.
    const b = poolCardBlocks({
      ...base, leagueMode: 'pickem',
      league: league({ leagueMode: 'pickem', openMatchweek: 5, matchweekCount: 34 }),
    })[2]
    expect(b).toMatchObject({ value: '5', sub: 'of 34' })
  })

  it('Showdown shows the pool TOTAL beside the rank, not duel points alone', () => {
    // ⚠ A duel's points are ADDED to the picks, and `league_finalize_ranks`
    // ranks on the sum (since migration 121). `totalPoints` is that sum — the
    // number the Home card and the leaderboard print — so it and the Rank
    // beside it agree. Duel points alone did not: #2 had 3,000, #3 had 3,500.
    const p: BlockInput = {
      ...base, leagueMode: 'showdown', totalPoints: 2700,
      league: league({
        leagueMode: 'showdown',
        showdown: { duelPoints: 1500, won: 3, tied: 1, lost: 2, recentDuels: ['won', 'lost', 'tied'] },
      }),
    }
    expect(labels(p)).toEqual(['Rank', 'Points', 'Record', 'Form', 'Picks'])
    expect(poolCardBlocks(p)[1]).toMatchObject({ value: '2,700' })
    expect(poolCardBlocks(p)[2]).toMatchObject({ value: '3-1-2', sub: 'W-T-L' })
    // ⚠ THE DUEL PALETTE, not the accuracy one. Gold is the top accuracy tier
    // and would otherwise land on a draw.
    expect(poolCardBlocks(p)[3]).toMatchObject({ kind: 'dots', palette: 'duel' })
  })

  it('Table drops Form, because the mode has no weekly decision', () => {
    // Five dots were grey from August to May.
    const p: BlockInput = {
      ...base, leagueMode: 'table',
      league: league({
        leagueMode: 'table',
        table: { spotOn: 4, clubCount: 20, averageOff: 2.4, hasTable: true, isFinal: false },
      }),
    }
    expect(labels(p)).toEqual(['Rank', 'Points', 'Spot on', 'Avg off', 'Picks'])
    expect(poolCardBlocks(p).some((b) => b.kind === 'dots')).toBe(false)
    // Live all season, but `league_standings` is upserted current state, so a
    // June correction could restate an award. Said out loud.
    expect(poolCardBlocks(p)[1]).toMatchObject({ sub: 'provisional' })
    expect(poolCardBlocks({ ...p, league: league({ leagueMode: 'table',
      table: { spotOn: 4, clubCount: 20, averageOff: 2.4, hasTable: true, isFinal: true } }) })[1])
      .toMatchObject({ sub: 'final' })
  })

  it('an unplayed table is not a table full of misses', () => {
    // Every club's actual position is NULL until it has a standings row, so a
    // zero in August would judge a table nobody could yet be right about.
    const p: BlockInput = {
      ...base, leagueMode: 'table',
      league: league({ leagueMode: 'table',
        table: { spotOn: 0, clubCount: 20, averageOff: null, hasTable: true, isFinal: false } }),
    }
    expect(poolCardBlocks(p)[2]).toMatchObject({ value: '—', sub: 'not started', muted: true })
    expect(poolCardBlocks(p)[3]).toMatchObject({ value: '—', muted: true })
  })

  // ── Last Man Standing, option A "In or out" (Ryan, 2026-12-23) ──────────────────────────────────
  const lmsFacts = (over: Record<string, unknown> = {}) => ({
    roundsWon: 2, roundNumber: 7, clubsUsed: 1, clubPool: 20, survivorsLeft: 3, roundEntrants: 3,
    isEliminated: false, eliminatedMatchweek: null, inRound: true, clubName: 'Man Utd', clubCrest: 'https://x/33.png',
    ...over,
  })
  const lmsPool = (over: Record<string, unknown> = {}): BlockInput => ({
    ...base, leagueMode: 'last_man_standing', currentRank: 4, totalPoints: 0,
    league: league({ leagueMode: 'last_man_standing', lms: lmsFacts(over) as never }),
  })

  it('⚠ Last Man Standing shows NO rank and NO points: In, still in, your club, rounds won', () => {
    // The stored rank is entry_id order — every rung of the cascade is zero in this mode and the
    // "picked first" rung is infinity, because LMS picks live in league_lms_picks. Survival is binary
    // too, so there is no rank to show even if the number were right. `currentRank: 4` is on the
    // fixture ON PURPOSE: the block is gone because the mode says so.
    const p = lmsPool()
    expect(labels(p)).toEqual(['Round', 'Still in', 'Man Utd', 'Rounds won'])
    expect(poolCardBlocks(p).some((b) => b.kind === 'rank')).toBe(false)
    const b = poolCardBlocks(p)
    // Each tile says what it is: the old strip printed "2 in 7", "1 of 20", "3 of 3" with no words.
    expect(b[0]).toMatchObject({ value: 'In', sub: 'Round 7', muted: false })
    expect(b[1]).toMatchObject({ value: '3 of 3' })
    expect(b[1]).not.toHaveProperty('sub')
    expect(b[2]).toMatchObject({ kind: 'club', name: 'Man Utd', crest: 'https://x/33.png' })
    expect(b[3]).toMatchObject({ value: '2', icon: 'trophy' })
  })

  it('out: the round dimmed, no club, and the count still there, not dimmed', () => {
    const b = poolCardBlocks(lmsPool({ isEliminated: true, eliminatedMatchweek: 16, survivorsLeft: 4, roundEntrants: 10, clubName: null, clubCrest: null }))
    expect(b[0]).toMatchObject({ value: 'Out', sub: 'Round 7', muted: true })
    expect(b[1]).toMatchObject({ value: '4 of 10' })
    expect(b[1]).not.toMatchObject({ muted: true })
    expect(b[2]).toMatchObject({ kind: 'stat', value: '—', sub: 'No club', muted: true })
  })

  it('in, with no club yet: an amber ring where the crest goes', () => {
    expect(poolCardBlocks(lmsPool({ clubName: null, clubCrest: null }))[2]).toEqual({ kind: 'pick', label: 'Pick a club' })
  })

  it('a club with no crest keeps its name', () => {
    expect(poolCardBlocks(lmsPool({ clubCrest: null }))[2]).toEqual({ kind: 'club', label: 'Man Utd', name: 'Man Utd', crest: null })
  })

  it('joined after the round started: "Next", for the next round, never "In"', () => {
    const b = poolCardBlocks(lmsPool({ inRound: false, clubName: null, clubCrest: null }))
    expect(b[0]).toMatchObject({ value: 'Next', sub: 'Round 8' })
    expect(b[2]).toMatchObject({ value: '—', sub: 'No club' })
  })

  it('an API older than the club facts keeps the picks ring, and counts the member as in', () => {
    const old = { roundsWon: 2, roundNumber: 7, clubsUsed: 1, clubPool: 20, survivorsLeft: 3, roundEntrants: 3, isEliminated: false }
    const b = poolCardBlocks({ ...base, leagueMode: 'last_man_standing', league: league({ leagueMode: 'last_man_standing', lms: old }) })
    expect(b[0]).toMatchObject({ value: 'In' })
    expect(b[2]).toMatchObject({ kind: 'ring' })
  })

  it('a round whose size could not be read shows the count alone', () => {
    expect(poolCardBlocks(lmsPool({ roundEntrants: 0 }))[1]).toMatchObject({ value: '3' })
  })

  it('the Home card: In with "3 of 3 left" and the crest; rounds won for the points', () => {
    expect(lmsHomeLine(lmsPool())).toEqual({
      word: 'In', beside: '3 of 3 left', end: { kind: 'club', name: 'Man Utd', crest: 'https://x/33.png' }, wins: '2',
    })
    expect(lmsHomeLine(lmsPool({ isEliminated: true, eliminatedMatchweek: 16, survivorsLeft: 4, roundEntrants: 10, clubName: null })))
      .toMatchObject({ word: 'Out', beside: '4 of 10 left', end: null })
    expect(lmsHomeLine(lmsPool({ clubName: null }))).toMatchObject({ end: { kind: 'pick' } })
    expect(lmsHomeLine(lmsPool({ inRound: false, clubName: null }))).toMatchObject({ word: 'Next', beside: 'Round 8', end: null })
    expect(lmsHomeLine(lmsPool({ clubName: undefined }))).toMatchObject({ end: { kind: 'ring' } })
    expect(lmsHomeLine({ ...base, league: league({ leagueMode: 'pickem' }) })).toBeNull()
  })

  it('the foot says "Out · matchweek 16" only when out', () => {
    expect(lmsOut(lmsPool({ isEliminated: true, eliminatedMatchweek: 16 }))).toEqual({ matchweek: 16 })
    expect(lmsOut(lmsPool())).toBeNull()
    expect(lmsOut(lmsPool({ inRound: false }))).toBeNull()
    expect(lmsOut({ ...base, league: null })).toBeNull()
  })

  it('every mode ends on the Picks ring but LMS, and only LMS omits the rank', () => {
    // Stated positively so a future mode cannot quietly join the exception.
    const modes: Array<[string, BlockInput]> = [
      ['worldcup', { ...base, league: null }],
      ['pickem', { ...base, league: league({ leagueMode: 'pickem' }) }],
      ['showdown', { ...base, league: league({ leagueMode: 'showdown',
        showdown: { duelPoints: 0, won: 0, tied: 0, lost: 0, recentDuels: [] } }) }],
      ['table', { ...base, league: league({ leagueMode: 'table',
        table: { spotOn: 0, clubCount: 20, averageOff: null, hasTable: false, isFinal: false } }) }],
      ['lms', { ...base, league: league({ leagueMode: 'last_man_standing',
        lms: { roundsWon: 0, roundNumber: 1, clubsUsed: 0, clubPool: 20,
               survivorsLeft: 10, roundEntrants: 10, isEliminated: false } }) }],
    ]
    for (const [name, p] of modes) {
      const bs = poolCardBlocks(p)
      // Last Man Standing ends on its season score; its club (or, from an older API, the ring) is third.
      expect(bs[bs.length - 1], name).toMatchObject(name === 'lms' ? { icon: 'trophy' } : { kind: 'ring' })
      expect(bs.length, name).toBeLessThanOrEqual(5)
    }
    const withoutRank = modes
      .filter(([, p]) => !poolCardBlocks(p).some((b) => b.kind === 'rank'))
      .map(([n]) => n)
    expect(withoutRank).toEqual(['lms'])
  })

  it('the rank block hides itself before anyone has scored', () => {
    const p = { ...base, hasScoringStarted: false, league: null, level: null }
    expect(poolCardBlocks(p)[0]).toMatchObject({ kind: 'rank', show: false })
  })
})
