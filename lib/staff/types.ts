// What the staff portal's calls return. Shared by the server reads and the screens.
import type { AvatarPerson } from '@/components/ui/Avatar'

export type Me = { name: string; email: string; role: 'support' | 'super_admin' }

export type SignInAnswer = {
  step: 'email' | 'code' | 'authenticator' | 'enrol' | 'in'
  error?: 'work_email' | 'wrong_code' | 'not_staff'
  /** Setting up an authenticator: the picture to scan, and the key to type instead. */
  qr?: string
  secret?: string
}

export type Mode = { predictionMode: string; leagueMode: string | null }

export type PersonLite = { id: string; name: string; username: string; email: string; avatar: AvatarPerson; pools: string[] }
export type PoolLite = {
  id: string
  name: string
  code: string
  competition: string
  mode: Mode
  members: number
  state: 'open' | 'finished' | 'upcoming' | 'archived'
}

export type SearchResult = { pools: PoolLite[]; poolTotal: number; people: PersonLite[]; peopleTotal: number }

export type LogRow = {
  key: string
  at: string
  who: 'staff' | 'admin' | 'member'
  by: string | null
  text: string
  why: string | null
  person: { id: string; name: string } | null
  pool: { id: string; name: string } | null
  entryId: string | null
}
export type LogPage = { rows: LogRow[]; next: string | null }

export type Ref = { id: string; name: string }
/** Something reported: a Banter message, or a pool's public page. */
export type Report = {
  key: string
  kind: 'message' | 'page'
  /** The report for a message, the pool for a page: what the decision is made on. */
  id: string
  at: string
  text: string
  /** A reported photo: a link that lasts five minutes, or 'gone'. */
  picture: string | null
  about: Ref | null
  /** Nobody, when a visitor reported it without signing in. */
  from: Ref | null
  reports: number
  reasons: string[]
  details: string[]
  pool: Ref | null
  now: 'up' | 'gone' | 'fine'
}
export type ReportPage = { rows: Report[]; next: string | null }
export type Waiting = { waiting: number; oldest: string | null }

export type HomeData = { recent: Array<{ person: PersonLite } | { pool: PoolLite }>; lately: LogRow[] }

/** Where an entry stands. Last Man Standing has no places. */
export type Place =
  | { kind: 'place'; rank: number; of: number }
  | { kind: 'lms'; state: 'in' | 'out' | 'next'; matchweek: number | null; roundsWon: number }
  | null

/** Picks for the week that's open: how many, never which. */
export type PicksNow = { label: string; made: number; total: number; closes: string | null; owed: boolean } | null

export type EntryLite = {
  entryId: string
  entryName: string | null
  place: Place
  points: number | null
}
export type PersonPool = { pool: PoolLite; runs: boolean; /** Its admin on record, who has to hand it over before they can go. */ owner: boolean; joined: string; entries: EntryLite[]; picks: PicksNow; /** The entry `picks` counts. */ picksEntryId: string | null }

export type Note = { at: string; by: string; body: string }

export type PersonData = {
  person: PersonLite
  joined: string
  /** Only when it isn't the address on their profile. */
  signInEmail: string | null
  signsInWith: string[]
  lastSeen: { at: string; on: string | null } | null
  phones: number
  termsAgreed: string | null
  crews: string[]
  pools: PersonPool[]
  flagged: boolean
  notes: Note[]
}

export type MessageRow = { key: string; at: string; what: string; as: 'Email' | 'Notification'; result: 'delivered' | 'sent' | 'failed' | 'phone_gone' }
export type MessagePage = { rows: MessageRow[]; next: string | null }

export type PickTone = 'exact' | 'good' | 'miss' | 'none'
export type PickRow = {
  key: string
  match: string
  /** The pick; or "In" / "Missing" until the deadline. */
  pick: string
  score: string
  result: { label: string; tone: PickTone } | null
  points: number | null
}

export type EntryData = {
  person: PersonLite
  pool: PoolLite
  runs: boolean
  entryId: string
  entryName: string | null
  others: Array<{ entryId: string; entryName: string }>
  retired: boolean
  place: Place
  points: { total: number; matches: number; bonus: number; adjusted: number; duels: number | null }
  picks: PicksNow
  adjustments: Array<{ at: string; amount: number; reason: string; by: string | null }>
  weeks: Array<{ key: string; label: string }>
  week: string | null
  /** False: before the deadline, so the picks are hidden from staff too. */
  shown: boolean
  /** What the rows are, for the table's headings. */
  rowsAre: 'matches' | 'rounds' | 'table' | 'knockout'
  rows: PickRow[]
  bonuses: Array<{ label: string; count: number; points: number }>
}

export type MemberRow = {
  key: string
  person: PersonLite
  entryId: string | null
  entryName: string | null
  runs: boolean
  /** It's their pool: the one it's handed over from. */
  owner: boolean
  picks: { made: number; total: number } | null
  points: number | null
  place: Place
}
export type MemberPage = { rows: MemberRow[]; total: number; page: number; week: string | null }

export type PoolData = {
  pool: PoolLite
  created: string
  runBy: PersonLite | null
  memberLimit: number | null
  seenThisWeek: number
  picks: { label: string; done: number; of: number; closes: string | null } | null
  joining: boolean
  isPrivate: boolean
  tier: string | null
  crew: string | null
  season: string | null
  startsFrom: number | null
  scoring: { label: string; value: string } | null
  top: MemberPage
  /** Reports waiting on this pool. */
  reports: Waiting
  notes: Note[]
}

export type PoolDesign = {
  name: string | null
  emoji: string | null
  logo: string | null
  color: string | null
  accent: string | null
  page: 'on' | 'off' | 'taken_down'
  address: string | null
  changed: { at: string; by: string | null } | null
}

export type DesignEditor = {
  /** The pool's design columns, as the editor reads them. */
  design: Record<string, unknown>
  name: string
  description: string | null
  members: number
  archived: boolean
  mode: Mode
  league: number | null
}

export type Message = { title: string; body: string; link: { label: string; path: string } | null }
export type StaffBanner = Message & { id: string; tone: 'news' | 'problem'; from: string; until: string }
export type BroadcastData = {
  showing: StaffBanner | null
  /** Booked, soonest first. */
  next: StaffBanner[]
  /** Who an email would go to: every member, less whoever turned News off. */
  everyone: number
  /** Who an important notice would go to: every member. */
  members: number
  /** Who a notification would go to: members who switched News on in the app, and have a phone. */
  phones: number
}
/** A message that has gone out. `at` is when it was sent, or when its banner first showed. */
export type SentMessage = {
  id: string
  at: string
  when: string
  title: string
  banner: { showing: boolean; seen: number; closed: number } | null
  /** `sent: false`: nobody can say whether it went. Numbers are null when Resend didn't answer. */
  email: { sent: boolean; to: number; delivered: number | null; opened: number | null } | null
  /** `sent: false`: it stopped part-way. `phones`: how many took it. */
  push: { sent: boolean; to: number; phones: number | null } | null
}
export type SentPage = { rows: SentMessage[]; next: string | null }

export type TeamMember = { id: string; name: string; email: string; role: Me['role']; active: boolean; /** The last thing they did here. */ last: string | null; me: boolean }
