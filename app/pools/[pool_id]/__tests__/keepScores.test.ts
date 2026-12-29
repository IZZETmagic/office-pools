import { describe, expect, it } from 'vitest'
import { keepScores, mergeMembers } from '../liveMerge'
import type { MemberData } from '../types'

const member = (id: string, entry: Record<string, unknown>) => ({ member_id: id, role: 'player', entries: [{ entry_id: `e-${id}`, ...entry }] }) as unknown as MemberData

describe('members read again in a league pool', () => {
  const prev = [member('mia', { scored_total_points: 300, match_points: 300, duel_points: 500, current_rank: 2 })]
  // What pool_entries says in a league pool
  const read = [member('mia', { scored_total_points: null, current_rank: null, entry_name: 'New name' }), member('zoe', { scored_total_points: null, current_rank: 9 })]

  it('keeps the scores it had, and takes everything else', () => {
    const [mia, zoe] = keepScores(read, prev)
    expect(mia.entries![0]).toMatchObject({ entry_name: 'New name', scored_total_points: 300, duel_points: 500, current_rank: 2 })
    expect(zoe.entries![0]).toMatchObject({ scored_total_points: 0, current_rank: null })
  })

  it('then takes what changed', () => {
    const live = { entries: [{ entry_id: 'e-mia', match_points: 300, bonus_points: 0, point_adjustment: 50, scored_total_points: 350, current_rank: 1, previous_rank: null }] }
    expect(mergeMembers(keepScores(read, prev), live as never)[0].entries![0]).toMatchObject({ scored_total_points: 350, duel_points: 500, current_rank: 1 })
  })
})
