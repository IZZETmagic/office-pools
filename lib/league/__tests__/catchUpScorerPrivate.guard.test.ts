// The August catch-up scorer (096) re-scores a whole season and mutes its "results are in"
// notices. It was executable by `anon` until 213 (second full review, R11-03): 102 closed the
// other engines from a hand-written list, and this one was not on it. Pins that 213 closes it
// for every end-user role and leaves it to the service role.

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const sql = readFileSync(join(process.cwd(), 'lib/migrations/213_the_catch_up_scorer_is_not_public.sql'), 'utf8')
const code = sql.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n')

describe('league_score_missed_fixtures is not public', () => {
  it('is revoked from PUBLIC, anon and authenticated', () => {
    expect(code).toMatch(
      /REVOKE EXECUTE ON FUNCTION public\.league_score_missed_fixtures\(uuid\) FROM PUBLIC, anon, authenticated;/,
    )
  })

  it('stays runnable by the service role', () => {
    expect(code).toMatch(/GRANT\s+EXECUTE ON FUNCTION public\.league_score_missed_fixtures\(uuid\) TO service_role;/)
  })

  it('grants nothing back to an end-user role', () => {
    expect(code).not.toMatch(/GRANT[^;]*TO[^;]*\b(PUBLIC|anon|authenticated)\b/)
  })
})
