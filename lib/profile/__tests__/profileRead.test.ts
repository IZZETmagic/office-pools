// The website Profile's read (lib/profile/profileRead.ts), item 9 step 8. Pinned: accuracy is a
// count of STORED score types; each pool row is its card's facts (leaderboard points, rank, entries
// as the field); league and bracket pools have no accuracy; Last Man Standing is flagged so it shows
// no points or rank; history names a full-tournament entry's predicted knockout teams. And the page
// itself: no per-pool loops, archived pools left out, nothing re-scored in the browser.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { countAccuracy, profilePools, profilePredictions } from '../profileRead'

const ROOT = join(__dirname, '..', '..', '..')
const read = (...p: string[]) => readFileSync(join(ROOT, ...p), 'utf8')

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const card = (over: Record<string, unknown>): any => ({
  pool_id: 'p',
  pool_name: 'Pool',
  status: 'completed',
  archived_at: null,
  prediction_mode: 'full_tournament',
  prediction_deadline: null,
  tournament_id: 't',
  league_mode: null,
  league_season_id: null,
  league_table_lock_at: null,
  league_start_matchweek: null,
  total_points: 0,
  current_rank: null,
  totalEntries: 0,
  memberCount: 0,
  predictedMatches: 0,
  totalMatches: 0,
  best_entry_id: null,
  ...over,
})

describe('countAccuracy', () => {
  it('counts each stored score type per entry', () => {
    const acc = countAccuracy([
      { entry_id: 'a', score_type: 'exact' },
      { entry_id: 'a', score_type: 'winner_gd' },
      { entry_id: 'a', score_type: 'winner' },
      { entry_id: 'a', score_type: 'miss' },
      { entry_id: 'a', score_type: 'exact' },
      { entry_id: 'b', score_type: 'miss' },
    ])
    expect(acc.get('a')).toEqual({ exact: 2, winnerGd: 1, winnerOnly: 1, incorrect: 1, completed: 5 })
    expect(acc.get('b')).toEqual({ exact: 0, winnerGd: 0, winnerOnly: 0, incorrect: 1, completed: 1 })
  })
})

describe('profilePools', () => {
  const acc = countAccuracy([
    { entry_id: 'wc-best', score_type: 'exact' },
    { entry_id: 'wc-best', score_type: 'miss' },
  ])

  it("describes a World Cup pool by its card: leaderboard points, rank, entries as the field", () => {
    const [p] = profilePools(
      [
        card({
          pool_id: 'wc',
          total_points: 412,
          current_rank: 3,
          totalEntries: 14,
          memberCount: 12,
          predictedMatches: 98,
          totalMatches: 104,
          best_entry_id: 'wc-best',
        }),
      ],
      acc,
    )
    expect(p).toMatchObject({
      pool_id: 'wc',
      is_league: false,
      is_last_man_standing: false,
      entry_id: 'wc-best',
      total_points: 412,
      current_rank: 3,
      field_size: 14,
      predicted: 98,
      predictable: 104,
      accuracy: { exact: 1, winnerGd: 0, winnerOnly: 0, incorrect: 1, completed: 2 },
    })
  })

  it('falls back to the member count when no entry count came back', () => {
    const [p] = profilePools([card({ totalEntries: 0, memberCount: 9, best_entry_id: 'x' })], acc)
    expect(p.field_size).toBe(9)
  })

  it('gives a World Cup entry with nothing scored zeros, not null', () => {
    const [p] = profilePools([card({ best_entry_id: 'unscored' })], acc)
    expect(p.accuracy).toEqual({ exact: 0, winnerGd: 0, winnerOnly: 0, incorrect: 0, completed: 0 })
  })

  it('includes league pools with their own points and rank, and no World Cup accuracy', () => {
    const [pickem, lms] = profilePools(
      [
        card({ league_season_id: 's', league_mode: 'pickem', prediction_mode: 'league_pickem', total_points: 57, current_rank: 2, best_entry_id: 'l1' }),
        card({ league_season_id: 's', league_mode: 'last_man_standing', prediction_mode: 'league_pickem', best_entry_id: 'l2' }),
      ],
      acc,
    )
    expect(pickem).toMatchObject({ is_league: true, is_last_man_standing: false, total_points: 57, current_rank: 2, accuracy: null })
    expect(lms).toMatchObject({ is_league: true, is_last_man_standing: true, accuracy: null })
  })

  it('gives a bracket picker pool no match accuracy', () => {
    const [p] = profilePools([card({ prediction_mode: 'bracket_picker', best_entry_id: 'b' })], acc)
    expect(p.accuracy).toBeNull()
  })
})

describe('profilePredictions', () => {
  const match = (match_id: string, match_number: number, match_date: string, stage = 'group') => ({
    match_id,
    tournament_id: 't',
    match_number,
    stage,
    group_letter: stage === 'group' ? 'A' : null,
    match_date,
    venue: null,
    status: 'completed',
    home_team_id: null,
    away_team_id: null,
    home_team_placeholder: null,
    away_team_placeholder: null,
    home_score_ft: 1,
    away_score_ft: 0,
    home_team: { country_name: 'Home', flag_url: null },
    away_team: { country_name: 'Away', flag_url: null },
  })
  const pick = (entry_id: string, match_id: string) => ({
    prediction_id: `${entry_id}-${match_id}`,
    entry_id,
    match_id,
    predicted_home_score: 2,
    predicted_away_score: 1,
    predicted_home_pso: null,
    predicted_away_pso: null,
    predicted_winner_team_id: null,
  })

  it('lists each pick with its fixture, newest match first, and drops picks with no fixture', () => {
    const rows = profilePredictions(
      [{ best_entry_id: 'e', prediction_mode: 'progressive', tournament_id: 't' }],
      [pick('e', 'm1'), pick('e', 'm2'), pick('e', 'gone')],
      [match('m1', 1, '2026-06-11T18:00:00Z'), match('m2', 2, '2026-06-12T18:00:00Z')],
      [],
    )
    expect(rows.map((r) => r.match_id)).toEqual(['m2', 'm1'])
    expect(rows[0].matches).toMatchObject({ match_number: 2, home_score_ft: 1, home_team: { country_name: 'Home' } })
  })
})

describe('the Profile page', () => {
  const PAGE = read('app', 'profile', 'page.tsx')
  const VIEW = read('app', 'profile', 'ProfilePage.tsx')
  const READ = read('lib', 'profile', 'profileRead.ts')

  it('reads through readProfile, with no per-pool loop of its own', () => {
    expect(PAGE).toMatch(/readProfile\(supabase, createAdminClient\(\), profile\.user_id\)/)
    expect(PAGE).not.toMatch(/for \(const \w+ of /)
    expect(READ).not.toMatch(/for \(const \w+ of [^)]*\)\s*\{[^}]*await /)
  })

  it('uses the shared card read and leaves archived pools out before it', () => {
    expect(READ).toMatch(/readPoolCards\(supabase, admin, memberships, 'profile'/)
    expect(READ).toMatch(/\.filter\(\s*\(m\) => !m\.pools\.archived_at,?\s*\)/)
  })

  it('re-scores nothing in the browser', () => {
    // The old tab compared raw scorelines to decide exact/winner/miss.
    expect(VIEW).not.toMatch(/getMatchWinner|predicted_home_score === m\.home_score_ft/)
  })
})
