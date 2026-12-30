'use client'

// =============================================================
// THE TEAM SHEET — both sides' picks, fixture by fixture
// =============================================================
// Lifted out of `DuelsTab` on 2026-09-07 so The Room can render the SAME sheet
// rather than a thinner one beside it.
//
// ⚠ THIS IS THE MISTAKE THE PHONE ALREADY MADE AND UNDID. RN's Room shipped
// with its own version — a chip either side of "ARS v CHE" as one grey string,
// no crest, no scoreline, no kickoff — and it drifted the moment the Duel tab's
// row grew. A member switching between the two tabs is comparing them directly,
// so the two surfaces have to BE the same component, not agree by hand.
//
// ⚠ MARKUP ONLY. The rule that decides who took a fixture lives in
// `lib/league/duelSheet.ts` and is mirrored on the phone; nothing here computes
// an outcome, a result or a clock. Three shipped bugs are behind that rule, and
// a component that recomputed any of it would be a fourth place to get it wrong.
//
// ⚠ IT TAKES `SheetRow[]` AND NOTHING ELSE about the duel. It does not know
// whose sheet it is showing, whether the week is live, or whether the viewer is
// in this duel at all — only which two colours to paint the chips. That is what
// lets The Room render five duels with it, none of which are the viewer's.

import { Avatar, type AvatarPerson } from '@/components/ui/Avatar'
import { LocalTime } from '@/components/LocalTime'
import { ChipArt } from '@/components/showdown/ChipArt'
import type { AvatarInk } from '@/lib/design/avatarGradient'
import type { ChipKey, TotalLine } from '@/lib/league/duelChips'
import type { FixtureOutcome, SheetRow } from '@/lib/league/duelSheet'

export function PickChip({
  label, side, outcome, colour, align = 'left',
}: {
  label: string | null
  side: 'you' | 'them'
  /** Who took the fixture. Absolute — no chip flips it. */
  outcome: FixtureOutcome
  /** Whose chip this is, in their own colour. */
  colour: AvatarInk
  align?: 'left' | 'right'
}) {
  if (label === null) {
    return (
      <span className={`t-num t-num-medium text-xs text-muted/40 block ${align === 'right' ? 'text-right' : ''}`}>
        &mdash;
      </span>
    )
  }
  const won = outcome === side
  // ⚠ THE CHIP IS THE PERSON'S COLOUR, not primary-or-danger. `side` still
  // decides WHICH of the two people it belongs to; it no longer decides the
  // hue, which now comes from whoever that is.
  //
  // A won chip is filled with `strong` under white text, and needs no theme
  // switch — a fill is its own ground. An unwon chip is coloured TEXT, which
  // does: `strong` on the white card, `soft` on the dark one. The border is
  // `currentColor` mixed down, so it follows the text rather than needing a
  // third value.
  const tone =
    won ? 'text-white'
      : outcome === 'same' ? 'bg-mist text-muted'
        : 'border text-[var(--chip-strong)] dark:text-[var(--chip-soft)]'

  return (
    <span className={`block ${align === 'right' ? 'text-right' : ''}`}>
      <span
        style={{
          '--chip-strong': colour.strong,
          '--chip-soft': colour.soft,
          ...(won ? { background: colour.strong } : {}),
          ...(won || outcome === 'same' ? {}
            : { borderColor: 'color-mix(in srgb, currentColor 40%, transparent)' }),
        } as React.CSSProperties}
        className={`inline-flex items-center justify-center gap-1 t-detail uppercase tracking-wider rounded-inset px-1.5 sm:px-2 py-1 w-full sm:w-auto sm:min-w-[3.25rem] ${tone}`}
        title={won ? 'Took this one'
          : outcome === 'same' ? 'Same pick — cannot separate you'
            : outcome === 'neither' ? 'Different picks, neither scored'
              : undefined}
      >
        {label}
        {/* The win marker. Colour alone cannot carry it: an outline means both
            "waiting" and "did not take it", and a solid grey means "you picked
            the same". The tick is the only unambiguous "this one was mine". */}
        {won && <span aria-hidden="true" className="text-[0.9em] leading-none">&#10003;</span>}
      </span>
    </span>
  )
}

/**
 * Two numbers either side of a fixed dash.
 *
 * The dash sits in the same place on every row and the numbers grow outwards
 * from it, so a column of scores reads down cleanly whether it is "1-4" or
 * "300-400". A single centred string cannot do that: it centres the STRING, and
 * a longer one pushes its own digits sideways.
 *
 * `t-num` is tabular, so equal digit counts occupy equal width and the
 * alignment holds without measuring anything.
 */
export function Scoreline({
  left, right, live = false,
}: { left: number | null; right: number | null; live?: boolean }) {
  return (
    <span className={`inline-grid grid-cols-[1fr_auto_1fr] items-baseline t-num t-num-extrabold text-sm whitespace-nowrap
      ${live ? 'text-red-text' : 'text-ink'}`}>
      <span className="text-right">{left}</span>
      <span className="text-muted/40 font-normal px-0.5">&ndash;</span>
      <span className="text-left">{right}</span>
    </span>
  )
}

/**
 * One member in a duel: a face, a name, and whether they are ahead.
 *
 * Mirrored like the fixture row — avatar outermost, name inboard — so the two
 * cards share a reading direction. `dimmed` rather than a second colour: in
 * "Elsewhere on the card" and in The Room these duels are mostly not the
 * viewer's, and colouring them would compete with the blue and red that mean
 * "you" and "your opponent" everywhere else.
 */
export function DuelSide({
  name, person, leading, dimmed, align = 'left', chip = null,
}: {
  name: string
  person: AvatarPerson | null
  leading: boolean
  dimmed: boolean
  align?: 'left' | 'right'
  /** The Showdown chip they have on this duel. */
  chip?: ChipKey | null
}) {
  const bare = person
    ? <span className="shrink-0"><Avatar person={person} size={28} /></span>
    : <span className="w-7 h-7 rounded-pill bg-mist shrink-0" aria-hidden="true" />
  // A chip sits on the face's corner, so it never costs the name any width.
  const face = chip
    ? <span className="relative shrink-0">{bare}<span className="absolute -bottom-2 -right-2"><ChipArt chip={chip} size={24} label /></span></span>
    : bare
  const label = (
    <span className={`t-body truncate ${leading ? 'text-ink font-bold' : 'text-muted'}`}>{name}</span>
  )
  // Avatar outermost, name inboard — and the group is pushed to the card's own
  // edge by `justify`, not centred. Children are ordered explicitly rather than
  // flipped with `flex-row-reverse`, because reverse also inverts what
  // `justify-end` means and the two fight each other.
  return (
    <span className={`flex items-center gap-2.5 min-w-0 ${align === 'right' ? 'justify-end' : 'justify-start'} ${dimmed ? 'opacity-55' : ''}`}>
      {align === 'right' ? <>{label}{face}</> : <>{face}{label}</>}
    </span>
  )
}

/**
 * A club crest, or nothing. Never a broken image and never a placeholder box.
 *
 * For the "What it will be decided on" list, where the club's name is always
 * beside it. The sheet's own rows draw their crest in `Club`, below.
 */
export function Crest({ url, name }: { url: string | null; name: string | null }) {
  if (!url) return null
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" aria-hidden="true" title={name ?? undefined}
      className="w-8 h-8 md:w-6 md:h-6 object-contain shrink-0" loading="lazy" />
  )
}

/**
 * One club in a fixture row: its three-letter code and its crest, the crest
 * always on the score's side. The app's `Club`, and the same rules.
 *
 * ⚠ THE CODE AT EVERY WIDTH, never the name (Ryan, 2026-12-26: "use the
 * acronyms like on the app"). The name was shown from `md` up and had about
 * 50px to live in even on a full desktop, so half the week read "Brigh…" and
 * "Liverp…"; a phone had only the crest.
 *
 * ⚠ THE CODE NEVER SHRINKS, THE CREST DOES. On a 360px phone the two do not
 * quite fit, and three letters cut to two are worse than a smaller crest.
 *
 * ⚠ THE NAME STILL REACHES A SCREEN READER, and a mouse through `title`.
 *
 * ⚠ FULL TIME ONLY. `faded` comes from `result`, which stays null until the
 * match is over. The loser fades, and a draw fades both. It is about the MATCH,
 * not about who took the fixture in the duel.
 */
function Club({
  abbr, name, crest, faded, align = 'left',
}: {
  abbr: string | null
  name: string | null
  crest: string | null
  faded: boolean
  align?: 'left' | 'right'
}) {
  // Every club has a code (`league_clubs.abbreviation` is NOT NULL), so the
  // fallback is for a fixture whose clubs are not linked yet.
  const code = abbr || (name ? name.slice(0, 3).toUpperCase() : 'TBD')
  const label = <span aria-hidden="true" className="text-16 font-bold text-ink shrink-0">{code}</span>
  const badge = crest && (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={crest} alt="" aria-hidden="true" className="w-6 h-6 min-w-0 object-contain" loading="lazy" />
  )
  return (
    <span title={name ?? undefined}
      className={`flex items-center gap-1 sm:gap-2.5 min-w-0 ${align === 'right' ? 'justify-end' : ''} ${faded ? 'opacity-45' : ''}`}>
      <span className="sr-only">{name ?? code}</span>
      {align === 'right' ? <>{label}{badge}</> : <>{badge}{label}</>}
    </span>
  )
}

/** Kickoff, in the VIEWER's timezone — never the server's. See components/LocalTime. */
export function formatKickoff(d: Date): string {
  return d.toLocaleDateString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })
}

/**
 * The sheet itself: one row per fixture, both picks either side of the match.
 *
 * @param youInk    the LEFT column's colour — the viewer on the Duel tab,
 *                  `entry_a` in The Room.
 * @param themInk   the right column's.
 *
 * ⚠ LEFT AND RIGHT ARE PRESENTATIONAL, and the caller decides which is which.
 * On the Duel tab the viewer is always left, because a record you cannot read
 * from one side is unreadable; in The Room the sides are `entry_a` / `entry_b`,
 * which carry no meaning at all — the circle method's orientation is arbitrary.
 * What matters is only that the colours agree with the two names above them.
 */
export function TeamSheetRows({
  rows, youInk, themInk, marks, dim,
}: {
  rows: SheetRow[]
  youInk: AvatarInk
  themInk: AvatarInk
  /** Called-out matches, by match number, and what to say about each. */
  marks?: Map<number, string>
  /** A side that took the room: their picks do not count here, so they are drawn back. */
  dim?: { you: boolean; them: boolean }
}) {
  return (
    <ul>
      {rows.map((b) => (
        <li key={b.number}
          className={`grid grid-cols-[3.25rem_1fr_3.25rem] sm:grid-cols-[4.75rem_1fr_4.75rem] items-center gap-3 sm:gap-5 px-3 sm:px-5 py-3.5 border-t border-border-default
            ${b.outcome === 'pending' ? 'bg-primary-50/40 dark:bg-primary-900/10 py-4' : ''}`}>
          <span className={dim?.you ? 'opacity-40' : ''}><PickChip label={b.myPick} side="you" outcome={b.outcome} colour={youInk} /></span>

          {/* [code][crest] v [crest][code] — mirrored about the v, so the
              two clubs carry the same weight and the eye lands in the
              middle rather than reading left to right. */}
          {/* ⚠ A COLUMN, not an inline span with block children. The
              kickoff line sat 2px under the crests on a `mt-0.5`, which
              is not technically an overlap and reads as one — the crests
              are 24px and the text baseline lands right on them. A real
              flex column with a gap is the fix; the spacing is then a
              property of the container rather than a margin guess. */}
          <span className="min-w-0 flex flex-col gap-2">
            <span className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
              <Club abbr={b.homeAbbr} name={b.homeName} crest={b.homeCrest} align="right"
                faded={b.result !== null && b.result !== 'home'} />

              {/* The score lives where the v was, which is what makes it
                  affordable on a phone: it replaces a separator rather
                  than adding a column. */}
              {b.homeScore !== null && b.awayScore !== null ? (
                <Scoreline left={b.homeScore} right={b.awayScore} live={!!b.clock} />
              ) : (
                <span className="t-detail text-muted/40">v</span>
              )}

              <Club abbr={b.awayAbbr} name={b.awayName} crest={b.awayCrest}
                faded={b.result !== null && b.result !== 'away'} />
            </span>
            {!b.isCompleted && b.kickoffAt && (
              <span className="flex justify-center">
                {/* A pill, so it reads as metadata about the fixture
                    rather than a second line of the fixture itself. A
                    live clock is red and ticking; a kickoff is blue and
                    quiet. */}
                <span className={`t-detail uppercase tracking-wider rounded-pill px-2.5 py-1
                  ${b.clock ? 'bg-danger-500/15 text-red-text' : 'bg-primary-500/12 text-primary-text'}`}>
                  {b.clock ?? <LocalTime iso={b.kickoffAt} format={formatKickoff} />}
                </span>
              </span>
            )}
            {marks?.has(b.number) && (
              <span className="flex justify-center">
                <span className="inline-flex items-center gap-1.5 t-detail uppercase tracking-wider rounded-pill pl-1 pr-2.5 py-0.5 bg-success-50 text-green-text">
                  <ChipArt chip="call" size={20} />{marks.get(b.number)}
                </span>
              </span>
            )}
          </span>

          <span className={dim?.them ? 'opacity-40' : ''}><PickChip label={b.theirPick} side="them" outcome={b.outcome} colour={themInk} align="right" /></span>
        </li>
      ))}
    </ul>
  )
}

/** How both sides got to the header's score, once a chip has changed one. See `totalLines`. */
export function DuelTotals({ lines }: { lines: TotalLine[] }) {
  if (lines.length === 0) return null
  return (
    <div>
      {lines.map((l, i) => {
        const last = i === lines.length - 1
        const look = `t-num text-sm ${last ? 't-num-extrabold text-ink' : 't-num-medium text-muted'}`
        const value = (v: string, off?: boolean) => (off ? <s className="opacity-60">{v}</s> : v)
        return (
          <div key={l.label} className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-3 sm:px-5 py-2.5 border-t border-border-default">
            <span className={look}>{value(l.you, l.off?.you)}</span>
            <span className="t-detail text-muted uppercase tracking-widest whitespace-nowrap">{l.label}</span>
            <span className={`${look} text-right`}>{value(l.them, l.off?.them)}</span>
          </div>
        )
      })}
    </div>
  )
}
