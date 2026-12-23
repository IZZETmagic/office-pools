/**
 * The website's copy of the app's HOME card rules (lib/pools/homeCard.ts) — and a
 * check that the app's card still uses the same ones, so the two cannot drift.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

import type { AppPoolCard } from '../appCards'
import { homeCardView } from '../homeCard'

const member = (n: number) => ({ userId: `u${n}`, fullName: `Member ${n}`, avatarBuild: null, avatarColour: null })

const card = (over: Partial<AppPoolCard> = {}): AppPoolCard =>
  ({
    currentRank: 2,
    totalEntries: 12,
    totalPoints: 7200,
    hasScoringStarted: true,
    memberCount: 12,
    members: [member(1), member(2), member(3)],
    ...over,
  }) as AppPoolCard

describe('homeCardView — the app Home card, for the website', () => {
  it('shows the rank and "of N" once scoring has started', () => {
    expect(homeCardView(card())).toMatchObject({ rank: '#2', of: 'of 12', rankMuted: false })
  })

  it('shows a muted dash before scoring, or with no rank', () => {
    expect(homeCardView(card({ hasScoringStarted: false }))).toMatchObject({ rank: '—', of: null, rankMuted: true })
    expect(homeCardView(card({ currentRank: null }))).toMatchObject({ rank: '—', of: null, rankMuted: true })
  })

  it('formats big numbers the way the app does', () => {
    expect(homeCardView(card({ totalEntries: 1234, totalPoints: 19540 }))).toMatchObject({ of: 'of 1,234', points: '19,540 pts' })
  })

  it('three faces at most, and "+N" for everyone else', () => {
    const v = homeCardView(card({ memberCount: 12, members: [member(1), member(2), member(3), member(4)] }))
    expect(v.faces.map((f) => f.userId)).toEqual(['u1', 'u2', 'u3'])
    expect(v.more).toBe(9)
  })

  it('Last Man Standing: In / Out with the club where the rank goes, rounds won for the points (option A)', () => {
    const lms = { roundsWon: 2, roundNumber: 7, clubsUsed: 1, clubPool: 20, survivorsLeft: 3, roundEntrants: 3, isEliminated: false, eliminatedMatchweek: null, inRound: true, clubName: 'Man Utd', clubCrest: 'https://x/33.png' }
    const league = { leagueMode: 'last_man_standing', openMatchweek: 17, inPlayMatchweek: null, matchweekCount: 38, showdown: null, table: null, lms }
    expect(homeCardView(card({ leagueMode: 'last_man_standing', league } as Partial<AppPoolCard>)).lms).toEqual({
      word: 'In', beside: '3 of 3 left', end: { kind: 'club', name: 'Man Utd', crest: 'https://x/33.png' }, wins: '2',
    })
    expect(homeCardView(card()).lms).toBeNull()
  })

  it('no "+N" when every member is shown', () => {
    const v = homeCardView(card({ memberCount: 2, members: [member(1), member(2)] }))
    expect(v.faces).toHaveLength(2)
    expect(v.more).toBe(0)
  })
})

describe('⚠ the app card still uses these rules', () => {
  // If one of these fails, the app's Home card changed — update lib/pools/homeCard.ts to match,
  // then this test. That is the whole point of it.
  const app = readFileSync(join(process.cwd(), 'mobile/components/home/PoolCard.tsx'), 'utf8')

  it.each([
    ['rank only once scoring has started', 'pool.hasScoringStarted && pool.currentRank !== null'],
    ['"of N" from the entries', 'of {pool.totalEntries.toLocaleString()}'],
    ['three faces', '(members ?? []).slice(0, 3)'],
    ['"+N" from the member count', 'totalMembers - visible.length'],
    ['"N pts"', '{pool.totalPoints.toLocaleString()} pts'],
    ['244 × 180', 'width: 244,'],
    ['Last Man Standing from the shared rule', 'const lms = lmsHomeLine(pool);'],
    ['rounds won in place of the points', '<LmsWins wins={lms.wins}'],
  ])('%s', (_label, needle) => {
    expect(app).toContain(needle)
  })
})
