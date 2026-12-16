// =============================================================
// A Last Man Standing pick stays what it was once its week locks (214)
// =============================================================
// Second full review, R4-04: the member write policy was FOR ALL with no lock condition, and
// the lock trigger fires only on INSERT and UPDATE OF club_id, matchweek_number — so a member
// could DELETE a past pick (freeing the club for reuse) or write its result / fixture_id.
// A text scan of the migration; the rolled-back proof against production is the behavioural test.

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const sql = readFileSync(join(process.cwd(), 'lib/migrations/214_a_pick_is_locked_once_its_week_is.sql'), 'utf8')
const code = sql.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n')
const guardFn = code.slice(code.indexOf('FUNCTION public.guard_lms_pick_result_columns'), code.indexOf('REVOKE ALL ON FUNCTION'))

describe('members cannot delete a pick', () => {
  it('the FOR ALL policy is dropped', () => {
    expect(code).toContain('DROP POLICY IF EXISTS "Users can write own picks" ON public.league_lms_picks;')
  })

  it('only INSERT and UPDATE policies replace it — no DELETE, no ALL', () => {
    const policies = [...code.matchAll(/CREATE POLICY "[^"]+" ON public\.league_lms_picks\s+FOR (\w+)/g)].map((m) => m[1])
    expect(policies.sort()).toEqual(['INSERT', 'UPDATE'])
  })

  it('both keep the old condition: own entry, pool not archived, entry not retired', () => {
    const conditions = code.match(/u\.auth_user_id = \(SELECT auth\.uid\(\)\)\s+AND po\.archived_at IS NULL\s+AND pe\.retired_at IS NULL/g) ?? []
    // INSERT's WITH CHECK, UPDATE's USING and UPDATE's WITH CHECK
    expect(conditions).toHaveLength(3)
  })
})

describe('only the engine writes a pick result', () => {
  it('fires on every insert and update, row by row', () => {
    expect(code).toMatch(/CREATE TRIGGER trg_guard_lms_pick_result_columns\s+BEFORE INSERT OR UPDATE ON public\.league_lms_picks\s+FOR EACH ROW/)
  })

  it('is SECURITY INVOKER, so current_user is the caller', () => {
    expect(guardFn).not.toMatch(/SECURITY DEFINER/)
    expect(guardFn).toMatch(/IF current_user NOT IN \('authenticated', 'anon'\) THEN\s*\n\s*RETURN NEW;/)
  })

  it('a member insert starts the three engine columns empty', () => {
    expect(guardFn).toMatch(/NEW\.result\s+:= NULL;\s*\n\s*NEW\.settled_at := NULL;\s*\n\s*NEW\.fixture_id := NULL;/)
  })

  it('a member update keeps them as they were', () => {
    expect(guardFn).toMatch(/NEW\.result\s+:= OLD\.result;\s*\n\s*NEW\.settled_at := OLD\.settled_at;\s*\n\s*NEW\.fixture_id := OLD\.fixture_id;/)
  })
})
