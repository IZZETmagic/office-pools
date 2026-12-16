// =============================================================
// Last Man Standing: joining before the first lock puts you in the round
// =============================================================
// Ryan, 2026-12-15: a member who joins before the pool's picks lock for a round's FIRST
// matchweek is in that round and can pick; one who joins after that lock waits for the next
// round. Before migration 212 the survivor list was written once, when the round opened, and
// an entry with no survivor row could still store a pick that was never judged (68CH7AS2,
// second full review R4-02).
//
// A text scan of the migration, like the other LMS guards: the honest test is the rolled-back
// proof run against production before applying. This pins the four things that make the rule
// — the trigger exists on the right table and event, it tests the FIRST matchweek's lock the
// same way the pick guard does, and the pick guard refuses a missing survivor row.

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const sql = readFileSync(join(process.cwd(), 'lib/migrations/212_a_member_who_joins_before_the_lock_plays_the_round.sql'), 'utf8')
// Executable SQL only: the header explains the rule in prose, and an anchor must be a thing only code can be.
const code = sql.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n')
const joinFn = code.slice(code.indexOf('FUNCTION public.lms_entry_joins_open_round'), code.indexOf('FUNCTION public.enforce_lms_pick_before_lock'))
const pickFn = code.slice(code.indexOf('FUNCTION public.enforce_lms_pick_before_lock'))

describe('joining a Last Man Standing pool before the first lock', () => {
  it('runs after every new entry, whatever door it came through', () => {
    expect(code).toMatch(/CREATE TRIGGER trg_lms_entry_joins_open_round\s+AFTER INSERT ON public\.pool_entries\s+FOR EACH ROW/)
  })

  it('only for a Last Man Standing pool with an open round', () => {
    expect(joinFn).toMatch(/IS DISTINCT FROM 'last_man_standing'/)
    expect(joinFn).toMatch(/r\.last_matchweek IS NULL/)
  })

  it("asks the round's FIRST matchweek, with the pick guard's own lock test", () => {
    expect(joinFn).toMatch(/mw\.matchweek_number = v_first/)
    expect(joinFn).toMatch(/IF v_lock IS NOT NULL AND v_lock <= now\(\) THEN\s*\n\s*RETURN NULL;/)
    expect(pickFn).toMatch(/IF v_lock IS NOT NULL AND v_lock <= now\(\) THEN\s*\n\s*RETURN NULL;/)
  })

  it('adds the entry to that round, and only once', () => {
    expect(joinFn).toMatch(/INSERT INTO league_lms_survivors \(round_id, entry_id\)\s*\n\s*VALUES \(v_round, NEW\.entry_id\)\s*\n\s*ON CONFLICT DO NOTHING/)
  })

  it('a retired entry is never added', () => {
    expect(joinFn).toMatch(/IF NEW\.retired_at IS NOT NULL THEN\s*\n\s*RETURN NULL;/)
  })

  it('the trigger function cannot be called by members', () => {
    expect(code).toMatch(/REVOKE ALL ON FUNCTION public\.lms_entry_joins_open_round\(\) FROM PUBLIC, anon, authenticated/)
  })
})

describe('a pick from an entry that is not in the round', () => {
  it('is refused, before the already-out check', () => {
    const notFound = pickFn.indexOf('IF NOT FOUND THEN')
    const out = pickFn.indexOf('IF v_out IS NOT NULL THEN')
    expect(notFound).toBeGreaterThan(-1)
    expect(notFound).toBeLessThan(out)
    expect(pickFn.slice(notFound, out)).toMatch(/RETURN NULL;/)
  })

  it('the refusal follows the survivor read directly, so FOUND is that read', () => {
    const read = pickFn.indexOf('FROM league_lms_survivors s')
    const notFound = pickFn.indexOf('IF NOT FOUND THEN')
    expect(read).toBeGreaterThan(-1)
    expect(pickFn.slice(read, notFound)).not.toMatch(/SELECT|PERFORM|EXECUTE/)
  })
})

describe('the website says so before anyone taps', () => {
  const tab = readFileSync(join(process.cwd(), 'app/pools/[pool_id]/SurvivorTab.tsx'), 'utf8')

  it('a member with no survivor row is "not in this round"', () => {
    expect(tab).toContain('const notInRound = entryId != null && me === null')
  })

  it('gets the app\'s sentence, not the club grid', () => {
    expect(tab).toContain('You join the next round')
    expect(tab).toMatch(/\{!iAmOut && !notInRound && currentMatchweek !== null && entryId && \(/)
  })
})
