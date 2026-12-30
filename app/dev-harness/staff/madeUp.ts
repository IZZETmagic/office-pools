import { Refused, type StaffApi } from '@/components/staff/data'
import { centsFrom, monthOf, type FinanceData } from '@/lib/staff/finance'
import type { DashboardData } from '@/lib/staff/dashboard'
import { readable, type HealthRaw } from '@/lib/staff/health'
import type { BroadcastData, EntryData, HomeData, LogRow, MemberPage, MemberRow, MessageRow, Mode, PersonData, PersonLite, PickRow, PicksNow, Place, PoolData, PoolDesign, PoolLite, Report, SentMessage, TeamMember } from '@/lib/staff/types'

// ⚠ EVERY PERSON, POOL, EMAIL AND NUMBER HERE IS MADE UP. This repository is public.

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString()
const L = (leagueMode: string): Mode => ({ predictionMode: 'league_pickem', leagueMode })

const person = (id: string, name: string, username: string, pools: string[]): PersonLite => ({
  id, name, username, email: `${username}@example.com`, avatar: { user_id: id, full_name: name, username }, pools,
})
const pool = (id: string, name: string, code: string, competition: string, mode: Mode, members: number, state: PoolLite['state'] = 'open'): PoolLite => ({ id, name, code, competition, mode, members, state })

const POOLS = [
  pool('friday', 'Friday Office League', 'FRIDAY26', 'Premier League', L('pickem'), 24),
  pool('sunday', 'Sunday Showdown', 'DUEL88', 'Premier League', L('showdown'), 12),
  pool('last', 'Last One Standing', 'LASTONE', 'La Liga', L('last_man_standing'), 18),
  pool('table', 'Call the Table', 'TABLE27', 'Serie A', L('table'), 9),
  pool('cup', 'The Really Rather Long Named Office World Cup Pool', 'OFFICE26', 'World Cup 2026', { predictionMode: 'full_tournament', leagueMode: null }, 192, 'finished'),
]
const [friday, sunday, last, table, cup] = POOLS
const PEOPLE = [
  person('dana', 'Dana Whitlock', 'danaw', [friday.name, last.name, cup.name, table.name]),
  person('marcus', 'Marcus Oyelaran', 'marcuso', [friday.name, sunday.name]),
  person('priya', 'Priya Raman', 'priya_r', [friday.name]),
  person('tom', 'Tom Fairley', 'tfairley', [friday.name, sunday.name]),
  person('jo', 'Jo Lindqvist-Featherstonehaugh', 'jolindqvistfeather', [friday.name]),
  person('new', 'No name', 'player_9f2c', []),
]
const [dana, marcus, priya, tom, jo] = PEOPLE

const open = (made: number, total = 10, label = 'Matchweek 19'): PicksNow => ({ label, made, total, closes: ago(-58), owed: made < total })
const place = (rank: number, of: number): Place => ({ kind: 'place', rank, of })
const inIt: Place = { kind: 'lms', state: 'in', matchweek: null, roundsWon: 1 }

const log = (key: string, hours: number, who: LogRow['who'], by: string | null, text: string, more: Partial<LogRow> = {}): LogRow => ({ key, at: ago(hours), who, by, text, why: null, person: null, pool: null, entryId: null, ...more })
const ref = (x: { id: string; name: string }) => ({ id: x.id, name: x.name })
const LOG = [
  log('1', 0.5, 'staff', 'Sam Ortiz', 'Opened a person', { person: ref(tom) }),
  log('2', 1, 'staff', 'Alex Reed', 'Signed in'),
  log('3', 30, 'admin', 'Dana Whitlock', 'Changed the pool design', { pool: ref(friday) }),
  log('4', 52, 'admin', 'Dana Whitlock', 'Removed a member', { person: ref(jo), pool: ref(friday) }),
  log('5', 400, 'staff', 'Alex Reed', 'Adjusted points by 50', { person: ref(dana), pool: ref(friday), entryId: 'dana-friday', why: 'Late kick-off change' }),
  log('6', 9000, 'member', 'Marcus Oyelaran', 'Joined the pool', { person: ref(marcus), pool: ref(friday) }),
]

const danaPerson: PersonData = {
  person: dana, joined: '2026-08-04T12:20:00Z', signInEmail: 'dana.w@example.org', signsInWith: ['Email'], lastSeen: { at: ago(0.4), on: 'Website' }, phones: 0,
  termsAgreed: '2026-08-04T12:20:00Z', crews: ['Friday Crew'],
  pools: [
    { pool: friday, runs: true, owner: true, joined: ago(3500), entries: [{ entryId: 'dana-friday', entryName: 'Entry 1', place: place(3, 24), points: 2450 }, { entryId: 'dana-friday-2', entryName: 'The other one', place: place(11, 24), points: 1975 }], picks: open(8), picksEntryId: 'dana-friday' },
    { pool: last, runs: false, owner: false, joined: ago(3000), entries: [{ entryId: 'dana-last', entryName: null, place: inIt, points: null }], picks: open(1, 1), picksEntryId: 'dana-last' },
    { pool: table, runs: false, owner: false, joined: ago(3000), entries: [{ entryId: 'dana-table', entryName: null, place: place(4, 9), points: 640 }], picks: null, picksEntryId: 'dana-table' },
    { pool: cup, runs: false, owner: false, joined: ago(5000), entries: [{ entryId: 'dana-cup', entryName: null, place: place(9, 192), points: 6175 }], picks: null, picksEntryId: 'dana-cup' },
  ],
  flagged: true,
  notes: [{ at: ago(700), by: 'Alex Reed', body: 'Runs the office league. Prefers email.' }],
}
const nobody: PersonData = { ...danaPerson, person: PEOPLE[5], signInEmail: null, signsInWith: [], lastSeen: null, termsAgreed: null, crews: [], pools: [], flagged: false, notes: [] }

const pick = (match: string, p: string, score: string, label: string, tone: NonNullable<PickRow['result']>['tone'], points: number): PickRow => ({ key: match, match, pick: p, score, result: { label, tone }, points })
const WEEK18: PickRow[] = [
  pick('ARS v EVE', '2–0', '2–0', 'Exact', 'exact', 100),
  pick('BHA v WOL', '1–1', '0–0', 'Result and margin', 'good', 75),
  pick('CHE v BUR', '2–1', '3–1', 'Result', 'good', 50),
  pick('LIV v LEE', '2–0', '1–1', 'Miss', 'miss', 0),
  { key: 'no', match: 'NEW v FUL', pick: 'No pick', score: '2–1', result: null, points: null },
  { key: 'later', match: 'TOT v SUN', pick: '1–2', score: '', result: null, points: null },
  { key: 'off', match: 'MUN v AVL', pick: '1–0', score: 'Postponed', result: null, points: null },
]
const WEEK19: PickRow[] = WEEK18.map((r, i) => ({ ...r, pick: i < 5 ? 'In' : 'Missing', score: '', result: null, points: null }))

const entryBase: EntryData = {
  person: dana, pool: friday, runs: true, entryId: 'dana-friday', entryName: 'Entry 1', others: [{ entryId: 'dana-friday-2', entryName: 'The other one' }], retired: false,
  place: place(3, 24), points: { total: 2450, matches: 2400, bonus: 0, adjusted: 50, duels: null }, picks: open(8),
  adjustments: [{ at: ago(400), amount: 50, reason: 'Late kick-off change', by: 'Alex Reed' }],
  weeks: Array.from({ length: 19 }, (_, i) => ({ key: `mw_${19 - i}`, label: `Matchweek ${19 - i}` })), week: 'mw_18', shown: true, rowsAre: 'matches', rows: WEEK18, bonuses: [],
}
const ENTRIES: Record<string, EntryData> = {
  'dana-friday': entryBase,
  'dana-friday-2': { ...entryBase, entryId: 'dana-friday-2', entryName: 'The other one', others: [{ entryId: 'dana-friday', entryName: 'Entry 1' }], retired: true, place: null, picks: null, adjustments: [] },
  'dana-last': {
    ...entryBase, pool: last, runs: false, entryId: 'dana-last', entryName: null, others: [], place: inIt, picks: open(1, 1), adjustments: [], weeks: [], week: null, rowsAre: 'rounds',
    points: { total: 0, matches: 0, bonus: 0, adjusted: 0, duels: null },
    rows: [
      { key: 'a', match: 'Matchweek 19', pick: 'In', score: 'Round 3', result: null, points: null },
      { key: 'b', match: 'Matchweek 18', pick: 'Atletico Madrid', score: 'Round 3', result: { label: 'Through', tone: 'good' }, points: null },
      { key: 'c', match: 'Matchweek 14', pick: 'Valencia', score: 'Round 2', result: { label: 'Out', tone: 'miss' }, points: null },
    ],
  },
  'dana-table': {
    ...entryBase, pool: table, runs: false, entryId: 'dana-table', entryName: null, others: [], place: place(4, 9), picks: null, adjustments: [], weeks: [], week: null, rowsAre: 'table',
    points: { total: 640, matches: 0, bonus: 0, adjusted: 0, duels: null },
    rows: [
      { key: 'a', match: 'Inter', pick: '1', score: '1', result: { label: 'Spot on', tone: 'exact' }, points: 100 },
      { key: 'b', match: 'Napoli', pick: '2', score: '4', result: { label: '2 off', tone: 'none' }, points: 60 },
    ],
  },
  'dana-cup': {
    ...entryBase, pool: cup, runs: false, entryId: 'dana-cup', entryName: null, others: [], place: place(9, 192), picks: null, adjustments: [],
    points: { total: 6175, matches: 4200, bonus: 1975, adjusted: 0, duels: null },
    weeks: [{ key: 'group', label: 'Group Stage' }, { key: 'final', label: 'Final' }], week: 'final',
    rows: [pick('BRA v GHA', '2–1', '1–0', 'Result and margin', 'good', 75)],
    bonuses: [{ label: 'Knockout winners', count: 12, points: 1200 }, { label: 'Group tables', count: 9, points: 775 }],
  },
}
const entryFor = (id: string, week: string | null): EntryData => {
  const e = ENTRIES[id]
  if (!e) throw new Refused('not_found')
  if (e.pool !== friday || !week) return e
  return week === 'mw_19' ? { ...e, week, shown: false, rows: WEEK19 } : { ...e, week }
}

const member = (p: PersonLite, rank: number, points: number, made: number, runs = false): MemberRow => ({ key: p.id, person: p, entryId: 'dana-friday', entryName: null, runs, owner: runs, picks: { made, total: 10 }, points, place: place(rank, 24) })
const MEMBERS = [member(priya, 1, 2725, 10), member(marcus, 2, 2600, 10), member(dana, 3, 2450, 8, true), member(jo, 4, 2375, 0), member(tom, 5, 2300, 10)]
const membersOf = (p: PoolLite, page = 0): MemberPage => {
  if (p === last) return { rows: MEMBERS.map((m, i) => ({ ...m, points: null, entryId: 'dana-last', picks: i < 3 ? { made: i ? 1 : 0, total: 1 } : null, place: i < 3 ? inIt : { kind: 'lms', state: 'out', matchweek: 17 - i, roundsWon: 0 } })), total: 18, page, week: 'Matchweek 19' }
  if (p === cup) return { rows: Array.from({ length: page === 3 ? 42 : 50 }, (_, i) => ({ ...MEMBERS[i % 5], key: `${page}-${i}`, picks: null, entryId: 'dana-cup', place: place(page * 50 + i + 1, 192) })), total: 192, page, week: null }
  return { rows: MEMBERS, total: 24, page, week: 'Matchweek 19' }
}
const poolFor = (p: PoolLite): PoolData => ({
  pool: p, created: '2026-08-04T12:20:00Z', runBy: dana, memberLimit: p === friday ? 30 : null, seenThisWeek: p === cup ? 41 : 21,
  picks: p === cup || p === table ? null : { label: 'Matchweek 19', done: 19, of: 24, closes: ago(-58) }, joining: p !== cup, isPrivate: p !== sunday, tier: null,
  crew: p === friday ? 'Friday Crew' : null, season: p === cup ? null : '2026/27', startsFrom: p === cup || p === table ? null : 1,
  scoring: p === friday || p === sunday ? { label: 'Exact · margin · result', value: '100 · 75 · 50' } : null,
  top: { ...membersOf(p), rows: membersOf(p).rows.slice(0, 5) }, reports: p === friday ? { waiting: 1, oldest: ago(2) } : { waiting: 0, oldest: null }, notes: [],
})
const DESIGN: PoolDesign = { name: 'Friday Office League', emoji: '🏆', logo: null, color: '#0E7490', accent: '#FBBF24', page: 'on', address: '/play/friday-office', changed: { at: ago(30), by: 'Dana Whitlock' } }
const PLAIN: PoolDesign = { name: null, emoji: null, logo: null, color: null, accent: null, page: 'off', address: null, changed: null }

const MESSAGES: MessageRow[] = [
  { key: '1', at: ago(2), what: 'Picks closing soon', as: 'Email', result: 'delivered' },
  { key: '2', at: ago(12), what: 'Weekly recap', as: 'Email', result: 'sent' },
  { key: '3', at: ago(240), what: 'Picks closing soon', as: 'Notification', result: 'phone_gone' },
  { key: '4', at: ago(620), what: 'Crew invite', as: 'Email', result: 'failed' },
]

const report = (r: Partial<Report> & Pick<Report, 'key' | 'kind' | 'id' | 'text'>): Report => ({ at: ago(2), picture: null, about: null, from: null, reports: 1, reasons: ['Something else'], details: [], pool: ref(friday), now: 'up', ...r })
const DOT = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20"><rect width="40" height="20" fill="#0E7490"/><circle cx="20" cy="10" r="6" fill="#FBBF24"/></svg>')}`
const REPORTS: Report[] = [
  report({ key: 'm1', kind: 'message', id: 'm1', text: 'You lot are clueless, just quit the pool.', about: ref(tom), from: ref(marcus), reasons: ['Unkind or bullying'], details: ['Third time this week.'] }),
  report({ key: 'p1', kind: 'page', id: 'sunday', at: ago(30), text: 'Sunday Showdown', about: ref(jo), reports: 3, reasons: ['Pretending to be someone else', 'A scam, or asking for money'], pool: ref(sunday) }),
  report({ key: 'm2', kind: 'message', id: 'm2', at: ago(50), text: '', picture: DOT, about: ref(priya), from: ref(dana), reasons: ['Not a suitable picture'], pool: ref(last) }),
]
const DONE: Report[] = [
  report({ key: 'm3', kind: 'message', id: 'm3', at: ago(300), text: 'Buy followers at this address', about: null, from: ref(jo), reasons: ['Spam'], now: 'gone' }),
  report({ key: 'p2', kind: 'page', id: 'sunday', at: ago(700), text: 'Sunday Showdown', about: ref(jo), reasons: ['Something else'], pool: ref(sunday), now: 'fine' }),
]

const SHOWING: BroadcastData = {
  showing: { id: 'b1', title: 'Picks close early this week', body: 'Matchweek 19 closes Wednesday, 19:30.', link: { label: 'Make my picks', path: '/pools' }, tone: 'news', from: ago(4), until: ago(-58) },
  next: [{ id: 'b2', title: 'Short break on Sunday night', body: 'SportPool is off for 20 minutes from 23:00.', link: null, tone: 'problem', from: ago(-120), until: ago(-126) }],
  everyone: 4102,
  members: 4138,
  phones: 38,
}
const SENT: SentMessage[] = [
  { id: 'b1', at: ago(4), when: ago(4), title: 'Picks close early this week', banner: { showing: true, seen: 412, closed: 37 }, email: null, push: null },
  { id: 'e1', at: ago(170), when: ago(170), title: 'New: Customize Design', banner: null, email: { sent: true, to: 4090, delivered: 4031, opened: 1962 }, push: { sent: true, to: 36, phones: 41 } },
  { id: 'e2', at: ago(400), when: ago(400), title: 'League pools are open for Serie A, La Liga and the Bundesliga', banner: { showing: false, seen: 2210, closed: 804 }, email: { sent: true, to: 3980, delivered: null, opened: null }, push: null },
  { id: 'e3', at: ago(700), when: ago(700), title: 'Trophies are here', banner: null, email: { sent: false, to: 3975, delivered: null, opened: null }, push: { sent: false, to: 30, phones: 12 } },
]

// Finance, kept while the page is open
const TODAY = new Date().toISOString().slice(0, 10)
const back = (months: number, day: string) => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - months); return `${d.toISOString().slice(0, 8)}${day}` }
const paid = (cents: number, currency = 'USD', dollars = cents) => ({ amount: cents, currency, usd: dollars, what: null })
const FINANCE: FinanceData = {
  today: TODAY,
  groups: [{ key: 'sales', name: 'Sales', kind: 'sales' }, { key: 'off', name: 'Taken off sales', kind: 'off' }, { key: 'running', name: 'Running SportPool', kind: 'cost' }, { key: 'business', name: 'The business', kind: 'cost' }, { key: 'marketing', name: 'Marketing', kind: 'cost' }],
  lines: [['plus', 'sales', 'Pool Plus', 'plus'], ['max', 'sales', 'Pool Max', 'max'], ['fee', 'off', 'Paddle’s fee', 'paddle_fee'], ['db', 'running', 'Database', 'entries'], ['data', 'running', 'Match data', 'entries'], ['mail', 'running', 'A supplier with a rather long name · emails', 'entries'], ['store', 'business', 'App store', 'entries'], ['flyers', 'marketing', 'Flyers', 'entries']]
    .map(([id, group, name, source]) => ({ id, group, name, source })),
  bills: [
    { id: 'b-db', line: 'db', every: 'month', from: back(7, '04'), until: null, files: [{ id: 'f1', name: 'invoice-0042.pdf', month: back(1, '01') }, { id: 'f2', name: 'IMG_2210.jpg', month: back(2, '01') }], ...paid(4400), what: 'Pro' },
    { id: 'b-mail', line: 'mail', every: 'month', from: back(6, '12'), until: back(2, '12'), files: [], ...paid(1500, 'EUR', 1630) },
    { id: 'b-store', line: 'store', every: 'year', from: back(5, '20'), until: null, files: [], ...paid(12000) },
  ],
  entries: [
    { id: 'e-data', line: 'data', on: back(4, '03'), months: 3, campaign: null, file: { id: 'f3', name: 'match-data.pdf', month: null }, ...paid(9000), what: 'Three months' },
    { id: 'e-data2', line: 'data', on: back(1, '03'), months: 1, campaign: null, file: null, ...paid(3200) },
    { id: 'e-fly', line: 'flyers', on: back(1, '14'), months: 1, campaign: 'Launch week', file: null, ...paid(9500, 'BMD'), what: '500 flyers' },
  ],
  actuals: [{ id: 'a-fee', line: 'fee', month: back(1, '01'), file: null, ...paid(1285) }],
  sales: [{ source: 'plus', month: back(2, '01'), cents: 11400, others: 0 }, { source: 'plus', month: back(1, '01'), cents: 17100, others: 1 }, { source: 'max', month: back(1, '01'), cents: 9800, others: 0 }, { source: 'plus', month: back(0, '01'), cents: 26600, others: 0 }],
}
const without = <T extends { id: string }>(rows: T[], id: unknown) => rows.filter((r) => r.id !== id)
function doFinance(action: string, b: Record<string, unknown>) {
  const f = FINANCE
  if (b.what === 'no') throw new Refused('stopped', 'That line isn’t there any more.')
  const amount = centsFrom(b.amount) ?? 0
  const money = { amount, currency: String(b.currency), usd: b.currency === 'USD' || b.currency === 'BMD' ? amount : centsFrom(b.usd) ?? 0, what: (b.what as string) || null }
  const id = String(b.id ?? crypto.randomUUID())
  const file = b.file ? { id: String(b.file), name: 'invoice.pdf', month: null } : null
  let line = String(b.line)
  if (action === 'add-line' || line === 'new') {
    const group = b.group === 'new' ? `g${f.groups.length}` : String(b.group)
    if (b.group === 'new') f.groups.push({ key: group, name: String(b.groupName), kind: b.kind as 'cost' })
    f.lines.push({ id: (line = crypto.randomUUID()), group, name: String(b.lineName), source: 'entries' })
  }
  if (action === 'entry') f.entries = [{ id, line, on: String(b.on), months: Number(b.months), campaign: (b.campaign as string) || null, ...money, file: file ?? f.entries.find((e) => e.id === id)?.file ?? null }, ...without(f.entries, id)]
  if (action === 'bill' || (action === 'add-line' && b.amount)) f.bills = [{ id, line, every: b.every as 'month', from: String(b.from), until: (b.until as string) || null, ...money, files: f.bills.find((x) => x.id === id)?.files ?? (file ? [{ ...file, month: monthOf(String(b.from)) }] : []) }, ...without(f.bills, id)]
  if (action === 'actual') f.actuals = [{ id, line, month: String(b.month), ...money, file }, ...f.actuals.filter((a) => a.id !== id && !(a.line === line && a.month === b.month))]
  if (action === 'invoice') f.bills = f.bills.map((x) => (x.id === b.bill ? { ...x, files: [{ ...file!, month: String(b.month) }, ...x.files] } : x))
  if (action === 'remove-invoice') f.bills = f.bills.map((x) => ({ ...x, files: without(x.files, id) }))
  if (action === 'line') f.lines = f.lines.map((l) => (l.id === id ? { ...l, name: String(b.lineName), group: String(b.group) } : l))
  if (action === 'remove-line') f.lines = without(f.lines, id)
  if (action === 'delete-entry') f.entries = without(f.entries, id)
  if (action === 'delete-bill') f.bills = without(f.bills, id)
  if (action === 'delete-actual') f.actuals = without(f.actuals, id)
  return { done: 'Saved' }
}

function answer(path: string): unknown {
  const url = new URL(path, 'http://made.up')
  const [, kind, id, part] = url.pathname.split('/')
  // localStorage['staff-role'] = 'support' shows what Support sees
  if (kind === 'me') return { name: 'Alex Reed', email: 'alex@sportpool.io', role: localStorage.getItem('staff-role') === 'support' ? 'support' : 'super_admin' }
  if (kind === 'home') return { recent: [{ person: dana }, { pool: friday }, { pool: last }, { person: tom }], lately: LOG.slice(0, 5) } satisfies HomeData
  if (kind === 'activity') {
    const f = url.searchParams.get('filter')
    return { rows: LOG.filter((r) => f === 'all' || (f === 'staff' ? r.who === 'staff' : f === 'admins' ? r.who === 'admin' : f === 'people' ? r.person : r.pool)), next: f === 'all' && !url.searchParams.get('before') ? ago(9000) : null }
  }
  if (kind === 'reports') {
    if (id === 'count') return { waiting: REPORTS.length, oldest: REPORTS.length ? ago(50) : null }
    const pool = url.searchParams.get('pool')
    return { rows: (url.searchParams.get('show') === 'done' ? DONE : REPORTS).filter((r) => !pool || r.pool?.id === pool), next: null }
  }
  if (kind === 'broadcast') return id === 'sent' ? { rows: SENT, next: null } : { ...SHOWING }
  if (kind === 'finance') return id === 'file' ? { url: '/apple-touch-icon.png' } : structuredClone(FINANCE)
  if (kind === 'health') return readable(HEALTH, Date.now(), undefined, EMAIL_CHANGES)
  if (kind === 'dashboard') return dashboardFor(url.searchParams.get('period'))
  if (kind === 'staff') return structuredClone(TEAM)
  if (kind === 'entry') return entryFor(id, url.searchParams.get('week'))
  if (kind === 'person') {
    const p = PEOPLE.find((x) => x.id === id)
    if (!p) throw new Refused('not_found')
    if (part === 'messages') return { rows: p === dana ? MESSAGES : [], next: null }
    if (part === 'history') return { rows: LOG.filter((r) => r.person?.id === id), next: null }
    return p === PEOPLE[5] ? nobody : { ...danaPerson, person: p }
  }
  if (kind === 'pool') {
    const p = POOLS.find((x) => x.id === id)
    if (!p) throw new Refused('not_found')
    if (part === 'members' && url.pathname.endsWith('/names')) return PEOPLE.slice(0, 5).map((m) => ({ id: m.id, name: m.name, username: m.username }))
    if (part === 'design' && url.pathname.endsWith('/edit')) return { design: p === friday ? { brand_name: DESIGN.name, brand_emoji: DESIGN.emoji, brand_color: DESIGN.color, brand_accent: DESIGN.accent, brand_slug: 'friday-office', brand_landing_on: true } : {}, name: p.name, description: null, members: p.members, archived: p.state === 'archived', mode: p.mode, league: 39 }
    if (part === 'members') return membersOf(p, Number(url.searchParams.get('page')))
    if (part === 'design') return p === friday ? DESIGN : PLAIN
    if (part === 'history') return { rows: LOG.filter((r) => r.pool?.id === id), next: null }
    return poolFor(p)
  }
  throw new Refused('failed')
}

const job = (name: string, schedule: string, hours: number, ok = true) => ({ job: name, schedule, on: true, site: true, at: ago(hours), ok })
const HEALTH: HealthRaw = {
  sync: { on: true, changed: ago(500), last: ago(0.01), problems: 0, left: 5360 },
  unscored: 0, stuck: 0, sent: { push: { sent: 96, failed: 3 }, email: { sent: 412, failed: 0 } },
  undelivered: [
    { channel: 'push', why: '400 BadDeviceToken', people: 1, times: 3, last: ago(5) },
    { channel: 'push', why: 'DeviceNotRegistered', people: 2, times: 2, last: ago(30) },
    { channel: 'email', why: 'validation_error: Invalid `to` field', people: 1, times: 4, last: ago(52) },
  ],
  jobs: [
    job('api-football-sync', '* * * * *', 0.01), job('notification-outbox', '* * * * *', 0.01), job('league-outbox', '*/2 * * * *', 0.02), job('league-notices', '0 * * * *', 0.4),
    job('league-trophies', '*/5 * * * *', 0.05), job('league-duel-draw-stamp', '* * * * *', 0.01), job('push-receipts', '*/15 * * * *', 2), job('crew-notices', '*/15 * * * *', 0.1, false),
    job('league-reconcile', '0 3 * * *', 9), { ...job('league-standings', '0 6 * * 1', 0), at: null }, job('banter-media-sweep', '7 * * * *', 0.6), job('prune-sync-runs', '35 4 * * *', 8),
  ],
  competitions: [
    { name: 'Premier League', matches: 380, live: 2, next: ago(-3), matchweek: 18 }, { name: 'Serie A', matches: 380, live: 0, next: ago(-28), matchweek: 17 },
    { name: 'Bundesliga', matches: 306, live: 0, next: ago(-240), matchweek: 15 }, { name: 'Ligue 1', matches: 306, live: 0, next: null, matchweek: null },
  ],
  slow: [{ call: '/api/users/[user_id]/activity', times: 46, usual: 1578, slow: 2822 }, { call: '/api/me/pool-cards', times: 53, usual: 1498, slow: 2444 }, { call: 'users/fixtures', times: 40, usual: 522, slow: 871 }],
  errors: [
    { id: 1, place: 'crew-notices', what: 'canceling statement due to statement timeout', times: 4, last: ago(0.1), handled: null, by: null },
    { id: 2, place: '/api/pools/[pool_id]/entries/[entry_id]/predictions', what: 'Cannot read properties of undefined (reading ’season_id’)', times: 1, last: ago(20), handled: null, by: null },
    { id: 3, place: 'api-football-sync', what: 'league_fetch_feed: the provider refused', times: 12, last: ago(70), handled: ago(68), by: 'Sam Ortiz' },
  ],
  open_errors: 2, size: { database: 1_114_000_000, pictures: 2_091_796 },
}
const EMAIL_CHANGES = [{ user_id: 'u1', username: 'priya_n', taken: true }, { user_id: 'u2', username: 'marcus_b', taken: false }]
const TEAM: TeamMember[] = [
  { id: 's1', name: 'Alex Reed', email: 'alex@sportpool.io', role: 'super_admin', active: true, last: ago(0), me: true },
  { id: 's2', name: 'Sam Ortiz', email: 'sam@sportpool.io', role: 'support', active: true, last: ago(4), me: false },
  { id: 's3', name: 'Jo Lindqvist-Featherstonehaugh', email: 'jo.lindqvist-featherstonehaugh@sportpool.io', role: 'super_admin', active: true, last: null, me: false },
  { id: 's4', name: 'Tom Fairley', email: 'tom@sportpool.io', role: 'support', active: false, last: ago(900), me: false },
]
function dashboardFor(period: string | null): DashboardData {
  const days = period === '7' || period === '30'
  const tile = (n: number, before: number, line: number[]) => ({ n, before: days ? before : null, line })
  return {
    tiles: { playing: tile(1284, 1178, [80, 92, 90, 104, 110, 108, 121]), people: tile(96, 84, [2, 3, 2, 5, 4, 6, 7]), pools: tile(9, 12, [2, 1, 2, 1, 1, 2, 0]) },
    seen: { web: 1209, app: 75 }, picked: { made: 873, of: 1003 },
    start: { signed: 96, joined: 71, picked: 58, week: 74, back: 46 },
    games: [{ ...L('pickem'), n: 78 }, { ...L('showdown'), n: 28 }, { ...L('last_man_standing'), n: 24 }, { ...L('table'), n: 12 }],
    admins: { ran: 210, seen: 109, league: 44 },
  }
}

const soon = <T,>(work: () => T) => new Promise<T>((done, fail) => setTimeout(() => { try { done(work()) } catch (e) { fail(e) } }, 60))
let out = false

export const madeUpApi: StaffApi = {
  load: <T,>(path: string) => soon(() => {
    if (out) throw new Refused('signed_out')
    return answer(path) as T
  }),
  search: (q) => soon(() => {
    const hit = (words: string[]) => words.some((w) => w.toLowerCase().includes(q.toLowerCase()))
    const pools = POOLS.filter((p) => hit([p.name, p.code]))
    const people = PEOPLE.filter((p) => hit([p.name, p.username, p.email]))
    return { pools, poolTotal: pools.length, people, peopleTotal: q === 'example' ? 4854 : people.length }
  }),
  // Any code gets through but 000000
  signIn: (body) => soon(() => {
    if (body.code === '000000') return { step: body.step === 'code' ? 'code' : 'enrol', error: 'wrong_code' } as const
    if (body.step === 'email') return { step: 'code' } as const
    if (body.step === 'code')
      return { step: 'enrol', secret: 'MADE UPKE YONL Y000', qr: `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4"><path d="M0 0h2v2H0zM3 0h1v1H3zM2 2h1v1H2zM0 3h1v1H0zM3 3h1v1H3z"/></svg>')}` } as const
    if (body.step === 'authenticator') { out = false; return { step: 'in' } as const }
    return { step: 'email' } as const
  }),
  signOut: async () => { out = true },
  // Nothing is kept but a closed report. A reason of "no" is refused, "half" half works, and "lost" never answers.
  act: async (path, body) => {
    await new Promise((r) => setTimeout(r, 700))
    if (body.why === 'no') throw new Refused('stopped', 'Another pool has that code.')
    if (body.why === 'lost') throw new Error('offline')
    if (body.why === 'late') {
      REPORTS.shift()
      throw new Refused('stopped', 'Somebody has already dealt with this.')
    }
    if (path === '/health/do/pause' || path === '/health/do/start') Object.assign(HEALTH.sync, { on: path.endsWith('start'), changed: new Date().toISOString() })
    if (path === '/health/do/handled') { Object.assign(HEALTH.errors.find((e) => e.id === body.id)!, { handled: new Date().toISOString(), by: 'Alex Reed' }); HEALTH.open_errors-- }
    if (path === '/staff/do/add') {
      if (TEAM.some((t) => t.email === body.email)) throw new Refused('stopped', 'They’re already here.')
      TEAM.push({ id: crypto.randomUUID(), name: String(body.name), email: String(body.email), role: body.role as TeamMember['role'], active: true, last: null, me: false })
      return { done: `${body.name} added` }
    }
    const who = path.startsWith('/staff/do/') && TEAM.find((t) => t.id === body.id)
    if (who && path.endsWith('/role')) who.role = body.role as TeamMember['role']
    if (who && /\/o(n|ff)$/.test(path)) who.active = path.endsWith('/on')
    if (path.startsWith('/finance/do/')) return doFinance(path.slice(12), body)
    const at = REPORTS.findIndex((r) => path === `/reports/${r.id}` || path === `/pool/${r.id}/page`)
    if (at >= 0) DONE.unshift({ ...REPORTS.splice(at, 1)[0], now: body.decision === 'fine' ? 'fine' : 'gone' })
    if (path === '/broadcast') {
      if (body.title === 'no') throw new Refused('stopped', 'The email didn’t go. Nothing was sent.')
      const at = new Date().toISOString()
      const m = { id: String(body.id), title: String(body.title) }
      if (body.banner) SHOWING.showing = { ...m, body: String(body.body), link: null, tone: body.tone as 'news', from: at, until: String(body.until) }
      SENT.unshift({ ...m, at, when: at, banner: body.banner ? { showing: true, seen: 0, closed: 0 } : null, email: body.email ? { sent: true, to: 4102, delivered: 0, opened: 0 } : null, push: body.push ? { sent: true, to: 38, phones: 43 } : null })
      return { done: body.email ? 'Email sent' : body.push ? 'Notification sent' : 'The banner is up' }
    }
    if (body.do === 'down' && path.endsWith('b1')) SHOWING.showing = null
    return body.why === 'half' ? { done: 'Pool archived', but: 'Its members weren’t told.' } : { done: 'Done' }
  },
  // Goes nowhere. One called "no" is refused.
  upload: async (file) => {
    await new Promise((r) => setTimeout(r, 900))
    if (file.name.startsWith('no')) throw new Refused('stopped', 'That didn’t upload. Try again.')
    return { id: crypto.randomUUID(), name: file.name }
  },
}
