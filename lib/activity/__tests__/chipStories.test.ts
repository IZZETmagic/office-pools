// What Activity says about Showdown's chips: the opponent played one, yours came back, an admin turned them on.
//
// ⚠ THE FEED READS AS THE SERVER, so the database's own rule about who may see a duel does not apply to it.
// Whether a walk-out is spoiled is decided here and nowhere else.

import { describe, expect, it } from 'vitest'

import { buildChipStories, type ChipStoryChip, type ChipStoryDuel, type ChipStoryInput, type ChipStoryPool } from '../chipStories'

const NOW = Date.parse('2027-01-08T12:00:00Z')
const OPEN = '2027-01-09T15:00:00Z'
const LOCKED = '2027-01-08T11:00:00Z'

const pool = (over: Partial<ChipStoryPool> = {}): ChipStoryPool => ({
  poolId: 'p1', poolName: 'Monday Grief', joinedAt: '2026-08-01T00:00:00Z', chipsFrom: 2, chipsSetAt: null, chipsSetBy: null, ...over,
})
const chip = (over: Partial<ChipStoryChip> = {}): ChipStoryChip => ({
  chipId: 'c1', entryId: 'them', chip: 'call', matchLabel: 'ARS v BRE', playedAt: '2027-01-07T10:00:00Z',
  returnedAt: null, returned: null, ...over,
})
const duel = (over: Partial<ChipStoryDuel> = {}): ChipStoryDuel => ({
  duelId: 'd20', poolId: 'p1', matchweek: 20, entryA: 'you', entryB: 'them', settled: false, lockAt: OPEN, chips: [chip()], ...over,
})
const stories = (over: Partial<ChipStoryInput> = {}) =>
  buildChipStories({
    viewerId: 'u1', pools: [pool()], duels: [duel()], revealSeen: new Map([['you', 'd20']]),
    nameByEntry: new Map([['them', 'Sarah'], ['you', 'Ryan']]), now: NOW, ...over,
  })
const titles = (over: Partial<ChipStoryInput> = {}) => stories(over).map((s) => s.title)

describe('your opponent played a chip', () => {
  it('says who, which one, and the match they called', () => {
    expect(stories()).toEqual([{
      activity_id: 'chip_played-c1', pool_id: 'p1', activity_type: 'chip_played',
      title: 'Sarah played The Call-Out on ARS v BRE', body: null, icon: 'target', color_key: 'success',
      metadata: { pool_name: 'Monday Grief', chip: 'call', matchweek_number: 20 },
      is_read: true, created_at: '2027-01-07T10:00:00Z',
    }])
  })
  it('has no match for the other two', () => {
    expect(titles({ duels: [duel({ chips: [chip({ chip: 'stakes', matchLabel: null })] })] })).toEqual(['Sarah played Double Stakes'])
  })
  it('is the same whichever side of the duel you are on', () => {
    expect(titles({ duels: [duel({ entryA: 'them', entryB: 'you' })] })).toEqual(['Sarah played The Call-Out on ARS v BRE'])
  })

  // The walk-out is where they meet the opponent. A row here naming them would spoil it.
  it('says nothing before the walk-out is watched', () => {
    expect(titles({ revealSeen: new Map([['you', null]]) })).toEqual([])
    expect(titles({ revealSeen: new Map([['you', 'd19']]) })).toEqual([])
    expect(titles({ revealSeen: new Map() })).toEqual([])
  })
  it('says it once picks close, watched or not: every screen names the opponent by then', () => {
    expect(titles({ revealSeen: new Map([['you', 'd19']]), duels: [duel({ lockAt: LOCKED })] })).toHaveLength(1)
    expect(titles({ revealSeen: new Map([['you', 'd21']]), duels: [duel({ settled: true, lockAt: null })] })).toHaveLength(1)
  })
  it('a matchweek with no lock time yet has not closed', () => {
    expect(titles({ revealSeen: new Map([['you', 'd19']]), duels: [duel({ lockAt: null })] })).toEqual([])
  })

  it('your own chip is not news to you', () => {
    expect(titles({ duels: [duel({ chips: [chip({ entryId: 'you' })] })] })).toEqual([])
  })
  it('neither is anybody else’s duel', () => {
    expect(titles({ duels: [duel({ entryA: 'x', entryB: 'them' })] })).toEqual([])
  })
  it('two entries of your own, drawn against each other, tell you nothing', () => {
    const seen = new Map([['you', 'd20'], ['them', 'd20']])
    expect(titles({ revealSeen: seen })).toEqual([])
  })
})

describe('your chip came back', () => {
  const back = (over: Partial<ChipStoryChip>) =>
    stories({ duels: [duel({ chips: [chip({ entryId: 'you', chip: 'stakes', matchLabel: null, returnedAt: '2027-01-08T11:00:10Z', ...over })] })] })

  it('says which, and why', () => {
    expect(back({ returned: 'opponent_no_picks' })).toEqual([{
      activity_id: 'chip_back-c1', pool_id: 'p1', activity_type: 'chip_back',
      title: 'Your Double Stakes is back', body: 'Sarah made no picks in Matchweek 20', icon: 'bolt.fill', color_key: 'accent',
      metadata: { pool_name: 'Monday Grief', chip: 'stakes', matchweek_number: 20 },
      is_read: true, created_at: '2027-01-08T11:00:10Z',
    }])
    expect(back({ returned: 'opponent_left' })[0].body).toBe('Sarah left the pool')
    const call = { chip: 'call', matchLabel: 'EVE v AST' } as const
    expect(back({ ...call, returned: 'match_moved' })[0]).toMatchObject({ title: 'Your Call-Out is back', body: 'EVE v AST was moved' })
    expect(back({ ...call, returned: 'no_result' })[0].body).toBe('EVE v AST had no result')
  })
  it('an opponent whose name is gone is still an opponent', () => {
    const s = stories({
      nameByEntry: new Map(),
      duels: [duel({ chips: [chip({ entryId: 'you', chip: 'room', matchLabel: null, returnedAt: LOCKED, returned: 'opponent_left' })] })],
    })
    expect(s[0]).toMatchObject({ title: 'Your Take the Room is back', body: 'Your opponent left the pool' })
  })
  it('the opponent’s coming back is theirs to hear', () => {
    expect(titles({ duels: [duel({ chips: [chip({ returnedAt: LOCKED, returned: 'match_moved' })] })] }))
      .toEqual(['Sarah played The Call-Out on ARS v BRE'])
  })
})

describe('an admin turned chips on', () => {
  const on = (over: Partial<ChipStoryPool> = {}) =>
    stories({ duels: [], pools: [pool({ chipsFrom: 21, chipsSetAt: '2027-01-05T09:00:00Z', chipsSetBy: 'admin', ...over })] })

  it('says when they start', () => {
    expect(on()).toEqual([{
      activity_id: 'chips_on-p1-2027-01-05T09:00:00Z', pool_id: 'p1', activity_type: 'chips_on',
      title: 'Chips start at Matchweek 21', body: 'Three to play on your duels each half of the season',
      icon: 'flame.fill', color_key: 'primary', metadata: { pool_name: 'Monday Grief' },
      is_read: true, created_at: '2027-01-05T09:00:00Z',
    }])
  })
  it('not to the admin who did it', () => expect(on({ chipsSetBy: 'u1' })).toEqual([]))
  it('not in a pool that was made with them', () => expect(on({ chipsSetAt: null })).toEqual([]))
  it('gone again if they are turned off', () => expect(on({ chipsFrom: null })).toEqual([]))
  it('not to somebody who joined afterwards: they never knew the pool without them', () => {
    expect(on({ joinedAt: '2027-01-06T00:00:00Z' })).toEqual([])
  })
  it('still said when the admin has since deleted their account', () => expect(on({ chipsSetBy: null })).toHaveLength(1))
})
