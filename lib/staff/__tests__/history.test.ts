import { describe, expect, it } from 'vitest'
import { cursorFrom, mergeLog } from '../history'

const row = (key: string, at: string) => ({ key, at })

describe('mergeLog', () => {
  it('puts several lists in one, newest first', () => {
    const { rows, next } = mergeLog([[row('a', '2026-12-28T10:00:00Z'), row('b', '2026-12-26T10:00:00Z')], [row('c', '2026-12-27T10:00:00Z')]], 50)
    expect(rows.map((r) => r.key)).toEqual(['a', 'c', 'b'])
    expect(next).toBeNull()
  })

  it('reads times, not text: the database and the browser write them differently', () => {
    const { rows } = mergeLog([[row('later', '2026-12-28T10:00:00+00:00')], [row('earlier', '2026-12-28T09:59:59.900Z')]], 50)
    expect(rows.map((r) => r.key)).toEqual(['later', 'earlier'])
  })

  it('stops at the limit and says where to carry on from', () => {
    const { rows, next } = mergeLog([[row('a', '2026-12-28T10:00:00Z'), row('b', '2026-12-27T10:00:00Z')], [row('c', '2026-12-26T10:00:00Z')]], 2)
    expect(rows).toHaveLength(2)
    expect(next).toBe('2026-12-27T10:00:00Z')
  })

  it('is empty when there is nothing', () => {
    expect(mergeLog([[], []], 50)).toEqual({ rows: [], next: null })
  })
})

describe('cursorFrom', () => {
  it('takes a time, and ignores anything else', () => {
    expect(cursorFrom('2026-12-27T10:00:00+00:00')).toBe('2026-12-27T10:00:00+00:00')
    for (const bad of [null, '', 'yesterday', '1);drop']) expect(cursorFrom(bad)).toBeNull()
  })
})
