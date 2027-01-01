// What the chip screens say (lib/league/duelChips.ts). The season is 38 matchweeks, twelve members, chips on
// since Matchweek 1, and the opponent is Sarah. The database decides whether a chip may be played; these
// decide what a member reads about it.

import { describe, expect, it } from 'vitest'

import {
  callable, callMarks, chipButton, chipCard, chipMarkLabel, chipOn, chipResults, chipsRules, chipsSwitch, chipsTurned, chipsVisible, facing, halfOf,
  opponentsCard, picksClosed, playedLines,
  refusalLine, takenMatch, timerTo, tookRoom, totalLines,
  type ChipKey, type DuelSideScore, type PlayedChip, type PoolChips,
} from '../duelChips'
import { duelVerdict, type SheetRow } from '../duelSheet'
import type { DuelResult } from '../duelPoints'

const LOCK = Date.parse('2027-01-02T11:30:00Z')
const YOU = 'e-you'
const SARAH = 'e-sarah'

const played = (over: Partial<PlayedChip>): PlayedChip => ({
  chipId: `c-${over.entryId ?? YOU}-${over.chip ?? 'stakes'}-${over.matchweek ?? 20}`,
  duelId: `d${over.matchweek ?? 20}`, matchweek: 20, half: 2, entryId: YOU, chip: 'stakes',
  fixture: null, fixtureLabel: null, returned: null, effect: null, effectEntryId: null, ...over,
})

type Used = { mw: number; result: DuelResult; points: number }
type Base = {
  matchweek?: number; last?: number; startsAt?: number | null; members?: number; now?: number; met?: boolean
  duel?: null; opponentId?: string | null; active?: ChipKey; activeIn?: Partial<Record<ChipKey, number>>
  used?: Partial<Record<ChipKey, Used>>; more?: PlayedChip[]
}

function base(o: Base = {}): Parameters<typeof chipCard>[0] {
  const matchweek = o.matchweek ?? 20
  const last = o.last ?? 38
  const mine = (chip: ChipKey, mw: number) => played({
    chip, matchweek: mw, half: halfOf(mw, last), fixture: chip === 'call' ? 194 : null,
    fixtureLabel: chip === 'call' ? 'EVE v AST' : null,
  })
  const used = Object.entries(o.used ?? {}) as Array<[ChipKey, Used]>
  return {
    chips: {
      startsAt: o.startsAt === undefined ? 1 : o.startsAt, lastMatchweek: last, memberCount: o.members ?? 12,
      open: { matchweek, lockAt: new Date(LOCK).toISOString() },
      played: [
        ...(o.active ? [mine(o.active, matchweek)] : []),
        ...Object.entries(o.activeIn ?? {}).map(([chip, mw]) => mine(chip as ChipKey, mw)),
        ...used.map(([chip, u]) => mine(chip, u.mw)),
        ...(o.more ?? []),
      ],
    },
    entryId: YOU, matchweek, now: o.now ?? LOCK - 3_600_000, met: o.met ?? true,
    duel: o.duel === null ? null : { duelId: `d${matchweek}`, opponentId: o.opponentId === undefined ? SARAH : o.opponentId },
    outcome: (duelId) => {
      const u = used.find(([, x]) => `d${x.mw}` === duelId)?.[1]
      return u ? { result: u.result, points: u.points } : null
    },
  }
}

describe('Opponents’ chips', () => {
  const MIA = 'e-mia', LEO = 'e-leo'
  const PLAYERS = [
    { entryId: LEO, name: 'Leo', rank: 3 }, { entryId: SARAH, name: 'Sarah', rank: 2 }, { entryId: MIA, name: 'Mia', rank: 1 },
  ]
  type Input = Parameters<typeof opponentsCard>[0]
  /** Matchweek 20 is being picked, 19 is finished, and they have watched who they are playing. */
  const card = (chips: PlayedChip[] = [], over: Partial<Input> = {}, pool: Partial<PoolChips> = {}) => opponentsCard({
    chips: {
      startsAt: 1, lastMatchweek: 38, memberCount: 4, played: chips,
      open: { matchweek: 20, lockAt: new Date(LOCK).toISOString() }, ...pool,
    },
    players: PLAYERS, openMatchweek: 20, inPlayMatchweek: null, waitingMatchweeks: [],
    mine: [{ matchweek: 19, opponentId: LEO, shown: true }, { matchweek: 20, opponentId: SARAH, shown: true }], ...over,
  })
  const marks = (c: ReturnType<typeof card>, entryId: string) =>
    c!.rows.find((r) => r.entryId === entryId)!.marks.map((m) => `${m.chip} ${m.state}${m.matchweek === null ? '' : ` ${m.matchweek}`}`)
  const LEFT = ['stakes left', 'room left', 'call left']

  it('puts this week’s opponent first, then everyone in leaderboard order', () => {
    const c = card()!
    expect(c.rows.map((r) => r.name)).toEqual(['Sarah', 'Mia', 'Leo'])
    expect(c.rows.map((r) => r.thisWeek)).toEqual([true, false, false])
  })

  it('level on the leaderboard go by name, and somebody not on it yet goes last', () => {
    const players = [
      { entryId: 'new', name: 'Abe', rank: null }, { entryId: LEO, name: 'Leo', rank: 2 }, { entryId: MIA, name: 'Mia', rank: 1 },
      { entryId: 'dan', name: 'Dan', rank: 2 },
    ]
    expect(card([], { players, mine: [] })!.rows.map((r) => r.entryId)).toEqual([MIA, 'dan', LEO, 'new'])
  })

  it('three each to begin with, always in the same order', () => {
    expect(marks(card(), SARAH)).toEqual(LEFT)
  })

  it('a used chip says which matchweek, and this week’s is active', () => {
    const c = card([
      played({ entryId: MIA, chip: 'room', matchweek: 20 }),
      played({ entryId: LEO, chip: 'call', matchweek: 23 }), played({ entryId: LEO, chip: 'stakes', matchweek: 20 }),
    ], { mine: [{ matchweek: 23, opponentId: null, shown: true }, { matchweek: 20, opponentId: SARAH, shown: true }] })
    expect(marks(c, MIA)).toEqual(['stakes left', 'room active 20', 'call left'])
    expect(marks(c, LEO)).toEqual(['stakes active 20', 'room left', 'call used 23'])
    expect(marks(c, SARAH)).toEqual(LEFT)
  })

  it('a chip that came back is left again, and only this half of the season counts', () => {
    const c = card([
      played({ entryId: MIA, chip: 'stakes', matchweek: 20, returned: 'match_moved' }),
      played({ entryId: LEO, chip: 'stakes', matchweek: 4, half: 1 }),
    ])
    expect(marks(c, MIA)).toEqual(LEFT)
    expect(marks(c, LEO)).toEqual(LEFT)
  })

  it('says how long they have', () => {
    expect(card()).toMatchObject({ meta: 'To MW38', warn: false })
    expect(card([], { openMatchweek: 5 })).toMatchObject({ meta: 'To MW19', warn: false })
    expect(card([], { openMatchweek: 19 })).toMatchObject({ meta: 'Last week', warn: true })
    expect(card([], { openMatchweek: 38 })).toMatchObject({ meta: 'Last week', warn: true })
  })

  // ⚠ Who played a chip this week, and who you are playing, are both news the walk-out tells first.
  describe('before the walk-out is watched', () => {
    const unwatched = [{ matchweek: 19, opponentId: LEO, shown: true }, { matchweek: 20, opponentId: SARAH, shown: false }]
    const sarah = [played({ entryId: SARAH, chip: 'stakes', matchweek: 20 }), played({ entryId: SARAH, chip: 'room', matchweek: 19 })]
    /** A season of 34, so that 19 and 20 are in the same half. */
    const half = { lastMatchweek: 34 }

    it('leaves out this week’s chips and never says who is next', () => {
      const c = card(sarah, { mine: unwatched }, half)!
      expect(c.rows.map((r) => r.entryId)).toEqual([MIA, SARAH, LEO])
      expect(c.rows.some((r) => r.thisWeek)).toBe(false)
      expect(marks(c, SARAH)).toEqual(['stakes left', 'room used 19', 'call left'])
    })

    it('nor when the list of chips is newer than the page, and the duel has not arrived', () => {
      expect(marks(card(sarah, { mine: unwatched.slice(0, 1) }, half), SARAH)).toEqual(['stakes left', 'room used 19', 'call left'])
      const later = [played({ entryId: SARAH, chip: 'stakes', matchweek: 21 })]
      expect(marks(card(later), SARAH)).toEqual(LEFT)
    })
  })

  it('stays on the matchweek being played until it is over', () => {
    const c = card([played({ entryId: SARAH, chip: 'stakes', matchweek: 20 })], {
      inPlayMatchweek: 20, openMatchweek: 21, mine: [{ matchweek: 20, opponentId: SARAH, shown: true }],
    })
    expect(c!.rows[0]).toMatchObject({ entryId: SARAH, thisWeek: true })
    expect(marks(c, SARAH)).toEqual(['stakes active 20', 'room left', 'call left'])
  })

  it('shows it to somebody with no duel this week, once it is being played', () => {
    const c = card([played({ entryId: SARAH, chip: 'stakes', matchweek: 20 })], { inPlayMatchweek: 20, openMatchweek: 21, mine: [] })
    expect(marks(c, SARAH)).toEqual(['stakes active 20', 'room left', 'call left'])
    expect(c!.rows.some((r) => r.thisWeek)).toBe(false)
  })

  it('a matchweek waiting on a postponed match is a used chip, whichever walk-out was watched last', () => {
    const c = card([played({ entryId: LEO, chip: 'stakes', matchweek: 20 })], {
      openMatchweek: 21, waitingMatchweeks: [20],
      mine: [{ matchweek: 20, opponentId: SARAH, shown: false }, { matchweek: 21, opponentId: MIA, shown: true }],
    })
    expect(marks(c, LEO)).toEqual(['stakes used 20', 'room left', 'call left'])
  })

  it('is not on the page without chips, before they start, after the season, or alone', () => {
    expect(card([], {}, { startsAt: null })).toBeNull()
    expect(card([], {}, { startsAt: 21 })).toBeNull()
    expect(card([], {}, { startsAt: 20 })).not.toBeNull()
    expect(card([], { openMatchweek: null })).toBeNull()
    expect(card([], { players: [] })).toBeNull()
  })

  it('reads each chip aloud', () => {
    expect(chipMarkLabel({ chip: 'stakes', state: 'left', matchweek: null })).toBe('Double Stakes, left')
    expect(chipMarkLabel({ chip: 'room', state: 'used', matchweek: 21 })).toBe('Take the Room, used in Matchweek 21')
    expect(chipMarkLabel({ chip: 'call', state: 'active', matchweek: 24 })).toBe('The Call-Out, active')
  })
})

describe('Your chips', () => {
  it('three left, all ready', () => {
    const c = chipCard(base({ matchweek: 20 }))!
    expect(c.meta).toBe('3 left · to MW38')
    expect(c.warn).toBe(false)
    expect(c.tiles.map((x) => x.chip)).toEqual(['stakes', 'room', 'call'])
    expect(c.tiles.map((x) => x.state)).toEqual(['ready', 'ready', 'ready'])
    expect(c.tiles.every((x) => x.why === null)).toBe(true)
  })

  it('one active: the other two wait for the next matchweek', () => {
    const c = chipCard(base({ matchweek: 20, active: 'stakes' }))!
    expect(c.meta).toBe('2 left · to MW38')
    expect(c.tiles.map((x) => x.state)).toEqual(['active', 'idle', 'idle'])
    expect(c.tiles[0].why).toEqual({ label: 'Active this matchweek' })
    expect(c.tiles[1].why).toEqual({ label: 'One chip per matchweek', value: 'Double Stakes is active' })
  })

  it('names the match on an active Call-Out', () => {
    expect(chipCard(base({ active: 'call' }))!.tiles[2].why).toEqual({ label: 'Active this matchweek', value: 'EVE v AST' })
  })

  it('last week’s chip, still undecided, does not use up this week', () => {
    const c = chipCard(base({ matchweek: 21, activeIn: { stakes: 20 } }))!
    expect(c.meta).toBe('2 left · to MW38')
    expect(c.tiles.map((x) => x.state)).toEqual(['used', 'ready', 'ready'])
    expect(c.tiles[0].why).toEqual({ label: 'Used in Matchweek 20' })
  })

  it('halves', () => {
    expect(chipCard(base({ matchweek: 19 }))!.meta).toBe('3 left · last week')
    expect(chipCard(base({ matchweek: 19 }))!.warn).toBe(true)
    expect(chipCard(base({ matchweek: 38 }))!.meta).toBe('3 left · last week')
    expect(chipCard(base({ matchweek: 17, last: 34 }))!.meta).toBe('3 left · last week')
    expect(chipCard(base({ matchweek: 18, last: 34 }))!.meta).toBe('3 left · to MW34')
    expect(chipCard(base({ matchweek: 5 }))!.meta).toBe('3 left · to MW19')
  })

  it('a chip used in the first half is there again in the second', () => {
    expect(chipCard(base({ matchweek: 27, used: { stakes: { mw: 4, result: 'won', points: 1000 } } }))!.tiles[0].state).toBe('ready')
  })

  it('a used chip says what it did', () => {
    const c = chipCard(base({ matchweek: 27, used: { stakes: { mw: 22, result: 'won', points: 1000 }, room: { mw: 25, result: 'lost', points: 0 } } }))!
    expect(c.meta).toBe('1 left · to MW38')
    expect(c.tiles[0]).toEqual({ chip: 'stakes', state: 'used', why: { label: 'Used in Matchweek 22', value: 'Won, +1,000' } })
    expect(c.tiles[1].why).toEqual({ label: 'Used in Matchweek 25', value: 'Lost, +0' })
    expect(chipCard(base({ matchweek: 27, used: { stakes: { mw: 22, result: 'tied', points: 0 } } }))!.tiles[0].why)
      .toEqual({ label: 'Used in Matchweek 22', value: 'Drew, +0' })
  })

  it('a chip that came back can be used again, and only your own count', () => {
    const c = chipCard(base({ more: [
      played({ chip: 'stakes', matchweek: 20, returned: 'match_moved' }),
      played({ chip: 'room', matchweek: 20, entryId: SARAH }),
    ] }))!
    expect(c.meta).toBe('3 left · to MW38')
    expect(c.tiles.map((x) => x.state)).toEqual(['ready', 'ready', 'ready'])
  })

  it('not started, hidden, no opponent, small pool, off, closed', () => {
    const why = (o: Base, i = 0) => chipCard(base(o))!.tiles[i].why
    expect(chipCard(base({ startsAt: 21, matchweek: 20 }))!.meta).toBe('Start at Matchweek 21')
    expect(why({ startsAt: 21, matchweek: 20 })).toEqual({ label: 'Start at Matchweek 21' })
    expect(why({ duel: null })).toEqual({ label: 'Your opponent is still hidden' })
    expect(why({ met: false })).toEqual({ label: 'Your opponent is still hidden' })
    expect(why({ opponentId: null })).toEqual({ label: 'No opponent this week' })
    expect(why({ members: 3 }, 0)).toBeNull()
    expect(why({ members: 3 }, 1)).toEqual({ label: 'Needs four members' })
    expect(chipCard(base({ startsAt: null }))).toBeNull()
    expect(chipCard(base({ now: LOCK - 1 }))).not.toBeNull()
    expect(chipCard(base({ now: LOCK }))).toBeNull()
    expect(chipCard(base({ now: LOCK + 1 }))).toBeNull()
  })

  it('an opponent you have not met is not given away as nobody', () => {
    // A bye is news too: before the walk-out, both read the same.
    expect(chipCard(base({ met: false, opponentId: null }))!.tiles[0].why).toEqual({ label: 'Your opponent is still hidden' })
  })

  it('a used chip still says so while the next opponent is hidden', () => {
    const c = chipCard(base({ duel: null, matchweek: 27, used: { stakes: { mw: 22, result: 'won', points: 1000 } } }))!
    expect(c.tiles.map((x) => x.state)).toEqual(['used', 'idle', 'idle'])
  })
})

describe('picks closing', () => {
  const chips = base().chips
  it('is the moment picks lock, and any week but the open one is closed', () => {
    expect(picksClosed(chips, 20, LOCK - 1)).toBe(false)
    expect(picksClosed(chips, 20, LOCK)).toBe(true)
    expect(picksClosed(chips, 19, LOCK - 1)).toBe(true)
    expect(picksClosed({ ...chips, open: null }, 20, LOCK - 1)).toBe(true)
  })
})

describe('who may see a chip', () => {
  it('an unwatched walk-out hides chips even while a recap is pending', () => {
    expect(chipsVisible({ duelId: 'd2', settled: false, inPlay: false, revealSeenDuel: 'd1' })).toBe(false)
    expect(chipsVisible({ duelId: 'd2', settled: false, inPlay: false, revealSeenDuel: null })).toBe(false)
    expect(chipsVisible({ duelId: 'd2', settled: false, inPlay: false, revealSeenDuel: 'd2' })).toBe(true)
    expect(chipsVisible({ duelId: 'd2', settled: false, inPlay: true, revealSeenDuel: 'd1' })).toBe(true)
    expect(chipsVisible({ duelId: 'd2', settled: true, inPlay: false, revealSeenDuel: 'd1' })).toBe(true)
  })
})

const on = (...list: PlayedChip[]) => ({
  chips: { ...base().chips, played: list } as PoolChips,
  duelId: 'd20', youEntry: YOU, themEntry: SARAH, themName: 'Sarah',
})
const theirs = (over: Partial<PlayedChip>) => played({ entryId: SARAH, ...over })
const call = { chip: 'call' as const, fixture: 194, fixtureLabel: 'EVE v AST' }

describe('who played what', () => {
  it('only the opponent’s before picks close, both once they have', () => {
    const both = on(theirs({}), played(call))
    expect(playedLines({ ...both, closed: false })).toEqual([{ who: 'Sarah', chip: 'stakes', value: '1,000 or 0' }])
    expect(playedLines({ ...both, closed: true })).toEqual([
      { who: 'You', chip: 'call', value: 'EVE v AST' },
      { who: 'Sarah', chip: 'stakes', value: '1,000 or 0' },
    ])
  })
  it('Take the Room has nothing to add', () => {
    expect(playedLines({ ...on(theirs({ chip: 'room' })), closed: false })).toEqual([{ who: 'Sarah', chip: 'room', value: null }])
  })
  it('a chip that came back says so once picks have closed, unless another was played instead', () => {
    const back = theirs({ ...call, returned: 'match_moved' })
    expect(playedLines({ ...on(back), closed: false })).toEqual([])
    expect(playedLines({ ...on(back), closed: true })).toEqual([{ who: 'Sarah', chip: 'call', value: 'Came back' }])
    expect(playedLines({ ...on(back, theirs({ chip: 'room' })), closed: true })).toEqual([{ who: 'Sarah', chip: 'room', value: null }])
  })
  it('leaves other duels alone', () => {
    expect(playedLines({ ...on(theirs({ duelId: 'd21' })), closed: true })).toEqual([])
  })
})

describe('what each chip did', () => {
  const done = (over: Partial<PlayedChip>) => chipResults(on(played(over)))
  it('Double Stakes', () => {
    expect(done({ effect: 1000 })).toEqual([{ chip: 'stakes', label: 'Your Double Stakes', value: '1,000' }])
    expect(done({ effect: 0 })[0].value).toBe('0')
    expect(chipResults(on(theirs({ effect: 0 })))[0].label).toBe('Sarah’s Double Stakes')
  })
  it('The Call-Out', () => {
    expect(chipResults(on(theirs({ ...call, effect: 0 })))).toEqual([{ chip: 'call', label: 'Sarah’s Call-Out, EVE v AST', value: 'No change' }])
    expect(chipResults(on(theirs({ ...call, effect: 100, effectEntryId: YOU })))[0].value).toBe('+100 to you')
    expect(done({ ...call, effect: 100, effectEntryId: SARAH })).toEqual([{ chip: 'call', label: 'Your Call-Out, EVE v AST', value: '+100 to Sarah' }])
  })
  it('Take the Room', () => {
    expect(done({ chip: 'room', effect: 250 })).toEqual([{ chip: 'room', label: 'You took the room', value: '250' }])
    expect(chipResults(on(theirs({ chip: 'room', effect: 250 })))[0].label).toBe('Sarah took the room')
  })
  it('one that came back', () => {
    expect(done({ returned: 'opponent_no_picks' })).toEqual([{ chip: 'stakes', label: 'Your Double Stakes', value: 'Came back' }])
  })
  it('yours first, and nothing for one that has not settled', () => {
    expect(chipResults(on(theirs({ effect: 0 }), played({ chip: 'room', effect: 250 }))).map((r) => r.label))
      .toEqual(['You took the room', 'Sarah’s Double Stakes'])
    expect(done({})).toEqual([])
  })
})

describe('a called match still to play can swing double', () => {
  const LEFT = 194
  const row = (number: number, scored: boolean, mine = 0, theirsPts = 0) =>
    ({ number, scored, mine, theirs: theirsPts } as SheetRow)
  const oneLeft = [row(191, true, 100, 0), row(192, true, 100, 100), row(LEFT, false)]
  it('so a lead that was safe is not', () => {
    expect(duelVerdict(oneLeft, 350, 200)).toMatchObject({ safe: true })
    expect(duelVerdict(oneLeft, 350, 200, { called: [LEFT], room: false })).toMatchObject({ safe: false, deciders: 1 })
    expect(duelVerdict(oneLeft, 450, 200, { called: [LEFT], room: false })).toMatchObject({ safe: true })
  })
  it('one already played cannot swing again', () => {
    expect(duelVerdict(oneLeft, 350, 200, { called: [191], room: false })).toMatchObject({ safe: true })
  })
  it('nothing is said when somebody took the room', () => {
    expect(duelVerdict(oneLeft, 350, 200, { called: [], room: true })).toBeNull()
  })
})

describe('activating a chip', () => {
  const duel = (list: PlayedChip[]) => ({
    chips: { ...base().chips, played: list }, duelId: 'd20', youEntry: YOU, themEntry: SARAH, themName: 'Sarah',
  })

  it('the button names what it is about to do', () => {
    expect(chipButton('stakes', { locked: false, match: null })).toEqual({ label: 'Activate Double Stakes', ready: true })
    expect(chipButton('room', { locked: false, match: null })).toEqual({ label: 'Activate Take the Room', ready: true })
  })

  it('The Call-Out waits for a match', () => {
    expect(chipButton('call', { locked: false, match: null })).toEqual({ label: 'Choose a match', ready: false })
    expect(chipButton('call', { locked: false, match: 'EVE v AST' })).toEqual({ label: 'Activate on EVE v AST', ready: true })
  })

  it('nothing can be activated once picks lock', () => {
    expect(chipButton('stakes', { locked: true, match: null })).toEqual({ label: 'Activate Double Stakes', ready: false })
    expect(chipButton('call', { locked: true, match: 'EVE v AST' })).toEqual({ label: 'Activate The Call-Out', ready: false })
  })

  it('the match your opponent called is theirs', () => {
    expect(takenMatch(duel([played({ entryId: SARAH, chip: 'call', fixture: 194 })]))).toEqual({ fixture: 194, by: 'Sarah' })
  })

  it('a call that came back leaves its match free, and so does yours', () => {
    expect(takenMatch(duel([played({ entryId: SARAH, chip: 'call', fixture: 194, returned: 'match_moved' })]))).toBeNull()
    expect(takenMatch(duel([played({ entryId: YOU, chip: 'call', fixture: 194 })]))).toBeNull()
    expect(takenMatch(duel([played({ entryId: SARAH, chip: 'stakes' })]))).toBeNull()
  })

  it('says why it was refused', () => {
    expect(refusalLine('closed', 'Sarah')).toBe('Picks are locked')
    expect(refusalLine('already_played', 'Sarah')).toBe('One chip per matchweek')
    expect(refusalLine('match_taken', 'Sarah')).toBe('Sarah called it')
    expect(refusalLine('needs_four', 'Sarah')).toBe('Needs four members')
    expect(refusalLine('no_opponent', 'Sarah')).toBe('No opponent this week')
    // Postponed since the sheet was opened.
    expect(refusalLine('wrong_match', 'Sarah')).toBe('Choose another match')
  })

  it('offers only the matches the database would accept', () => {
    const of = (status: string | null) => ({ number: 1, status })
    expect(callable([of('scheduled'), of('postponed'), of('cancelled'), of('completed'), of(null)])).toEqual([of('scheduled')])
  })

  it('anything it has no line for is a try again', () => {
    for (const r of ['sealed', 'used_this_half', 'nonsense', undefined]) {
      expect(refusalLine(r, 'Sarah')).toBe('That didn’t work. Try again.')
    }
  })
})

describe('during the matches', () => {
  const duel = (list: PlayedChip[], score: ReturnType<typeof facing> = null) => ({
    chips: { ...base().chips, played: list }, duelId: 'd20', youEntry: YOU, themEntry: SARAH, themName: 'Sarah', score,
  })
  const side = (over: Partial<DuelSideScore>): DuelSideScore => {
    const s = { picks: 300, room: null, call: 0, effect: null, effectEntryId: null, ...over }
    return { ...s, score: (s.room ?? s.picks) + s.call }
  }
  const mine = played({ chip: 'call', fixture: 194, fixtureLabel: 'EVE v AST' })
  const hers = played({ entryId: SARAH, chip: 'call', fixture: 192, fixtureLabel: 'BRI v BOU' })

  it('a called match says who called it', () => {
    const marks = callMarks(duel([mine, hers]))
    expect(marks.get(194)).toBe('You called it out')
    expect(marks.get(192)).toBe('Sarah called it out')
    expect(marks.size).toBe(2)
  })

  it('and what it was worth once it counts', () => {
    const marks = callMarks(duel([mine, hers], {
      you: side({ call: 100, effect: 100, effectEntryId: YOU }),
      them: side({ call: 75, effect: 75, effectEntryId: SARAH }),
    }))
    expect(marks.get(194)).toBe('Your Call-Out +100')
    expect(marks.get(192)).toBe('Sarah’s Call-Out +75')
  })

  // "Your Call-Out +100" on its own reads as a hundred points for you.
  it('says so when the points went to the other one', () => {
    const lost = { you: side({ call: 75, effect: 100, effectEntryId: SARAH }), them: side({ call: 100, effect: 75, effectEntryId: YOU }) }
    const marks = callMarks(duel([mine, hers], lost))
    expect(marks.get(194)).toBe('Your Call-Out +100 to Sarah')
    expect(marks.get(192)).toBe('Sarah’s Call-Out +75 to you')
    const room = callMarks({ ...duel([mine, hers], lost), youName: 'Priya' })
    expect(room.get(194)).toBe('Priya’s Call-Out +100 to Sarah')
    expect(room.get(192)).toBe('Sarah’s Call-Out +75 to Priya')
  })

  it('a match that separated nobody only says who called it', () => {
    const marks = callMarks(duel([mine], { you: side({ effect: 0 }), them: side({}) }))
    expect(marks.get(194)).toBe('You called it out')
  })

  it('in The Room you have a name like everybody else', () => {
    const marks = callMarks({ ...duel([mine], { you: side({ effect: 100, effectEntryId: YOU }), them: side({}) }), youName: 'Priya' })
    expect(marks.get(194)).toBe('Priya’s Call-Out +100')
    expect(callMarks({ ...duel([mine]), youName: 'Priya' }).get(194)).toBe('Priya called it out')
  })

  it('a call that came back marks nothing', () => {
    expect(callMarks(duel([played({ chip: 'call', fixture: 194, returned: 'match_moved' })])).size).toBe(0)
  })

  it('the badge beside a face is the chip still on the duel', () => {
    const { chips } = duel([mine, played({ entryId: SARAH, chip: 'stakes', returned: 'opponent_left' })])
    expect(chipOn(chips, 'd20', YOU)).toBe('call')
    expect(chipOn(chips, 'd20', SARAH)).toBeNull()
    expect(chipOn(chips, 'd21', YOU)).toBeNull()
    expect(chipOn(chips, 'd20', null)).toBeNull()
  })

  it('knows which side took the room', () => {
    expect(tookRoom(duel([played({ entryId: SARAH, chip: 'room' })]))).toEqual({ you: false, them: true })
    expect(tookRoom(duel([mine]))).toEqual({ you: false, them: false })
    expect(tookRoom(duel([played({ chip: 'room', returned: 'match_moved' })]))).toEqual({ you: false, them: false })
  })

  it('a score is turned to face whoever is reading it', () => {
    const a = side({ picks: 100 }), b = side({ picks: 200 })
    expect(facing({ a, b }, true)).toEqual({ you: a, them: b })
    expect(facing({ a, b }, false)).toEqual({ you: b, them: a })
    expect(facing({ a, b: null }, true)).toEqual({ you: a, them: null })
    expect(facing(undefined, true)).toBeNull()
    expect(facing({ a, b: null }, false)).toBeNull()
  })

  it('the lines under the matches add up to the duel score', () => {
    expect(totalLines({ you: side({ picks: 300, call: 100 }), them: side({ picks: 200, room: 250 }) })).toEqual([
      { label: 'Picks', you: '300', them: '200', off: { you: false, them: true } },
      { label: 'The room', you: '—', them: '250' },
      { label: 'The Call-Out', you: '+100', them: '—' },
      { label: 'Duel score', you: '400', them: '250' },
    ])
  })

  it('and are not there until a chip has changed a score', () => {
    expect(totalLines({ you: side({}), them: side({}) })).toEqual([])
    expect(totalLines({ you: side({ room: 250 }), them: null })).toEqual([])
    expect(totalLines(null)).toEqual([])
  })
})

describe('noticing the moment picks lock', () => {
  const AT = '2027-01-09T14:00:00Z', at = Date.parse(AT)
  it('waits for what is left', () => {
    expect(timerTo(AT, at - 5000, at - 5000)).toBe(5000)
  })
  it('counts from the clock, not from when the page last looked: a page left open for days', () => {
    expect(timerTo(AT, at - 3 * 86_400_000, at - 60_000)).toBe(60_000)
  })
  it('looks at once when it passed without being noticed', () => {
    expect(timerTo(AT, at - 86_400_000, at + 1000)).toBe(0)
  })
  it('waits for nothing once it has been noticed, or when there is no lock', () => {
    expect(timerTo(AT, at, at)).toBeNull()
    expect(timerTo(null, at, at)).toBeNull()
  })
  it('never longer than a timer can hold: a longer one fires at once, over and over', () => {
    expect(timerTo(AT, at - 60 * 86_400_000, at - 60 * 86_400_000)).toBe(2 ** 31 - 1)
  })
})

describe('the admin’s switch', () => {
  it('is off until a matchweek has been chosen', () => {
    expect(chipsSwitch({ from: null, locked: false, next: 21 })).toEqual({ on: false, disabled: false, line: 'Off' })
  })
  it('can be undone until the first draw with chips has opened', () => {
    expect(chipsSwitch({ from: 21, locked: false, next: 21 })).toEqual({ on: true, disabled: false, line: 'Start at Matchweek 21' })
    expect(chipsSwitch({ from: 18, locked: true, next: 22 })).toEqual({ on: true, disabled: true, line: 'On for the season' })
  })
  it('cannot be turned on with no matchweek left to start at', () => {
    expect(chipsSwitch({ from: null, locked: false, next: null })).toEqual({ on: false, disabled: true, line: 'Off' })
  })
  it('can still be undone when the matchweek it starts at is the last', () => {
    expect(chipsSwitch({ from: 38, locked: false, next: null }).disabled).toBe(false)
  })
})

describe('after the switch is pressed', () => {
  const now = { from: 21, locked: false, next: 21 }
  it('turned, and members told', () => {
    expect(chipsTurned({ ok: true, told: true, chips: now })).toBeNull()
  })
  it('turned, but members could not be told: the same press tells them', () => {
    expect(chipsTurned({ ok: true, told: false, chips: now })).toBe('Saved. Members could not be told. Try again.')
  })
  it('too late: the card says so, and there is nothing left to press', () => {
    expect(chipsTurned({ ok: false, chips: { from: 21, locked: true, next: 22 } })).toBeNull()
    expect(chipsTurned({ ok: false, chips: { from: null, locked: false, next: null } })).toBeNull()
  })
  it('anything else can be tried again', () => {
    const again = 'Could not change chips. Try again.'
    expect(chipsTurned({ ok: false, chips: now })).toBe(again)
    expect(chipsTurned({})).toBe(again)
    expect(chipsTurned(null)).toBe(again)
  })
})

describe('when chips can be played, in the rules', () => {
  it('names the real halves of the season', () => {
    expect(chipsRules(1, 38)).toBe('One of each per half of the season: Matchweeks 1 to 19, then 20 to 38. Unused chips don’t carry over.')
    expect(chipsRules(1, 34)).toContain('Matchweeks 1 to 17, then 18 to 34.')
  })
  it('starts where this pool’s chips start', () => {
    expect(chipsRules(5, 38)).toContain('Matchweeks 5 to 19, then 20 to 38.')
    expect(chipsRules(19, 38)).toContain('Matchweek 19, then 20 to 38.')
  })
  it('promises one set, not two, when they start in the second half', () => {
    expect(chipsRules(21, 38)).toBe('One of each for Matchweeks 21 to 38.')
    expect(chipsRules(38, 38)).toBe('One of each for Matchweek 38.')
  })
})
