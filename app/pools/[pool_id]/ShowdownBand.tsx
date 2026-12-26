'use client'

// =============================================================
// THE SHOWDOWN HEADER — the duel as the head of the page
// =============================================================
// The website's copy of the app's header (mobile/components/pool-detail/ShowdownDuelHeader.tsx), since
// 2026-12-26 (Ryan: "align the web showdown pool header with the mobile pool header"). The top row, the
// two members with the score between them, and the tabs are ONE object that folds as you scroll.
//
// ## Two layouts, one set of pieces
//
// Up to 1023px it is the app's, number for number: names under the faces, and folded the two faces
// and the score. From 1024px (Ryan's option B) the COLOUR fills the screen but the duel stands on the
// page's own 940px column — faces on the edges of the cards below, names beside them, and a bar of
// who took each game. Every size and position is in one place: `.sd-band` in app/globals.css.
//
// ## ⚠ ALWAYS DARK, IN BOTH THEMES
//
// It is lit from both edges, and light needs somewhere dark to land (Ryan, 2026-09-03, in the app). So
// everything inside takes its colours from the `--band-*` values, never from the theme's.
//
// ## ⚠ IT DECIDES NOTHING
//
// Which week, whether the opponent may be shown and what stands in the middle arrive as `duel`
// (lib/league/bandDuel.ts, over the phase both apps share). Nothing here works out a score.
//
// ## Why the scroll listener writes CSS instead of React state
//
// `--p` runs 0 → 1 as it folds and every size interpolates off it. Holding that in `useState` would
// re-render the whole duel on every scroll frame.
// =============================================================

import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react'

import { PersonFace, type FacePerson } from '@/components/avatar/PersonFace'
import { countdownText, useCountdown } from '@/components/ui/Countdown'
import { Icon } from '@/components/ui/Icon'
import { AVATAR_GRADIENTS, avatarIndexFor, duelColourIndices } from '@/lib/design/avatarGradient'
import type { BandDuel, BandMiddle } from '@/lib/league/bandDuel'

export type BandChip = { outcome: 'you' | 'them' | 'same' | 'neither' | 'pending'; live: boolean }

export type ShowdownBandProps = {
  /** The top row (AppHeader with `overlay`), drawn over the colour. */
  header?: ReactNode
  /** The pool's tabs, at the foot. They stay when the rest folds: they are how you leave the duel. */
  tabs?: ReactNode
  /** Null when there is no duel to show: then it is only the top row and the tabs. */
  duel: BandDuel | null
  name: (e: string) => string
  person: (e: string) => FacePerson | null
  /** Season rank and points, for the line with each name. */
  rank: (e: string) => number | null
  points: (e: string) => number | null
  /** A ball is in play RIGHT NOW — not merely "the matchweek is in progress". */
  liveNow?: boolean
  /** One entry per game of the week being played (1024px and up). */
  strip?: BandChip[]
  onReveal?: () => void
  /** The sealed or first-game clock reached zero. */
  onExpire?: () => void
}

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}

export function ShowdownBand({
  header, tabs, duel, name, person, rank, points, liveNow = false, strip = [], onReveal, onExpire,
}: ShowdownBandProps) {
  const { bandRef, open } = useFold(duel === null)

  const you = duel ? person(duel.you) : null
  const themEntry = duel && typeof duel.them === 'object' ? duel.them.entry : null
  const them = themEntry ? person(themEntry) : null

  /**
   * ⚠ THE TWO COLOURS ARE RESOLVED TOGETHER. Two members can both be teal, and a duel between them
   * would be one colour facing itself, so `duelColourIndices` moves the side with the weaker claim.
   * Only once there is an opponent to show: a hidden or missing one is slate, which names nobody.
   */
  const pair = duel && you && them && themEntry
    ? duelColourIndices(
        { entryId: duel.you, userId: you.user_id, chosen: you.avatar_colour },
        { entryId: themEntry, userId: them.user_id, chosen: them.avatar_colour })
    : null
  const youIndex = you ? pair?.a ?? avatarIndexFor(you.user_id, you.avatar_colour) : undefined
  const youColour = youIndex === undefined ? 'var(--band-primary)' : AVATAR_GRADIENTS[youIndex][0]
  const themColour = pair ? AVATAR_GRADIENTS[pair.b][0] : 'var(--band-slate)'

  const standing = (e: string) => {
    const r = rank(e)
    return `${r !== null ? ordinal(r) : '—'} · ${(points(e) ?? 0).toLocaleString()} pts`
  }

  const bare = duel === null ? ' sd-bare' : ''
  return (
    <>
      {/* ⚠ THE SPACER IS WHAT MAKES THE PAGE PUSH THE HEADER SHUT. The header is `fixed`, so the height
          it gives up is not handed back to the page; the content rises at the scroll rate, the header's
          bottom edge rises at the same rate, and the two stay together. `sticky` would do both at once
          and the content would slide underneath. Until it is measured the stylesheet's own height
          stands in, so the page does not jump when it loads. */}
      <div className={`sd-spacer${bare}`} style={open ? { height: open } : undefined} aria-hidden="true" />
      <div
        ref={bandRef}
        className={`sd-band${bare}`}
        style={{ '--p': 0, '--you': youColour, '--them': themColour } as CSSProperties}
      >
        <div className="sd-glow" aria-hidden="true" />
        {header && <div className="relative z-10">{header}</div>}

        {duel && (
          <div className="sd-block">
            <p className="sd-week">
              Matchweek {duel.matchweek}
              {duel.middle.kind === 'sealed' && ' · sealed'}
              {liveNow && duel.middle.kind === 'live' && <span className="sd-live"><i aria-hidden="true" />Live</span>}
            </p>

            <div className="sd-row">
              <div className="sd-side sd-you">
                <span className="sd-face">
                  {you
                    ? <PersonFace person={you} colourIndex={youIndex} size="100%" fontSize="var(--initials)" />
                    : <span className="sd-nobody" />}
                </span>
                <Label name={name(duel.you)} line={standing(duel.you)} />
              </div>

              <div className="sd-mid" data-kind={duel.middle.kind}>
                <Middle middle={duel.middle} liveNow={liveNow} onReveal={onReveal} onExpire={onExpire} />
              </div>

              <div className="sd-side sd-them">
                <span className="sd-face">
                  {/* ⚠ A LOCK, NOT A LETTER. "S" for Sealed is a letter somebody in the pool has, and a
                      member looking at it all week will read it as a clue. */}
                  {duel.them === 'sealed'
                    ? <span className="sd-nobody"><Icon name="lock.fill" weight="semibold" /></span>
                    : them
                      ? <PersonFace person={them} colourIndex={pair?.b} size="100%" fontSize="var(--initials)" />
                      : <span className="sd-nobody">N</span>}
                </span>
                {duel.them === 'sealed' ? <Label name="Sealed" line={duel.middle.kind === 'reveal' ? 'Tap Reveal' : 'Opponent hidden'} />
                  : duel.them === 'bye' ? <Label name="Nobody" line="Bye week" />
                    : <Label name={name(duel.them.entry)} line={standing(duel.them.entry)} />}
              </div>
            </div>

            {strip.length > 0 && duel.middle.kind === 'live' && (
              <div className="sd-strip" aria-hidden="true">
                {strip.map(({ outcome, live }, i) => (
                  <span key={i} data-side={outcome} className={live ? 'duel-chip-live' : undefined} />
                ))}
              </div>
            )}
          </div>
        )}

        {tabs && <div className="sd-tabs">{tabs}</div>}
      </div>
    </>
  )
}

function Label({ name, line }: { name: string; line: string }) {
  return (
    <span className="sd-who">
      <span className="sd-name">{name}</span>
      <span className="sd-line">{line}</span>
    </span>
  )
}

/** What stands between the two faces. */
function Middle({ middle, liveNow, onReveal, onExpire }: {
  middle: BandMiddle
  liveNow: boolean
  onReveal?: () => void
  onExpire?: () => void
}) {
  switch (middle.kind) {
    case 'live': {
      const score = <Score you={middle.you} them={middle.them} tone={liveNow ? 'red' : 'ink'} />
      // The score takes over by itself when the clock runs out, whether or not the feed has caught up.
      return middle.firstKickoff ? <KickoffClock at={middle.firstKickoff} then={score} /> : score
    }
    case 'final':
      return (
        <>
          <Score you={middle.you} them={middle.them}
                 tone={middle.result === 'won' ? 'green' : middle.result === 'lost' ? 'red' : 'ink'} />
          <span className="sd-word">{middle.result}</span>
        </>
      )
    case 'reveal':
      return (
        <button type="button" onClick={onReveal} aria-label="Reveal your opponent"
                className="sd-reveal rounded-pill bg-primary-fill text-on-primary hover:bg-primary-fill-pressed transition-colors">
          Reveal
        </button>
      )
    case 'kickoff':
      return <KickoffClock at={middle.at} onExpire={onExpire} then={<span className="sd-word">To play</span>} />
    case 'sealed':
      return middle.opensAt
        ? <SealedClock to={middle.opensAt} onExpire={onExpire} />
        : <SealedWords label="Opens">After this week</SealedWords>
    case 'words':
      return <span className="sd-word">{middle.text}</span>
  }
}

/**
 * ⚠ THE DASH IS THE AXIS, NOT THE MIDDLE OF THE STRING. Two equal halves with the dash between them:
 * a centred "100 – 0" would move the dash every time somebody scores.
 */
function Score({ you, them, tone }: { you: number; them: number; tone: 'ink' | 'red' | 'green' }) {
  // Stepped on the WIDEST side: "1000 – 0" is five digits, and its left half is as wide as it gets.
  const wide = Math.max(String(you).length, String(them).length) >= 4
  return (
    <span className="sd-score" data-tone={tone} data-wide={wide || undefined}>
      <span>{you}</span><span>–</span><span>{them}</span>
    </span>
  )
}

/** Gold, and the only gold here: it marks what you are waiting for. `then` replaces it at zero. */
function KickoffClock({ at, then, onExpire }: { at: string; then: ReactNode; onExpire?: () => void }) {
  const left = useCountdown(at, onExpire, true)
  if (left !== null && left <= 0) return then
  return (
    <span className="sd-clock" data-tone="gold">
      <span className="sr-only">First game in </span>{countdownText(left)}
    </span>
  )
}

/** To the draw. Smaller than a score on purpose: a clock to an event is not the event. */
function SealedClock({ to, onExpire }: { to: string; onExpire?: () => void }) {
  const left = useCountdown(to, onExpire, true)
  return left !== null && left <= 0
    ? <SealedWords label="Opens">Any moment</SealedWords>
    : <SealedWords label="Opponent in">{countdownText(left)}</SealedWords>
}

function SealedWords({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <span className="sd-word">{label}</span>
      <span className="sd-clock">{children}</span>
    </>
  )
}

/**
 * The fold: `--p` from 0 (open) to 1 (folded), and `--sd-band-h`, which the Duel tab's side column
 * hangs from.
 *
 * ⚠ THE SCROLL DISTANCE IS THE HEIGHT IT GIVES UP, measured. Equal, the page's content stays at the
 * header's bottom edge all the way; faster and the content slides under it, slower and a gap opens.
 *
 * ⚠ TWO FORCED LAYOUTS PER MEASURE, when the width changes ONLY — never on the scroll path. Watching
 * the page's width rather than the window's `resize`, because an iPhone fires that every time its
 * address bar slides away, which is mid-scroll.
 */
function useFold(bare: boolean) {
  const bandRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState<number | null>(null)

  useEffect(() => {
    const el = bandRef.current
    if (!el) return
    const root = document.documentElement
    let tall = 0
    let short = 0
    let frame = 0
    let width = 0

    const apply = () => {
      const p = Math.min(1, Math.max(0, window.scrollY / Math.max(tall - short, 1)))
      el.style.setProperty('--p', p.toFixed(3))
      root.style.setProperty('--sd-band-h', `${Math.round(short + (tall - short) * (1 - p))}px`)
    }
    const measure = () => {
      el.style.setProperty('--p', '1')
      short = el.getBoundingClientRect().height
      el.style.setProperty('--p', '0')
      tall = el.getBoundingClientRect().height
      setOpen(Math.round(tall))
      apply()
    }
    // One write per animation frame: a trackpad fires far more scroll events than the screen can show.
    const onScroll = () => {
      if (frame) return
      frame = requestAnimationFrame(() => { frame = 0; apply() })
    }

    // Fires once as it starts watching, which is the first measure.
    const watch = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width === width) return
      width = entry.contentRect.width
      measure()
    })
    watch.observe(root)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      watch.disconnect()
      if (frame) cancelAnimationFrame(frame)
      root.style.removeProperty('--sd-band-h')
    }
  }, [bare])

  return { bandRef, open }
}
