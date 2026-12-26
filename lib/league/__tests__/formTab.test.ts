// The Form tab's counting, and the promises migration 224 makes that no other test can see: the two
// functions are for the server only, and both keep the seal on a week that has not locked.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { pct, tally, type FormWeek, type PickResult, type PickSide } from '../formTab'

const week = (...squares: [PickResult, PickSide | null][]): FormWeek => ({
  matchweek: 1, live: false, points: 0, poolPoints: 0, finish: null, rank: null, duel: null,
  squares: squares.map(([result, side], i) => ({ fixture: i + 1, result, side })),
})

describe('tally', () => {
  const weeks = [
    week(['exact', 'home'], ['winner_gd', 'away'], ['winner', 'draw'], ['miss', 'home']),
    week(['no_pick', null], ['pending', 'home'], ['miss', 'draw']),
  ]

  it('counts picks that have been judged: no pick and a match still to play are neither made nor missed', () => {
    expect(tally(weeks)).toEqual({ made: 5, right: 3, exact: 1 })
  })

  it('counts one side at a time', () => {
    expect(tally(weeks, 'home')).toEqual({ made: 2, right: 1, exact: 1 })
    expect(tally(weeks, 'draw')).toEqual({ made: 2, right: 1, exact: 0 })
  })

  it('gives no percentage for nothing', () => {
    expect(pct(0, 0)).toBeNull()
    expect(pct(3, 5)).toBe(60)
  })
})

describe('migration 224', () => {
  const code = readFileSync(join(process.cwd(), 'lib/migrations/224_a_members_season_on_one_page.sql'), 'utf8')
    .split('\n')
    .map((l) => l.replace(/--.*$/, ''))
    .join('\n')
  const FUNCTIONS = ['league_entry_form(uuid, uuid)', 'league_entry_form_week(uuid, uuid, integer)']

  it.each(FUNCTIONS)('%s runs for the service role and nobody else', (fn) => {
    expect(code).toContain(`REVOKE ALL ON FUNCTION public.${fn} FROM PUBLIC, anon, authenticated;`)
    expect(code).toContain(`GRANT EXECUTE ON FUNCTION public.${fn} TO service_role;`)
    expect(code).not.toMatch(/GRANT[^;]*TO[^;]*\b(PUBLIC|anon|authenticated)\b/)
    expect(code).not.toMatch(/SECURITY DEFINER/)
  })

  it('both functions show a week only once it has locked', () => {
    const bodies = code.split('CREATE OR REPLACE FUNCTION').slice(1)
    expect(bodies).toHaveLength(2)
    for (const body of bodies) expect(body).toMatch(/m\.lock_at <= now\(\)/)
  })
})
