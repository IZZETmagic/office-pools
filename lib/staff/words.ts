import type { Place } from './types'

// Dates, places and counts in words, on the viewer's own clock. Browser only: nothing here is drawn
// on the server.

const DAY = { day: 'numeric', month: 'short' } as const
const day = (d: Date) => d.toLocaleDateString('en-GB', DAY)
const time = (d: Date) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

/** "4 Aug 2026" */
export const dateWords = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { ...DAY, year: 'numeric' })

/** "Today, 08:41" · "18 Dec, 07:00" · "20 Jul 2025" */
export function whenWords(iso: string, now = Date.now()): string {
  const d = new Date(iso)
  const midnight = (t: number) => new Date(t).setHours(0, 0, 0, 0)
  const days = Math.round((midnight(d.getTime()) - midnight(now)) / 86_400_000)
  if (days === 0) return `Today, ${time(d)}`
  if (days === -1) return `Yesterday, ${time(d)}`
  if (days === 1) return `Tomorrow, ${time(d)}`
  return d.getFullYear() === new Date(now).getFullYear() || days > 0 ? `${day(d)}, ${time(d)}` : dateWords(iso)
}

export function ordinal(n: number): string {
  const tens = n % 100
  if (tens >= 11 && tens <= 13) return `${n}th`
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`
}

export function placeWords(p: Place): string {
  if (!p) return '—'
  if (p.kind === 'place') return `${ordinal(p.rank)} of ${p.of.toLocaleString('en-GB')}`
  if (p.state === 'in') return 'Still in'
  if (p.state === 'next') return 'In from the next round'
  return p.matchweek ? `Out in Matchweek ${p.matchweek}` : 'Out'
}

export const numberWords = (n: number) => n.toLocaleString('en-GB')
export const count = (n: number, one: string, many = `${one}s`) => `${numberWords(n)} ${n === 1 ? one : many}`
