import type { PickRow, PickTone } from './types'

// =============================================================
// AN ENTRY'S PICKS, AS STAFF SEE THEM
// =============================================================
// ⭐ STAFF PLAY IN POOLS TOO, so a pick is hidden from them until its deadline, like everybody else's
// (Ryan, 2026-12-28). Before it: "In" or "Missing". These functions are the last thing before the
// browser, and nothing they return before the deadline says what was picked — not the result either:
// "Exact" beside a 2–0 is the pick.
// =============================================================

export type WeekFixture = {
  id: string
  home: string
  away: string
  homeGoals: number | null
  awayGoals: number | null
  /** scheduled | live | completed | postponed | cancelled */
  status: string
}

type Side = 'home' | 'draw' | 'away'

const RESULT: Record<string, { label: string; tone: PickTone }> = {
  exact: { label: 'Exact', tone: 'exact' },
  winner_gd: { label: 'Result and margin', tone: 'good' },
  winner: { label: 'Result', tone: 'good' },
  miss: { label: 'Miss', tone: 'miss' },
}

function scoreOf(f: WeekFixture): string {
  if (f.status === 'postponed') return 'Postponed'
  if (f.status === 'cancelled') return 'Called off'
  if (f.homeGoals == null || f.awayGoals == null) return ''
  return `${f.homeGoals}–${f.awayGoals}`
}

export function weekRows({ shown, fixtures, scores, outcomes, points }: {
  /** Has this week's deadline passed? */
  shown: boolean
  fixtures: WeekFixture[]
  scores: Map<string, { home: number; away: number }>
  outcomes: Map<string, Side>
  points: Map<string, { type: string; points: number }>
}): PickRow[] {
  return fixtures.map((f) => {
    const score = scores.get(f.id)
    const side = outcomes.get(f.id)
    const made = !!score || !!side
    const row = { key: f.id, match: `${f.home} v ${f.away}`, score: scoreOf(f) }
    if (!shown) return { ...row, pick: made ? 'In' : 'Missing', result: null, points: null }
    if (!made) return { ...row, pick: 'No pick', result: null, points: null }
    const got = points.get(f.id)
    return {
      ...row,
      pick: score ? `${score.home}–${score.away}` : side === 'draw' ? 'Draw' : side === 'home' ? f.home : f.away,
      result: got ? RESULT[got.type] ?? null : null,
      points: got ? got.points : null,
    }
  })
}

export function lmsRows({ picks, shownWeek, openWeek, alive }: {
  picks: Array<{ matchweek: number; round: number; club: string; result: string | null }>
  shownWeek: (matchweek: number) => boolean
  openWeek: number | null
  alive: boolean
}): PickRow[] {
  const rows = [...picks].sort((a, b) => b.matchweek - a.matchweek).map((p): PickRow => {
    const shown = shownWeek(p.matchweek)
    return {
      key: `${p.round}:${p.matchweek}`,
      match: `Matchweek ${p.matchweek}`,
      pick: shown ? p.club : 'In',
      score: `Round ${p.round}`,
      result: !shown || !p.result ? null : p.result === 'survived' ? { label: 'Through', tone: 'good' } : { label: 'Out', tone: 'miss' },
      points: null,
    }
  })
  if (openWeek !== null && alive && !picks.some((p) => p.matchweek === openWeek)) {
    // The open week is the newest one
    rows.unshift({ key: `open:${openWeek}`, match: `Matchweek ${openWeek}`, pick: 'Missing', score: '', result: null, points: null })
  }
  return rows
}

export function bracketRows({ shown, picks }: {
  shown: boolean
  picks: Array<{ matchId: string; number: number; picked: string; winner: string | null }>
}): PickRow[] {
  if (!shown) return []
  return [...picks]
    .sort((a, b) => a.number - b.number)
    .map((p) => ({
      key: p.matchId,
      match: `Match ${p.number}`,
      pick: p.picked,
      score: p.winner ?? '',
      result: p.winner === null ? null : p.winner === p.picked ? { label: 'Right', tone: 'good' as const } : { label: 'Miss', tone: 'miss' as const },
      points: null,
    }))
}
