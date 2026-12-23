// The app's copy of the season wall's history reader (mobile/lib/lmsHistory.ts) must read the website's
// slim history exactly as the website does — the app cannot import lib/. And both walls must keep the
// egress promise Ryan was given (2026-12-23): earlier rounds download only once a WHOLE earlier
// matchweek is in view, never on the sliver a three-week round leaves peeking in on a phone.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildLmsHistory, decodeLmsHistory as webDecode } from '../lmsHistory'
import { decodeLmsHistory as appDecode, pastColumnCount } from '../../../mobile/lib/lmsHistory'

const slim = buildLmsHistory({
  entryIds: ['me', 'kev', 'qq'],
  clubs: [
    { club_id: 'ars', club_name: 'Arsenal', abbreviation: 'ARS', crest_url: 'https://x/42.png' },
    { club_id: 'eve', club_name: 'Everton', abbreviation: null, crest_url: null },
  ],
  rounds: [
    { round_id: 'r1', round_number: 1, first_matchweek: 2, last_matchweek: 5 },
    { round_id: 'r2', round_number: 2, first_matchweek: 6, last_matchweek: 6 },
  ],
  survivors: [
    { round_id: 'r1', entry_id: 'me', eliminated_matchweek: 5, is_winner: true },
    { round_id: 'r1', entry_id: 'kev', eliminated_matchweek: 2, is_winner: false },
    { round_id: 'r2', entry_id: 'qq', eliminated_matchweek: null, is_winner: true },
  ],
  picks: [
    { round_id: 'r1', entry_id: 'me', matchweek_number: 2, club_id: 'ars', result: 'survived' },
    { round_id: 'r1', entry_id: 'me', matchweek_number: 5, club_id: 'eve', result: 'eliminated' },
    { round_id: 'r2', entry_id: 'qq', matchweek_number: 6, club_id: 'eve', result: null },
  ],
})

describe("the app reads the history exactly as the website does", () => {
  it('same rounds, survivors and picks', () => {
    expect(appDecode(slim as never)).toEqual(webDecode(slim))
  })

  it('counts the earlier rounds’ columns', () => {
    expect(pastColumnCount([
      { round_number: 1, first_matchweek: 2, last_matchweek: 5, winners: 1 },
      { round_number: 2, first_matchweek: 6, last_matchweek: 6, winners: 1 },
    ])).toBe(5)
  })
})

describe('⚠ earlier rounds download only when a whole earlier matchweek is in view', () => {
  const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

  it('the website wall', () => {
    const src = read('app/pools/[pool_id]/SurvivorTab.tsx')
    expect(src).toContain('pastWidth - el.scrollLeft >= CELL_W')
    expect(src).toContain('/lms/history?through=${through}')
  })

  it('the app wall: the query waits for it, and keeps a finished round', () => {
    const src = read('mobile/components/pool-detail/LmsEntriesTab.tsx')
    expect(src).toContain('pastWidth - x >= CELL_W')
    expect(src).toContain('enabled: wantHistory && through > 0')
    expect(src).toContain('staleTime: Infinity')
  })
})
