'use client'

// =============================================================
// SHOWDOWN STATE HARNESS — dev only
// =============================================================
// The band has four states and three of them are rare: sealed lasts 48 hours a
// week, the reveal window a few hours, and "in play" only while a ball is
// actually being kicked. Waiting for real data to look at any of them is a bad
// way to design them.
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
import { useCallback, useEffect, useRef, useState } from 'react'

import { ShowdownBand } from '../../pools/[pool_id]/ShowdownBand'
import { Countdown } from '../../pools/[pool_id]/DuelsTab'
import { DuelRevealCeremony, type RevealOpponent } from '../../pools/[pool_id]/DuelRevealCeremony'
import type { AvatarPerson } from '@/components/ui/Avatar'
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

type State = 'sealed' | 'revealed' | 'inplay'

/**
 * What the post-reveal band counts down to. Fixed at mount rather than derived
 * from the horizon buttons above: those drive the SEAL clock, and the first
 * kickoff is a different instant that keeps running while the seal opens.
 */
const KICKOFF_HORIZON_MS = 2.5 * 24 * 3600_000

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

  const [state, setState] = useState<State>('sealed')
  const [horizon, setHorizon] = useState<Horizon>(DEFAULT_HORIZON)
  const [ceremonyOpen, setCeremonyOpen] = useState(false)
  const [bye, setBye] = useState(false)
  /** Fight Night (Rive) or the previous corridor walk-out. */
  const [fightNight, setFightNight] = useState(true)
  /** Built faces, or the initials a member without one gets. */
  const [faces, setFaces] = useState(true)
  /**
   * Has the walkout been played? Mirrors `revealSeen` in DuelsTab — the shipped
   * one reads localStorage per duel; here it is plain state so every press of
   * "Run it again" starts you back at not-knowing.
   */
  const [seen, setSeen] = useState(false)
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
    setSeen(false)
    setCeremonyOpen(false)
    setState('sealed')
    setTarget(new Date(Date.now() + h.ms).toISOString())
  }, [horizon])

  const name = (e: string | null) => (e === 'them' ? 'Sarah Chen' : e === 'you' ? 'Priya Nair' : '')
  const person = (e: string | null) => (e === 'them' ? THEM : e === 'you' ? YOU : null)

  return (
    <div className="min-h-screen bg-snow">
      {ceremonyOpen && fightNight && !bye && (
        <ShowdownWalkoutRive
          poolId="5eed0004-0000-4000-8000-000000000004"
          duelId="f41d89d1-f24a-4330-9e67-6deb0b01e1bc"
          matchweek={3}
          you={faces ? WALKOUT_YOU : { ...WALKOUT_YOU, avatarBuild: null }}
          them={faces ? WALKOUT_THEM : { ...WALKOUT_THEM, avatarBuild: null }}
          previewLines={PREVIEW_LINES}
          onClose={() => { setSeen(true); setCeremonyOpen(false) }}
          onMakePicks={() => {}}
          fallback={
            <DuelRevealCeremony
              matchweek={3}
              opponent={OPPONENT}
              poolId="5eed0004-0000-4000-8000-000000000004"
              duelId="f41d89d1-f24a-4330-9e67-6deb0b01e1bc"
              onClose={() => { setSeen(true); setCeremonyOpen(false) }}
            />
          }
        />
      )}
      {ceremonyOpen && !(fightNight && !bye) && (
        <DuelRevealCeremony
          matchweek={3}
          opponent={bye ? null : OPPONENT}
          poolId="5eed0004-0000-4000-8000-000000000004"
          duelId="f41d89d1-f24a-4330-9e67-6deb0b01e1bc"
          onClose={() => { setSeen(true); setCeremonyOpen(false) }}
        />
      )}

      {/* ---- the band, exactly as the pool page draws it ---- */}
      <ShowdownBand
        matchweek={3}
        youEntry="you"
        /* ⚠ `!seen` is the whole ask — the same gate as the shipped band. */
        themEntry={state === 'sealed' || bye || !seen ? null : 'them'}
        name={name}
        person={person}
        /* ⚠ MIRRORS DuelsTab, WHICH IS THE ONLY REASON THIS PAGE IS WORTH
           LOOKING AT. Three shapes, and the open week has two of them:

             in play    a running score, nothing to press
             sealed     a clock, nothing to press
             open       BEFORE the walkout, nothing at the top and a Reveal
                        button between the faces; AFTER it, 0–0 at the top with
                        a countdown to the first game, and the button relabelled

           Change one of these and change DuelsTab, or this page starts showing
           a layout the pool page does not have. */
        headline={
          state === 'inplay' ? (
            <>
              <span>400</span>
              <span className="text-white/30 mx-2.5">–</span>
              <span>200</span>
            </>
          ) : state === 'sealed' ? (
            <span className="text-accent-400">
              {/* ⚠ THE HAND-OFF. In the app the clock cannot decide this — the
                  server does, and expiry triggers a jittered router.refresh().
                  There is no server here, so the harness does directly what the
                  refresh would have caused. */}
              <Countdown to={target} onExpire={() => setState('revealed')} />
            </span>
          ) : null
        }
        /* ⚠ ONE SLOT, TWO TENANTS: the button that fills the empty circle
           before the walkout, the scoreline between two known faces after it.
           The reveal is a one-way door — no Replay (Ryan, 2026-09-02). */
        between={
          state !== 'revealed' ? undefined : seen ? (
            /* The open week has not locked, so nobody has kicked anything. */
            <span className="t-num t-num-black text-white whitespace-nowrap">
              <span>0</span>
              <span className="text-white/30 mx-2.5">–</span>
              <span>0</span>
            </span>
          ) : (
            <button
              onClick={() => setCeremonyOpen(true)}
              className="rounded-chip bg-white/15 hover:bg-white/25 px-5 py-2 text-2xl font-extrabold text-white transition"
            >
              Reveal
            </button>
          )
        }
        sub={
          state === 'inplay'
            ? '3 games still to play'
            : state === 'sealed'
              ? 'Until your opponent is revealed'
              : seen
                ? <>First game in <Countdown to={firstKickoff} /></>
                : null
        }
        liveNow={state === 'inplay'}
        rank={(e) => (e === 'them' ? 1 : 3)}
        points={(e) => (e === 'them' ? 500 : 500)}
      />

      {/* ---- the controls ---- */}
      <div className="max-w-2xl mx-auto p-6 space-y-5">
        <Row label="Band state">
          {(['sealed', 'revealed', 'inplay'] as const).map((s) => (
            <Chip key={s} on={state === s} onClick={() => setState(s)}>
              {s === 'inplay' ? 'in play' : s}
            </Chip>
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
          <span className="self-center text-sm text-muted">
            {state === 'sealed'
              ? 'Waiting — watch the clock reach zero.'
              : seen
                ? 'Met them. No button left — 0–0 and a clock to the first game.'
                : 'Open — press Reveal. Their spot is still empty.'}
          </span>
        </Row>

        <Row label="Walk-out">
          <Chip on={fightNight} onClick={() => setFightNight(true)}>Fight Night (Rive)</Chip>
          <Chip on={!fightNight} onClick={() => setFightNight(false)}>the corridor</Chip>
        </Row>

        <Row label="Faces">
          <Chip on={faces} onClick={() => setFaces(true)}>built avatars</Chip>
          <Chip on={!faces} onClick={() => setFaces(false)}>initials</Chip>
        </Row>

        <Row label="Opponent">
          <Chip on={!bye} onClick={() => setBye(false)}>Sarah Chen</Chip>
          <Chip on={bye} onClick={() => setBye(true)}>a bye</Chip>
        </Row>

        <div className="rounded-card border border-border-subtle bg-surface p-4 text-sm text-muted">
          <p className="font-bold text-ink mb-1">The journey, end to end</p>
          <ol className="list-decimal pl-5 space-y-1">
            <li>Press <b>Run it from the top</b> on the <b>10 seconds</b> horizon.</li>
            <li>The clock counts down. <b>Their half of the band is empty</b> — no face, no name.</li>
            <li>At zero the clock becomes a <b>Reveal</b> button. Their spot is still empty.</li>
            <li>Press it. The walkout plays and ends on their face.</li>
            <li>Close it. <b>Now</b> they appear in the band, the button is <b>gone</b>, and the score reads 0–0 with a clock to the first game.</li>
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
    points_a: 500, points_b: 0,
    accuracy_a: 400, accuracy_b: 300,
    settled_at: '2026-08-20T00:00:00Z',
  },
  // ⚠ A BYE — `entry_b` null. It pays 250, which IS what a draw pays.
  {
    duel_id: 'd2', matchweek_number: 2,
    entry_a: 'e-them', entry_b: null,
    points_a: 250, points_b: null,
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

