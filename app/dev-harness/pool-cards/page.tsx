'use client'

// Dev harness: the website's three pool cards — the Pools-page card (AppPoolCard), the phone Home
// card (HomePoolCard) and the desktop Home card (DesktopHomeCard) — plain and in Customize Design's
// "A · Full colour", in light and dark side by side. The REAL components render from sample
// `WebPoolCard`s, so every status, logo fallback and game can be seen without a pool that has them.
// Production never serves /dev-harness (see ../layout.tsx). Sample pools and people only.

import { AppPoolCard } from '@/components/pools/AppPoolCard'
import { CustomizeDesignCard } from '@/components/pools/customize/CustomizeDesignCard'
import { DesktopHomeCard } from '@/components/pools/DesktopHomeCard'
import { HomePoolCard } from '@/components/pools/HomePoolCard'
import { resolveDesign } from '@/lib/pools/design'
import { toWebPoolCard, type WebPoolCard } from '@/lib/pools/webCard'
import type { AppPoolCard as AppCardData } from '@/lib/pools/appCards'

const LOGO =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="#0F2A44"/><path d="M8 30 20 8l12 22z" fill="#E3A12B"/><circle cx="20" cy="24" r="4" fill="#fff"/></svg>',
  )

const face = (userId: string, fullName: string) => ({ userId, fullName, avatarBuild: null, avatarColour: null })
const FACES = [face('u1', 'Tom West'), face('u2', 'Dana Aru'), face('u3', 'Ines Cole')]

const base = (o: Partial<WebPoolCard> & Pick<WebPoolCard, 'poolId' | 'poolName'>): WebPoolCard => ({
  externalLeagueId: 39,
  predictionMode: 'league_pickem',
  leagueMode: 'pickem',
  isAdmin: false,
  memberCount: 12,
  brand: null,
  finishedLabel: null,
  cells: [
    { kind: 'value', value: '#2', caption: 'of 12', muted: false },
    { kind: 'value', value: '7,600', caption: 'Points', muted: false },
    { kind: 'dots', caption: 'Form', palette: 'form', dots: ['exact', 'winner', 'miss', 'winner_gd', 'winner'] },
    { kind: 'ring', caption: 'Picks' },
  ],
  status: { kind: 'submitted' },
  ring: { completed: 10, total: 10, singleDecision: false },
  home: { rank: '#2', of: 'of 12', rankMuted: false, faces: FACES, more: 9, points: '7,600 pts', lms: null },
  ...o,
  order: o.order ?? {
    name: o.poolName, status: 'open', joinedAt: '2026-08-01T00:00:00Z', totalPoints: 7600,
    askingForPicks: false, picksStarted: false, nextLock: null, pinnedAt: null,
  },
})

const CARDS: WebPoolCard[] = [
  // The Road To Glory's shape: logo, gold accent, a finished pool.
  base({
    poolId: 'p-rtg',
    poolName: 'The Road To Glory',
    predictionMode: 'full_tournament',
    leagueMode: null,
    externalLeagueId: 1,
    isAdmin: true,
    memberCount: 35,
    brand: { name: 'Road To Glory', color: '#0F2A44', accent: '#E3A12B', logoUrl: LOGO, emoji: null },
    finishedLabel: 'Completed',
    cells: [
      { kind: 'value', value: '#7', caption: 'of 42', muted: false },
      { kind: 'value', value: '8,150', caption: 'Points', muted: false },
      { kind: 'value', value: 'Lv.9', caption: 'Oracle', muted: false },
      { kind: 'dots', caption: 'Form', palette: 'form', dots: ['miss', 'miss', 'miss', 'winner', 'miss'] },
      { kind: 'ring', caption: 'Picks' },
    ],
    status: { kind: 'finished', label: 'Completed' },
    home: { rank: '#7', of: 'of 42', rankMuted: false, faces: FACES, more: 32, points: '8,150 pts', lms: null },
  }),
  // An emoji, no accent chosen (white marks), a Showdown that needs picks.
  base({
    poolId: 'p-red',
    poolName: 'Friday Night Showdown at the Red Lion',
    leagueMode: 'showdown',
    brand: { name: 'The Red Lion', color: '#7A1020', accent: null, logoUrl: null, emoji: '🦁' },
    cells: [
      { kind: 'value', value: '#4', caption: 'of 12', muted: false },
      { kind: 'value', value: '5,250', caption: 'Points', muted: false },
      { kind: 'value', value: '4-1-3', caption: 'W-T-L', muted: false },
      { kind: 'dots', caption: 'Form', palette: 'duel', dots: ['won', 'lost', 'tied', 'bye', 'won'] },
      { kind: 'ring', caption: 'Picks' },
    ],
    status: { kind: 'needed' },
    ring: { completed: 3, total: 10, singleDecision: false },
    home: { rank: '#4', of: 'of 12', rankMuted: false, faces: FACES, more: 9, points: '5,250 pts', lms: null },
  }),
  // No logo and no emoji (the banner name's letter), a Last Man pool with picks open.
  base({
    poolId: 'p-green',
    poolName: 'Office Last Man',
    leagueMode: 'last_man_standing',
    memberCount: 3,
    brand: { name: 'Greenfield Office', color: '#0B5D3B', accent: '#34D972', logoUrl: null, emoji: null },
    cells: [
      { kind: 'value', value: '2', caption: 'in 6', muted: false },
      { kind: 'value', value: '2', caption: 'of 20', muted: false },
      { kind: 'value', value: '—', caption: 'of 3', muted: true },
      { kind: 'ring', caption: 'Picks' },
    ],
    status: { kind: 'open' },
    ring: { completed: 0, total: 1, singleDecision: true },
    home: { rank: '—', of: null, rankMuted: true, faces: FACES.slice(0, 2), more: 1, points: '0 pts', lms: null },
  }),
  // Not every part set (Ryan, 2026-12-20): an emoji and colours, no banner name — Test La Liga's case.
  base({
    poolId: 'p-noname',
    poolName: 'Test La Liga',
    externalLeagueId: 140,
    brand: resolveDesign({ brand_emoji: '🍺', brand_color: '#C2410C', brand_accent: '#7FA4FF' }),
  }),
  // A banner name only: the league's colour (Premier League purple), white marks, the league logo.
  base({ poolId: 'p-nameonly', poolName: 'Friday Five-a-Side', brand: resolveDesign({ brand_name: 'Five-a-Side Club' }, 39) }),
  // Light designs (option A, 2026-12-22): dark words, a lighter strip, light-theme dots.
  // Yellow + Navy, an emoji, a Table pool that is done.
  base({
    poolId: 'p-yellow',
    poolName: 'Football Daddies (Prem)',
    leagueMode: 'table',
    memberCount: 3,
    brand: { name: 'Football Daddies', color: '#FFD100', accent: '#0F2A44', logoUrl: null, emoji: '⚽' },
    cells: [
      { kind: 'value', value: '#2', caption: 'of 3', muted: false },
      { kind: 'value', value: '1,690', caption: 'provisional', muted: false },
      { kind: 'value', value: '3', caption: 'of 20', muted: false },
      { kind: 'value', value: '3.8', caption: 'places', muted: false },
      { kind: 'ring', caption: 'Picks' },
    ],
    status: { kind: 'submitted' },
    ring: { completed: 1, total: 1, singleDecision: true },
    home: { rank: '#2', of: 'of 3', rankMuted: false, faces: FACES.slice(0, 3), more: 0, points: '1,690 pts', lms: null },
  }),
  // Sky + Navy, a Showdown with picks open and duel dots.
  base({
    poolId: 'p-sky',
    poolName: 'Prem 2026/27 Showdown',
    leagueMode: 'showdown',
    brand: { name: 'Prem Showdown', color: '#8FC9F0', accent: '#13294B', logoUrl: null, emoji: '🥊' },
    cells: [
      { kind: 'value', value: '#2', caption: 'of 12', muted: false },
      { kind: 'value', value: '7,600', caption: 'Points', muted: false },
      { kind: 'value', value: '5-2-3', caption: 'W-T-L', muted: false },
      { kind: 'dots', caption: 'Form', palette: 'duel', dots: ['tied', 'won', 'won', 'lost', 'lost'] },
      { kind: 'ring', caption: 'Picks' },
    ],
    status: { kind: 'open' },
    ring: { completed: 0, total: 10, singleDecision: false },
    home: { rank: '#2', of: 'of 12', rankMuted: false, faces: FACES, more: 9, points: '7,600 pts', lms: null },
  }),
  // White + Claret: the hairline on the logo tile; the edge on the light theme comes in later.
  base({ poolId: 'p-white', poolName: 'Office Pick’em', brand: { name: 'The Office', color: '#FFFFFF', accent: '#7A1020', logoUrl: null, emoji: null } }),
  // Orange with a white second colour: white doesn't read, so the words fall back to ink; the league logo in ink.
  base({ poolId: 'p-orange', poolName: 'Sunday League', status: { kind: 'needed' }, brand: { name: '', color: '#F97316', accent: '#FFFFFF', logoUrl: null, emoji: null } }),
  // A plain card beside them.
  base({ poolId: 'p-plain', poolName: 'Prem 2026/27 Showdown', leagueMode: 'showdown', isAdmin: true, status: { kind: 'open' } }),
]

// Last Man Standing (option A, Ryan 2026-12-23), built through the REAL rules (`toWebPoolCard`) from
// the facts the server sends — in, out, before you pick, and waiting for the next round.
const MUFC = 'https://media.api-sports.io/football/teams/33.png'
type LmsIn = NonNullable<NonNullable<AppCardData['league']>['lms']>
const lms = (poolId: string, poolName: string, brand: Partial<AppCardData>, facts: Partial<LmsIn>, extra: Partial<AppCardData> = {}): WebPoolCard =>
  toWebPoolCard({
    poolId, poolName, poolCode: 'X', predictionMode: 'league_pickem', leagueMode: 'last_man_standing',
    brandName: null, brandEmoji: null, brandColor: null, brandAccent: null, brandLogoUrl: null,
    status: 'open', predictionDeadline: null, tournamentId: 't', externalLeagueId: 39, isPrivate: true,
    role: 'admin', joinedAt: '2026-08-01T00:00:00Z', memberCount: 3, members: FACES, currentRank: null,
    totalPoints: 0, level: null, totalEntries: 3, hasScoringStarted: false, hasSubmittedPredictions: true,
    entryCount: 1, bestEntrySubmitted: true, openRoundUnsubmitted: false, leagueHasSubmitted: true, picksDue: true,
    predictionsCompleted: 1, predictionsTotal: 1, isSingleDecision: true, formResults: [], accuracyStats: null,
    unreadBanterCount: 0, pinnedAt: null,
    league: {
      leagueMode: 'last_man_standing', openMatchweek: 17, inPlayMatchweek: null, matchweekCount: 38, showdown: null, table: null,
      lms: { roundsWon: 2, roundNumber: 7, clubsUsed: 1, clubPool: 20, survivorsLeft: 3, roundEntrants: 3, isEliminated: false,
        eliminatedMatchweek: null, inRound: true, clubName: 'Man Utd', clubCrest: MUFC, ...facts },
    },
    ...brand,
    ...extra,
  } as AppCardData)

const GREEN = { brandColor: '#0B5D3B', brandAccent: '#F87171', brandLogoUrl: LOGO }
const LMS_CARDS: WebPoolCard[] = [
  lms('l-in', 'Football Daddies Standing', GREEN, {}),
  lms('l-out', 'Last Man Standing', { brandColor: '#0067B1', brandAccent: '#34D972', brandEmoji: '🏆' },
    { roundsWon: 3, clubsUsed: 3, survivorsLeft: 4, roundEntrants: 10, isEliminated: true, eliminatedMatchweek: 16, clubName: null, clubCrest: null },
    { memberCount: 10 }),
  lms('l-due', 'Football Daddies Standing', GREEN, { clubsUsed: 0, clubName: null, clubCrest: null },
    { leagueHasSubmitted: false, bestEntrySubmitted: false, predictionsCompleted: 0 }),
  lms('l-plain', 'Office Survivors', {}, { survivorsLeft: 7, roundEntrants: 12, roundsWon: 1 }, { memberCount: 12 }),
  lms('l-next', 'Office Survivors', {}, { inRound: false, clubName: null, clubCrest: null, survivorsLeft: 7, roundEntrants: 12, roundsWon: 0 }, { memberCount: 13 }),
  lms('l-yellow', 'Sunshine Survivors', { brandColor: '#FFD100', brandAccent: '#0F2A44', brandEmoji: '☀️' }, { clubName: null, clubCrest: null },
    { leagueHasSubmitted: false, bestEntrySubmitted: false, predictionsCompleted: 0 }),
]

function Panel({ dark, children }: { dark: boolean; children: React.ReactNode }) {
  // `dark` turns on the dark: variants inside, `dark-scope` the dark tokens — together, the dark theme.
  return (
    <section className={`${dark ? 'dark dark-scope' : ''} bg-snow p-6 flex flex-col gap-8`}>
      <h2 className="text-sm font-bold text-muted uppercase tracking-[1.5px]">{dark ? 'Dark' : 'Light'}</h2>
      {children}
    </section>
  )
}

function Cards({ cards }: { cards: WebPoolCard[] }) {
  return (
    <>
      <div className="flex flex-col gap-3">
        <h3 className="text-xs font-bold text-muted">Pools page</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {cards.map((c, i) => <AppPoolCard key={c.poolId} card={c} unreadCount={i === 1 ? 3 : 0} index={i} />)}
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <h3 className="text-xs font-bold text-muted">Home, phone</h3>
        <div className="flex gap-3 overflow-x-auto pb-2">
          {cards.map((c, i) => <HomePoolCard key={c.poolId} card={c} unreadCount={i === 1 ? 3 : 0} />)}
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <h3 className="text-xs font-bold text-muted">Home, desktop</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {cards.map((c, i) => <DesktopHomeCard key={c.poolId} card={c} unreadCount={i === 1 ? 3 : 0} index={i} />)}
        </div>
      </div>
    </>
  )
}

/** Settings → Customize Design, in each sample's design (option A, 2026-12-25). The first has a landing page. */
function SettingsCards({ cards }: { cards: WebPoolCard[] }) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-xs font-bold text-muted">Settings: Customize Design</h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {cards.map((c, i) => (
          <CustomizeDesignCard
            key={c.poolId}
            league={c.externalLeagueId}
            pool={{
              pool_id: c.poolId, pool_name: c.poolName, brand_name: c.brand?.name || null, brand_emoji: c.brand?.emoji ?? null,
              brand_color: c.brand?.color ?? null, brand_accent: c.brand?.accent ?? null, brand_logo_url: c.brand?.logoUrl ?? null,
              brand_slug: i === 0 ? 'sample' : null, brand_landing_on: i === 0,
            }}
          />
        ))}
      </div>
    </div>
  )
}

export default function PoolCardsHarness() {
  return (
    <main className="grid grid-cols-1 xl:grid-cols-2">
      <Panel dark={false}><SettingsCards cards={CARDS} /><Cards cards={LMS_CARDS} /><Cards cards={CARDS} /></Panel>
      <Panel dark><SettingsCards cards={CARDS} /><Cards cards={LMS_CARDS} /><Cards cards={CARDS} /></Panel>
    </main>
  )
}
