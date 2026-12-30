'use client'

// =============================================================
// SHOWDOWN STATE HARNESS — dev only
// =============================================================
// Most of the header's stages are rare: sealed lasts a day or two a week, the
// reveal a moment, and "in play" only while a ball is actually being kicked.
// Waiting for real data to look at any of them is a bad way to design them.
//
// ⚠ IT DRIVES THE REAL COMPONENTS. `ShowdownBand` and `DuelRevealCeremony` are
// the shipped ones, given hand-made props — so what you see here is what the
// pool page renders, not a mock that can drift away from it. The only thing
// faked is the data.
//
// ⚠ 404s IN PRODUCTION. `/dev/*` is not behind the tester allowlist and would
// otherwise be a public route on sportpool.io. The guard is the build mode, not
// a flag someone can forget to set.
// =============================================================

import dynamic from 'next/dynamic'
import { notFound } from 'next/navigation'
import { useCallback, useState } from 'react'

import { ShowdownBand } from '../../pools/[pool_id]/ShowdownBand'
import { DuelRevealCeremony, type RevealOpponent } from '../../pools/[pool_id]/DuelRevealCeremony'
import { AppHeader } from '@/components/ui/AppHeader'
import type { AvatarPerson } from '@/components/ui/Avatar'
import { Icon } from '@/components/ui/Icon'
import type { BandDuel, BandMiddle } from '@/lib/league/bandDuel'
import { ShowdownLadder, type LadderEntry } from '../../pools/[pool_id]/ShowdownLadder'
import type { WalkoutSide } from '../../pools/[pool_id]/ShowdownWalkoutRive'

/** Fight Night, the shipped component — lazy, exactly as DuelsTab loads it. */
const ShowdownWalkoutRive = dynamic(() => import('../../pools/[pool_id]/ShowdownWalkoutRive'), {
  ssr: false,
  loading: () => <div className="fixed inset-0 z-50" style={{ backgroundColor: '#070A14' }} />,
})

/** Two real seeded testers, so the colours and initials are the app's own. */
const YOU: AvatarPerson = {
  user_id: 'b95acab7-1e48-418e-8a77-2c084c30db94',
  full_name: 'Priya Nair',
  username: 'Priya',
}
const THEM: AvatarPerson = {
  user_id: '047b7f8a-be8a-4555-b632-d34e01845532',
  full_name: 'Sarah Chen',
  username: 'Sarah C',
}

const OPPONENT: RevealOpponent = {
  name: 'Sarah Chen',
  person: THEM,
  record: { won: 1, tied: 0, lost: 0 },
  duelPoints: 500,
  rank: 1,
}

/**
 * The two corners for Fight Night. ⚠ The duel id below is a seeded one this
 * page's viewer is not part of, so the lines endpoint answers 404 and the
 * walk-out shows its no-lines path (straight to the face-off). Point `duelId`
 * at one of your own revealed duels to hear the announcer.
 */
const WALKOUT_YOU: WalkoutSide = {
  entryId: 'you',
  name: 'Priya Nair',
  // The seeded tester's picked colour, so the walk-out paints her side as it would for real.
  person: { ...YOU, avatar_colour: 'blush' },
  // The seeded tester's own stored build (users.avatar_build), so the face is drawn
  // exactly as the pool page would draw it.
  avatarBuild: {
    base: 'base-neck-140', eyes: null, hair: 'm04-crop', skin: '#9B612B', mouth: null, shirt: '#111827',
    garment: 'g06-fairisle', glasses: 'g01-round', earrings: 'e03-drop', eyeColour: '#5B3A1E',
    expression: 'excited', facialHair: null, hairColour: '#8E8E93', frameColour: '#D4A857',
    metalColour: '#D4A017', mouthColour: '#D08A82',
  },
  record: { won: 3, tied: 1, lost: 2 }, duelPoints: 1750, rank: 3,
}
const WALKOUT_THEM: WalkoutSide = {
  entryId: 'them',
  name: 'Sarah Chen',
  person: { ...THEM, avatar_colour: 'jade' },
  avatarBuild: {
    base: 'base-neck-140', eyes: null, hair: 'm14-longhair', skin: '#B7793A', mouth: null, shirt: '#C2410C',
    garment: 'g06-fairisle', glasses: null, earrings: null, eyeColour: '#3E2612', expression: 'x-happy',
    facialHair: 'fullbeard', hairColour: '#A9713B', mouthColour: '#A85E58',
  },
  record: { won: 4, tied: 1, lost: 1 }, duelPoints: 2250, rank: 1,
}
/** Real output of `walkoutLines` for a matchweek-17 duel (checked against production, 2026-12-19). */
const PREVIEW_LINES = [
  'Expects fewer goals than the league\u00a0scores',
  'Round two \u2014 they won the\u00a0first',
  'Sitting 3rd in the\u00a0pool',
] as const

/** Every stage the header has, straight from `bandDuel`'s answers. */
const STAGES = {
  sealed: 'sealed', waiting: 'sealed, no date yet', reveal: 'reveal', kickoff: 'before kickoff', locked: 'locked, no game started',
  live: 'in play', between: 'between games', won: 'won', lost: 'lost', tied: 'tied', bye: 'a bye', none: 'no duel',
} as const
type Stage = keyof typeof STAGES

/** First kickoff, for the stages counting to it. Fixed at mount: the horizon buttons move the seal clock only. */
const KICKOFF_HORIZON_MS = 2.5 * 24 * 3600_000

const TABS = [
  ['Duel', 'flame.fill'], ['Leaderboard', 'trophy.fill'], ['The Room', 'figure.boxing'], ['Banter', 'bubble.left.and.bubble.right.fill'],
  ['Form', 'chart.bar.xaxis'], ['Predictions', 'pencil.line'], ['Results', 'sportscourt.fill'], ['Table', 'list.bullet.rectangle'],
  ['Scoring Rules', 'list.number'], ['Pool Info', 'info.circle.fill'], ['Members', 'person.3.fill'], ['Settings', 'gearshape.fill'],
] as const

const STRIP = (['you', 'them', 'pending', 'same', 'you', 'pending', 'neither', 'pending', 'them', 'same'] as const)
  .map((outcome, i) => ({ outcome, live: i === 2 }))

/** How far out the countdown sits. The formatting changes across these. */
type Horizon = { label: string; ms: number }
/**
 * ⚠ THE 10-SECOND ONE IS THE POINT OF THIS PAGE. The others only show how the
 * clock FORMATS at each scale; ten seconds is short enough to sit and watch it
 * reach zero, which is the only way to see the hand-off — sealed clock runs
 * out, band becomes a Reveal button, press it, meet them.
 */
const HORIZONS: Horizon[] = [
  { label: '10 seconds', ms: 10_000 },
  { label: '30 seconds', ms: 30_000 },
  { label: '9 minutes', ms: 9 * 60_000 },
  { label: '3 hours', ms: 3 * 3_600_000 },
  { label: '2 days', ms: 2 * 86_400_000 },
]
const DEFAULT_HORIZON = HORIZONS[0]

export default function Page() {
  if (process.env.NODE_ENV === 'production') notFound()

  const [stage, setStage] = useState<Stage>('sealed')
  const [horizon, setHorizon] = useState<Horizon>(DEFAULT_HORIZON)
  const [ceremonyOpen, setCeremonyOpen] = useState(false)
  /** Names and scores at their longest. */
  const [long, setLong] = useState(false)
  /** Both members on the same colour, which the duel has to pull apart. */
  const [same, setSame] = useState(false)
  /** Fight Night (Rive) or the previous corridor walk-out. */
  const [fightNight, setFightNight] = useState(true)
  /** Built faces, or the initials a member without one gets. */
  const [faces, setFaces] = useState(true)
  // ⚠ Set once, not recomputed each render — a countdown whose target moves
  // every render never counts down.
  const [target, setTarget] = useState(() => new Date(Date.now() + DEFAULT_HORIZON.ms).toISOString())
  /** The open week's first kickoff. Set once at mount so it keeps ticking down
   *  independently of the seal horizon buttons. */
  const [firstKickoff] = useState(() => new Date(Date.now() + KICKOFF_HORIZON_MS).toISOString())

  /**
   * Put it back to the top of the journey.
   *
   * ⚠ `useCallback` IS LOAD-BEARING, not tidiness. As a bare function in the
   * component body the React Compiler lint reads it as render-phase code and
   * rejects the `Date.now()` inside it — "Cannot call impure function during
   * render". Wrapped, it is a callback, which is allowed to be impure.
   */
  const runAgain = useCallback((h: Horizon = horizon) => {
    setHorizon(h)
    setCeremonyOpen(false)
    setStage('sealed')
    setTarget(new Date(Date.now() + h.ms).toISOString())
  }, [horizon])

  const met = () => { setStage('kickoff'); setCeremonyOpen(false) }
  const name = (e: string) => e === 'them' ? (long ? 'Alexandria Featherstone' : 'Sarah Chen') : (long ? 'WWWWWWWWWWWWWWWW' : 'Priya Nair')
  const person = (e: string) => {
    const side = e === 'them' ? WALKOUT_THEM : WALKOUT_YOU
    return { ...side.person, avatar_colour: same ? 'jade' : side.person.avatar_colour, avatar_build: faces ? side.avatarBuild : null }
  }
  const score = long ? { you: 1000, them: 900 } : { you: 400, them: 200 }
  const middles: Record<Exclude<Stage, 'none'>, BandMiddle> = {
    sealed: { kind: 'sealed', opensAt: target },
    waiting: { kind: 'sealed', opensAt: null },
    reveal: { kind: 'reveal' },
    kickoff: { kind: 'kickoff', at: firstKickoff },
    locked: { kind: 'live', you: 0, them: 0, firstKickoff },
    live: { kind: 'live', ...score, firstKickoff: null },
    between: { kind: 'live', ...score, firstKickoff: null },
    won: { kind: 'final', ...score, result: 'won' },
    lost: { kind: 'final', you: score.them, them: score.you, result: 'lost' },
    tied: { kind: 'final', you: score.you, them: score.you, result: 'tied' },
    bye: { kind: 'words', text: 'No opponent' },
  }
  const duel: BandDuel | null = stage === 'none' ? null : {
    matchweek: 3, you: 'you', middle: middles[stage],
    them: stage === 'bye' ? 'bye' : stage === 'sealed' || stage === 'waiting' || stage === 'reveal' ? 'sealed' : { entry: 'them' },
  }

  return (
    <div className="min-h-screen bg-snow">
      {ceremonyOpen && fightNight && (
        <ShowdownWalkoutRive
          poolId="5eed0004-0000-4000-8000-000000000004"
          duelId="f41d89d1-f24a-4330-9e67-6deb0b01e1bc"
          matchweek={3}
          you={faces ? WALKOUT_YOU : { ...WALKOUT_YOU, avatarBuild: null }}
          them={faces ? WALKOUT_THEM : { ...WALKOUT_THEM, avatarBuild: null }}
          previewLines={PREVIEW_LINES}
          onClose={met}
          onMakePicks={() => {}}
          fallback={
            <DuelRevealCeremony
              matchweek={3}
              opponent={OPPONENT}
              poolId="5eed0004-0000-4000-8000-000000000004"
              duelId="f41d89d1-f24a-4330-9e67-6deb0b01e1bc"
              onClose={met}
            />
          }
        />
      )}
      {ceremonyOpen && !fightNight && (
        <DuelRevealCeremony
          matchweek={3}
          opponent={OPPONENT}
          poolId="5eed0004-0000-4000-8000-000000000004"
          duelId="f41d89d1-f24a-4330-9e67-6deb0b01e1bc"
          onClose={met}
        />
      )}

      {/* ---- the header, exactly as the pool page draws it, over a page on the same measure ---- */}
      <div className="mx-auto max-w-[940px]">
        <ShowdownBand
          duel={duel} name={name} person={person}
          rank={(e) => (e === 'them' ? 1 : 3)}
          points={() => (long ? 24500 : 4900)}
          liveNow={stage === 'live'}
          strip={stage === 'live' || stage === 'between' ? STRIP : []}
          onReveal={() => setCeremonyOpen(true)}
          /* ⚠ THE HAND-OFF. In the app the clock cannot decide this — the server does, and expiry
             asks it again. There is no server here, so the page does what the answer would. */
          onExpire={() => { if (stage === 'sealed') setStage('reveal') }}
          header={<AppHeader band={{ title: long ? 'The Extremely Long Named Pool of Champions' : 'Monday Grief', onShare: () => {} }} />}
          tabs={
            <div className="sd-tabrow scrollbar-hide relative flex items-center gap-2 overflow-x-auto py-2">
              {TABS.map(([label, icon], i) => (
                <button key={label} type="button" className={`shrink-0 whitespace-nowrap rounded-pill font-bold sd-tab ${i === 0 ? 'sd-tab-on' : ''}`}>
                  <span className="inline-flex items-center gap-1.5"><Icon name={icon} size={14} weight="semibold" />{label}</span>
                </button>
              ))}
              <span aria-hidden="true" className="w-4 shrink-0 lg:hidden" />
            </div>
          }
        />
        <div className="grid gap-5 px-4 pt-5 sm:px-6 md:grid-cols-2">
          <div className="h-40 rounded-card border border-border-subtle bg-surface" />
          <div className="h-40 rounded-card border border-border-subtle bg-surface" />
        </div>
      </div>

      {/* ---- the controls ---- */}
      <div className="max-w-2xl mx-auto p-6 space-y-5">
        <Row label="Stage">
          {(Object.keys(STAGES) as Stage[]).map((k) => (
            <Chip key={k} on={stage === k} onClick={() => setStage(k)}>{STAGES[k]}</Chip>
          ))}
        </Row>

        <Row label="Countdown sits at">
          {HORIZONS.map((h) => (
            <Chip key={h.label} on={horizon.label === h.label} onClick={() => runAgain(h)}>
              {h.label}
            </Chip>
          ))}
        </Row>

        <Row label="The journey">
          <button
            onClick={() => runAgain()}
            className="rounded-chip bg-ink px-3.5 py-2 text-sm font-bold text-white transition hover:opacity-90"
          >
            ▸ Run it from the top
          </button>
        </Row>

        <Row label="Walk-out">
          <Chip on={fightNight} onClick={() => setFightNight(true)}>Fight Night (Rive)</Chip>
          <Chip on={!fightNight} onClick={() => setFightNight(false)}>the corridor</Chip>
        </Row>

        <Row label="Faces">
          <Chip on={faces} onClick={() => setFaces(true)}>built avatars</Chip>
          <Chip on={!faces} onClick={() => setFaces(false)}>initials</Chip>
        </Row>

        <Row label="Names, scores and colours">
          <Chip on={long} onClick={() => setLong(!long)}>longest</Chip>
          <Chip on={same} onClick={() => setSame(!same)}>same colour</Chip>
        </Row>

        <div className="rounded-card border border-border-subtle bg-surface p-4 text-sm text-muted">
          <p className="font-bold text-ink mb-1">The journey, end to end</p>
          <ol className="list-decimal pl-5 space-y-1">
            <li>Press <b>Run it from the top</b> on the <b>10 seconds</b> horizon.</li>
            <li>The clock counts down. <b>Their corner is a lock</b> — no face, name, rank or colour.</li>
            <li>At zero the clock becomes a <b>Reveal</b> button. The lock stays.</li>
            <li>Press it. The walkout plays and ends on their face.</li>
            <li>Close it. <b>Now</b> they appear in the header, and a clock counts to the first game.</li>
          </ol>
          <p className="font-bold text-ink mt-3 mb-1">Also worth checking</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Close the walkout <i>early</i>, at two seconds — you still get their face. Nobody is trapped behind an animation.</li>
            <li>Resize the window: the ceremony is full screen at every size, and the corridor re-fits the aspect.</li>
            <li><b>Make a video</b> hits the real route. It will refuse until MW3 opens (20:59 UTC, 2 Sep) — that is the gate working.</li>
          </ul>
          <p className="mt-3 text-xs">
            ⚠ One thing this page fakes: at zero it flips state directly. The app
            cannot — sealed-vs-open is decided server-side, so the real clock
            fires a jittered <code>router.refresh()</code> and the server hands
            back an open matchweek.
          </p>
        </div>
      </div>

      {/* ── THE LADDER ────────────────────────────────────────────────────
          ⚠ THE REAL COMPONENT, given hand-made rows. The pool page needs auth,
          so this is the only place the Showdown leaderboard can be looked at
          without one — and the thing most worth looking at is the pair of
          orders: TABLE is the engine's `current_rank`, DUELS is ours.

          ⚠ THE FIXTURES ENCODE THE BUG THIS BOARD WAS BUILT AFTER. Sarah's
          only settled duel is a BYE, which pays 250 — the same as a draw. She
          must read `0W 0T 0L · 1 bye`, never a T. */}
      <div className="mt-10">
        <p className="text-[11px] font-extrabold tracking-[3px] text-muted mb-3">THE LADDER</p>
        <ShowdownLadder
          entries={LADDER_ENTRIES}
          duels={LADDER_DUELS}
          duelPoints={new Map([[ 'e-you', 500 ], [ 'e-them', 250 ]])}
          myEntryIds={new Set(['e-you'])}
        />
      </div>
    </div>
  )
}

/** Two members, one of whom had a bye. See the note at the call site. */
const LADDER_ENTRIES: LadderEntry[] = [
  {
    entry_id: 'e-you', entry_name: null,
    current_rank: 1, previous_rank: 3,
    scored_total_points: 900, match_points: 900, bonus_points: 0, point_adjustment: 0,
    duel_points: 500, person: YOU, name: 'Priya',
  },
  {
    entry_id: 'e-them', entry_name: null,
    current_rank: 2, previous_rank: 1,
    scored_total_points: 1000, match_points: 1000, bonus_points: 0, point_adjustment: 0,
    duel_points: 250, person: THEM, name: 'Sarah C',
  },
  /* ⚠ A ONE-CHARACTER TOTAL, AND IT IS THE POINT OF THIS THIRD ROW. The board
     needs values of DIFFERENT widths or it cannot show the bug it exists to
     watch: `min-width` on the points column aligned every row whose number
     fitted and no row that did not, so 1,400 / 1,250 — both five characters —
     looked perfect while a real board did not. With a 0 in the list, the form
     dots and the numbers either line up down the page or they do not. */
  {
    entry_id: 'e-third', entry_name: null,
    current_rank: 3, previous_rank: 2,
    scored_total_points: 0, match_points: 0, bonus_points: 0, point_adjustment: 0,
    duel_points: 0, person: null, name: 'Dev',
  },
]

const LADDER_DUELS = [
  {
    duel_id: 'd1', matchweek_number: 1,
    entry_a: 'e-you', entry_b: 'e-them',
    points_a: 500, points_b: 0, result: 'a',
    accuracy_a: 400, accuracy_b: 300,
    settled_at: '2026-08-20T00:00:00Z',
  },
  // ⚠ A BYE — `entry_b` null. It pays 250, which IS what a draw pays.
  {
    duel_id: 'd2', matchweek_number: 2,
    entry_a: 'e-them', entry_b: null,
    points_a: 250, points_b: null, result: 'none',
    accuracy_a: null, accuracy_b: null,
    settled_at: '2026-08-27T00:00:00Z',
  },
] as unknown as Parameters<typeof ShowdownLadder>[0]['duels']

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[11px] font-extrabold tracking-[3px] text-muted mb-2">{label.toUpperCase()}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  )
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-chip px-3.5 py-2 text-sm font-bold transition ${
        on ? 'bg-primary-fill text-on-primary' : 'bg-mist text-ink hover:bg-silver'
      }`}
    >
      {children}
    </button>
  )
}

