import type { Mode } from './types'

// The Dashboard's periods and sums. Counts only: nothing here can name anybody.

export const PERIODS = [
  { key: '7', label: '7 days' },
  { key: '30', label: '30 days' },
  { key: 'season', label: 'Season' },
  { key: 'all', label: 'Since launch' },
] as const
export type Period = (typeof PERIODS)[number]['key']
export const periodFrom = (raw: string | null): Period => PERIODS.find((p) => p.key === raw)?.key ?? '30'

const DAY = 86_400_000
const LAUNCH = '2026-02-01T00:00:00.000Z'

/** Where a period starts, where the one before it starts (only for days), and how many points its line has. */
export function periodDates(period: Period, now: number): { from: string; before: string | null; parts: number } {
  if (period === 'all') return { from: LAUNCH, before: null, parts: 12 }
  if (period === 'season') {
    const d = new Date(now)
    // Seasons run August to July
    return { from: new Date(Date.UTC(d.getUTCFullYear() - (d.getUTCMonth() < 7 ? 1 : 0), 7, 1)).toISOString(), before: null, parts: 12 }
  }
  const days = Number(period)
  return { from: new Date(now - days * DAY).toISOString(), before: new Date(now - 2 * days * DAY).toISOString(), parts: days === 7 ? 7 : 10 }
}

export type Tile = { n: number; before: number | null; line: number[] }
export type DashboardData = {
  tiles: Record<'playing' | 'people' | 'pools', Tile>
  seen: { web: number; app: number }
  picked: { made: number; of: number }
  start: { signed: number; joined: number; picked: number; week: number; back: number }
  games: Array<Mode & { n: number }>
  admins: { ran: number; seen: number; league: number }
}

/** "+9%", or "+2" while the numbers are too small for a percentage to mean anything. Null: nothing to compare. */
export function change(t: Pick<Tile, 'n' | 'before'>): { words: string; up: boolean } | null {
  if (t.before === null) return null
  const by = t.n - t.before
  if (by === 0) return { words: 'Same', up: true }
  const size = t.before >= 20 ? `${Math.round((Math.abs(by) / t.before) * 100)}%` : String(Math.abs(by))
  return { words: `${by > 0 ? '+' : '−'}${size}`, up: by > 0 }
}

/** Never over 100, and never a made-up number when there's nobody to count. */
export const share = (n: number, of: number) => (of > 0 ? Math.min(100, Math.round((n / of) * 100)) : null)

export function linePoints(line: number[], width = 120, height = 28): string {
  const max = Math.max(...line), min = Math.min(...line)
  const last = Math.max(1, line.length - 1)
  return line.map((v, i) => `${+((i / last) * width).toFixed(1)},${+(max === min ? height / 2 : height - 2 - ((v - min) / (max - min)) * (height - 4)).toFixed(1)}`).join(' ')
}
