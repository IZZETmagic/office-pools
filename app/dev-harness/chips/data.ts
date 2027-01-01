// Made-up members, real Matchweek 20 fixtures. Every score below is worked out from the picks, so the screens add up.
// Brought over from the approved mockup (drafts/2026-12-30_showdown_chips_art/mockup.patch).
import type { AvatarPerson } from '@/components/ui/Avatar'
import type { DuelScore, DuelSideScore, PlayedChip } from '@/lib/league/duelChips'
import type { DuelRow } from '@/lib/league/duels'

type O = 'home' | 'draw' | 'away'
const c = (n: number) => `https://media.api-sports.io/football/teams/${n}.png`
const RAW: Array<[number, string, string, string, number, string, string, number, O, [number, number]]> = [
  [191, '2027-01-05T19:30:00Z', 'Arsenal', 'ARS', 42, 'Brentford', 'BRE', 55, 'home', [2, 0]],
  [192, '2027-01-05T19:30:00Z', 'Brighton', 'BRI', 51, 'Bournemouth', 'BOU', 35, 'draw', [1, 1]],
  [194, '2027-01-05T19:30:00Z', 'Everton', 'EVE', 45, 'Aston Villa', 'AST', 66, 'away', [1, 2]],
  [199, '2027-01-05T19:30:00Z', 'Nottingham Forest', 'NOT', 65, 'Hull City', 'HUL', 64, 'home', [3, 1]],
  [200, '2027-01-05T20:15:00Z', 'Sunderland', 'SUN', 746, 'Liverpool', 'LIV', 40, 'away', [0, 1]],
  [193, '2027-01-06T19:30:00Z', 'Crystal Palace', 'CRY', 52, 'Chelsea', 'CHE', 49, 'draw', [1, 1]],
  [195, '2027-01-06T19:30:00Z', 'Fulham', 'FUL', 36, 'Tottenham', 'TOT', 47, 'home', [2, 1]],
  [196, '2027-01-06T19:30:00Z', 'Ipswich', 'IPS', 57, 'Coventry', 'COV', 1346, 'away', [0, 1]],
  [197, '2027-01-06T20:15:00Z', 'Leeds', 'LEE', 63, 'Manchester City', 'MCI', 50, 'draw', [1, 1]],
  [198, '2027-01-07T20:00:00Z', 'Manchester United', 'MUN', 33, 'Newcastle', 'NEW', 34, 'home', [1, 0]],
]

const RAW19: Array<[number, string, string, string, number, string, string, number, O, [number, number]]> = [
  [186, '2027-01-01T20:00:00Z', 'Leeds', 'LEE', 63, 'Everton', 'EVE', 45, 'home', [0, 0]],
  [184, '2027-01-02T12:30:00Z', 'Brighton', 'BRI', 51, 'Manchester United', 'MUN', 33, 'home', [0, 0]],
  [181, '2027-01-02T15:00:00Z', 'Arsenal', 'ARS', 42, 'Ipswich', 'IPS', 57, 'home', [0, 0]],
  [183, '2027-01-02T15:00:00Z', 'Brentford', 'BRE', 55, 'Crystal Palace', 'CRY', 52, 'home', [0, 0]],
  [187, '2027-01-02T15:00:00Z', 'Liverpool', 'LIV', 40, 'Coventry', 'COV', 1346, 'home', [0, 0]],
  [189, '2027-01-02T15:00:00Z', 'Nottingham Forest', 'NOT', 65, 'Fulham', 'FUL', 36, 'home', [0, 0]],
  [190, '2027-01-02T15:00:00Z', 'Sunderland', 'SUN', 746, 'Hull City', 'HUL', 64, 'home', [0, 0]],
  [182, '2027-01-02T17:30:00Z', 'Bournemouth', 'BOU', 35, 'Aston Villa', 'AST', 66, 'home', [0, 0]],
  [185, '2027-01-03T14:00:00Z', 'Chelsea', 'CHE', 49, 'Newcastle', 'NEW', 34, 'home', [0, 0]],
  [188, '2027-01-03T16:30:00Z', 'Manchester City', 'MCI', 50, 'Tottenham', 'TOT', 47, 'home', [0, 0]],
]
const RAW21: Array<[number, string, string, string, number, string, string, number, O, [number, number]]> = [
  [201, '2027-01-16T15:00:00Z', 'Aston Villa', 'AST', 66, 'Manchester United', 'MUN', 33, 'home', [0, 0]],
  [202, '2027-01-16T15:00:00Z', 'Bournemouth', 'BOU', 35, 'Ipswich', 'IPS', 57, 'home', [0, 0]],
  [203, '2027-01-16T15:00:00Z', 'Brentford', 'BRE', 55, 'Brighton', 'BRI', 51, 'home', [0, 0]],
  [204, '2027-01-16T15:00:00Z', 'Chelsea', 'CHE', 49, 'Sunderland', 'SUN', 746, 'home', [0, 0]],
  [205, '2027-01-16T15:00:00Z', 'Coventry', 'COV', 1346, 'Everton', 'EVE', 45, 'home', [0, 0]],
  [206, '2027-01-16T15:00:00Z', 'Hull City', 'HUL', 64, 'Arsenal', 'ARS', 42, 'home', [0, 0]],
  [207, '2027-01-16T15:00:00Z', 'Liverpool', 'LIV', 40, 'Crystal Palace', 'CRY', 52, 'home', [0, 0]],
  [208, '2027-01-16T15:00:00Z', 'Manchester City', 'MCI', 50, 'Nottingham Forest', 'NOT', 65, 'home', [0, 0]],
  [209, '2027-01-16T15:00:00Z', 'Newcastle', 'NEW', 34, 'Fulham', 'FUL', 36, 'home', [0, 0]],
  [210, '2027-01-16T15:00:00Z', 'Tottenham', 'TOT', 47, 'Leeds', 'LEE', 63, 'home', [0, 0]],
]

/** `played` = how many of the ten are finished; `live` = the next one is being played. */
export function fixtures(played: number, live = false, mw = 20) {
  return (mw === 19 ? RAW19 : mw === 21 ? RAW21 : RAW).map(([n, at, h, ha, hc, a, aa, ac, , sc], i) => {
    const done = i < played
    const on = live && i === played
    return {
      id: `f${n}`, number: n, homeName: h, awayName: a, homeAbbr: ha, awayAbbr: aa, homeCrest: c(hc), awayCrest: c(ac),
      homeScore: done || on ? sc[0] : null, awayScore: done || on ? sc[1] : null,
      kickoffAt: at, isCompleted: done, status: done ? 'completed' : on ? 'live' : 'scheduled',
      liveMinute: on ? 67 : null, livePeriod: on ? '2H' : null, liveAdded: null,
    }
  })
}

const H: O = 'home', D: O = 'draw', A: O = 'away'
export const PICKS: Record<string, O[]> = {
  you:    [H, H, A, H, A, H, D, H, A, H],
  them:   [H, D, H, H, H, A, H, H, A, D],
  mia:    [H, H, H, D, A, A, H, H, A, H],
  tommy:  [H, A, H, H, A, D, A, H, A, D],
  elena:  [H, D, D, H, H, A, H, H, A, H],
  quark:  [A, D, A, D, A, A, D, H, H, A],
  joe:    [H, D, A, H, A, H, H, A, A, H],
  ade:    [D, H, D, H, H, A, A, H, D, H],
}
export type Picks = Record<string, O[]>
/** Each journey has its own picks, so its scores follow from the first screen to the last. */
export const STORY: Record<'stakes' | 'room' | 'call' | 'answer' | 'back', Picks> = {
  stakes: PICKS,
  room: { ...PICKS, you: [A, H, A, D, A, H, D, H, A, A], them: [H, D, H, H, H, A, D, H, A, D] },
  call: { ...PICKS, them: [H, D, H, H, H, D, H, H, A, D] },
  answer: PICKS,
  back: { ...PICKS, them: [] },
}
export function perFixture(played: number, picks: Picks = PICKS) {
  return new Map(Object.entries(picks).map(([e, p]) => [e, new Map(RAW.slice(0, played).map((r, i) => [r[0], p[i] === r[8] ? 100 : 0]))]))
}
export function scores(played: number, picks: Picks = PICKS) {
  return new Map([...perFixture(played, picks)].map(([e, m]) => [e, [...m.values()].reduce((x, y) => x + y, 0)]))
}
export function median(played: number, picks: Picks = PICKS) {
  const s = [...scores(played, picks).values()].sort((a, b) => a - b)
  return Math.round((s[3] + s[4]) / 2)
}

export const PEOPLE = new Map<string, AvatarPerson & { avatar_build?: unknown }>([
  ['you', { user_id: 'b95acab7-1e48-418e-8a77-2c084c30db94', full_name: 'Priya Nair', username: 'Priya', avatar_colour: 'blush', avatar_build: {
    base: 'base-neck-140', eyes: null, hair: 'm04-crop', skin: '#9B612B', mouth: null, shirt: '#111827', garment: 'g06-fairisle', glasses: 'g01-round',
    earrings: 'e03-drop', eyeColour: '#5B3A1E', expression: 'excited', facialHair: null, hairColour: '#8E8E93', frameColour: '#D4A857', metalColour: '#D4A017', mouthColour: '#D08A82' } }],
  ['them', { user_id: '047b7f8a-be8a-4555-b632-d34e01845532', full_name: 'Sarah Chen', username: 'Sarah C', avatar_colour: 'jade', avatar_build: {
    base: 'base-neck-140', eyes: null, hair: 'm14-longhair', skin: '#B7793A', mouth: null, shirt: '#C2410C', garment: 'g06-fairisle', glasses: null, earrings: null,
    eyeColour: '#3E2612', expression: 'x-happy', facialHair: null, hairColour: '#A9713B', mouthColour: '#A85E58' } }],
  ['mia', { user_id: 'u-mia', full_name: 'Mia Thompson', username: 'Mia T' }],
  ['tommy', { user_id: 'u-tommy', full_name: 'Tommy Ortiz', username: 'Tommy O' }],
  ['elena', { user_id: 'u-elena', full_name: 'Elena Rossi', username: 'Elena Rossi', avatar_colour: 'teal' }],
  ['quark', { user_id: 'u-qq', full_name: 'Quantum Quark', username: 'Quantum Quark' }],
  ['joe', { user_id: 'u-joe', full_name: 'Joe Danton', username: 'Joe D' }],
  ['ade', { user_id: 'u-ade', full_name: 'Ade Price', username: 'Ade P' }],
])
export const NAMES = new Map([['you', 'Priya'], ['them', 'Sarah'], ['mia', 'Mia T'], ['tommy', 'Tommy O'], ['elena', 'Elena Rossi'], ['quark', 'Quantum Quark'], ['joe', 'Joe D'], ['ade', 'Ade P']])

export const done = (id: string, mw: number, a: string, b: string | null, sa: number, sb: number | null, day: string): DuelRow => ({
  duel_id: id, matchweek_number: mw, entry_a: a, entry_b: b, accuracy_a: b ? sa : null, accuracy_b: sb,
  points_a: b === null ? 250 : sa > sb! ? 500 : sa === sb ? 250 : 0, points_b: b === null ? null : sb! > sa ? 500 : sa === sb ? 250 : 0, result: b === null ? 'none' : sa > sb! ? 'a' : sa === sb ? 'draw' : 'b', settled_at: `${day}T22:30:00Z`,
})
/** Your season before this week: 19 duels would be noise, so the last seven. */
export const HISTORY: DuelRow[] = [
  done('h13', 13, 'you', 'joe', 300, 200, '2026-11-29'), done('h14', 14, 'ade', 'you', 300, 300, '2026-12-06'),
  done('h15', 15, 'you', 'quark', 400, 200, '2026-12-13'), done('h16', 16, 'them', 'you', 400, 200, '2026-12-18'),
  done('h17', 17, 'you', 'mia', 300, 100, '2026-12-22'), done('h18', 18, 'elena', 'you', 300, 200, '2026-12-28'),
  done('h19', 19, 'you', 'tommy', 400, 300, '2027-01-02'),
]
export function week(mw: number, bye = false, opp = 'them'): DuelRow[] {
  const open = (id: string, a: string, b: string | null): DuelRow => ({ duel_id: id, matchweek_number: mw, entry_a: a, entry_b: b, accuracy_a: null, accuracy_b: null, points_a: null, points_b: null, result: null, settled_at: null })
  if (opp !== 'them') { const rest = ['them', 'mia', 'tommy', 'elena', 'quark', 'joe', 'ade'].filter((x) => x !== opp); return [open('d1', 'you', opp), open('d2', rest[0], rest[1]), open('d3', rest[2], rest[3]), open('d4', rest[4], rest[5])] }
  return bye
    ? [open('d1', 'you', null), open('d2', 'mia', 'tommy'), open('d3', 'elena', 'quark'), open('d4', 'joe', 'ade')]
    : [open('d1', 'you', 'them'), open('d2', 'mia', 'tommy'), open('d3', 'elena', 'quark'), open('d4', 'joe', 'ade')]
}
export const SERIES = [[12, 200, 250], [13, 300, 250], [14, 300, 300], [15, 400, 250], [16, 200, 300], [17, 300, 200], [18, 200, 250], [19, 400, 300]]
  .map(([m, y, r]) => ({ matchweek_number: m, your_points: y, median_points: r }))
export const DUEL_PTS = new Map([['you', 5250], ['them', 5500], ['mia', 4000], ['tommy', 4250], ['elena', 5000], ['quark', 3750], ['joe', 4750], ['ade', 4500]])
export const TOTALS = new Map([
  ['you', { totalPoints: 5100, rank: 3, duelPoints: 5250, correct: 51 }], ['them', { totalPoints: 5300, rank: 1, duelPoints: 5500, correct: 53 }],
  ['mia', { totalPoints: 4600, rank: 6, duelPoints: 4000, correct: 46 }], ['tommy', { totalPoints: 4700, rank: 5, duelPoints: 4250, correct: 47 }],
  ['elena', { totalPoints: 5200, rank: 2, duelPoints: 5000, correct: 52 }], ['quark', { totalPoints: 4400, rank: 7, duelPoints: 3750, correct: 44 }],
  ['joe', { totalPoints: 4800, rank: 4, duelPoints: 4750, correct: 48 }], ['ade', { totalPoints: 4300, rank: 8, duelPoints: 4500, correct: 43 }],
])
export const FORM = new Map([['you', ['exact', 'miss', 'exact', 'exact', 'miss']], ['them', ['exact', 'exact', 'miss', 'exact', 'exact']]])

/**
 * What the database would say about one matchweek's duels, chips counted: `league_duel_scores`, worked out here
 * because nothing on this page reaches a database. ⚠ The rules live in migration 238; this only has to agree.
 */
export function duelScores(duels: DuelRow[], n: number, picks: Picks, chips: PlayedChip[]): Map<string, DuelScore> {
  const per = perFixture(n, picks), total = scores(n, picks), room = median(n, picks)
  return new Map(duels.filter((d) => d.entry_b !== null).map((d) => {
    const on = chips.filter((c) => c.duelId === d.duel_id && c.returned === null)
    const calls = on.filter((c) => c.chip === 'call').map((c) => {
      const a = per.get(d.entry_a)?.get(c.fixture!), b = per.get(d.entry_b!)?.get(c.fixture!)
      const known = a !== undefined && b !== undefined
      return { by: c.entryId, effect: known ? Math.abs(a - b) && Math.max(a, b) : null, to: !known || a === b ? null : a > b ? d.entry_a : d.entry_b }
    })
    const side = (e: string): DuelSideScore => {
      const mine = calls.find((c) => c.by === e)
      const s = {
        picks: total.get(e) ?? 0, room: on.some((c) => c.entryId === e && c.chip === 'room') ? room : null,
        call: calls.reduce((t, c) => t + (c.to === e ? c.effect ?? 0 : 0), 0),
      }
      return { ...s, score: (s.room ?? s.picks) + s.call, effect: mine?.effect ?? null, effectEntryId: mine?.to ?? null }
    }
    return [d.duel_id, { a: side(d.entry_a), b: side(d.entry_b!) }] as const
  }))
}

/** Four more people, for the scenes where the pool is as big as a real one. Not on the leaderboard yet, so they come last. */
const MORE: [string, string, string][] = [
  ['nina', 'Nina Keane', 'Nina K'], ['kofi', 'Kofi Adjei', 'Kofi A'], ['lou', 'Lou Bennett', 'Lou B'], ['sam', 'Sam Whitlock', 'Sam W'],
]
export const TWELVE = {
  names: new Map([...NAMES, ...MORE.map(([e, , short]) => [e, short] as const)]),
  people: new Map([...PEOPLE, ...MORE.map(([e, full, short]) => [e, { user_id: `u-${e}`, full_name: full, username: short }] as const)]),
}
