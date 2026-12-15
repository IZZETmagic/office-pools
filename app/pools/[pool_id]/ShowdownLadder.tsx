'use client'

// =============================================================
// THE SHOWDOWN LEADERBOARD — a ladder, not a table
// =============================================================
// Ryan, 2026-09-04, on the phone: it should not look like the other
// leaderboards. *"Like you're fighting, like you're trying to climb."* This is
// that board on the web.
//
// ## ⚠⚠ TWO CURRENCIES, ADDED HERE — `scored_total_points` IS PICKS ONLY
//
// Migration 121's header says it plainly: `total_points` is what your picking
// scored, `duel_points` is the duel half and lives beside it. The ranker sums
// them only inside its ORDER BY — `(t.total_points + t.duel_points) DESC` — and
// no column carries both.
//
// So the headline number is `seasonTotalPoints()`, and the split under the name
// is the two as they come. The phone's copy first shipped believing the
// opposite and rendered `total − duel`, which gave a member who TIED their duel
// 250 points and 0 for picks: a subtraction cancelling a sum that had never
// happened.
//
// ## ⚠ TWO ORDERS, AND ONLY ONE OF THEM IS OURS
//
// TABLE reads `current_rank` from the engine and never sorts by points.
// `league_finalize_ranks` resolves ties through a seven-key cascade, and a
// client sort would disagree with the number printed beside it.
//
// DUELS has no stored order — nothing in the database ranks by duel points
// alone — so that one IS a client sort, and its tie-break is a product decision
// rather than an engine fact: duel points → most wins → season total. Wins
// before total because two members level on points are separated by who
// actually won rather than drew.
//
// ## What this deliberately does not carry over from `LeaderboardTab`
//
// The points count-up on a live update, and the match/bonus breakdown modal.
// The phone's board has neither, and the numbers still move — `members` is
// realtime state on `PoolDetail`, so a goal repaints this the same as it
// repaints everything else. Only the roll-up animation is gone.

import { useMemo, useState } from 'react'

import { PersonFace, type FacePerson } from '@/components/avatar/PersonFace'
import { Icon } from '@/components/ui/Icon'
import { buildDuelRecords, duelMovement, type DuelFormResult, type DuelRecord } from '@/lib/league/duelRecord'
import { ladderGap, ladderGapLabel, ladderNumberChars, type LadderGap } from '@/lib/league/ladderGap'
import type { DuelRow } from '@/lib/league/duels'
import { seasonTotalPoints } from '@/lib/scoring/readSource'

/** One entry, as the pool page already holds it. */
export type LadderEntry = {
  entry_id: string
  entry_name: string | null
  current_rank: number | null
  previous_rank: number | null
  scored_total_points: number | null
  match_points: number | null
  bonus_points: number | null
  point_adjustment: number | null
  duel_points: number | null
  /** Who it is — their built avatar is drawn when they have one (Decision 21), else initials. */
  person: FacePerson | null
  /** Their name, as they would recognise it. */
  name: string
}

type Board = 'table' | 'duels'

type Props = {
  entries: LadderEntry[]
  duels: DuelRow[]
  /** `league_entry_totals.duel_points`, per entry. */
  duelPoints: Map<string, number>
  /** The viewer's own entries — every one of them is "you". */
  myEntryIds: Set<string>
}

const EMPTY: DuelRecord = {
  entry: '', duelPoints: 0, won: 0, tied: 0, lost: 0, byes: 0, form: [],
}

export function ShowdownLadder({ entries, duels, duelPoints, myEntryIds }: Props) {
  const [board, setBoard] = useState<Board>('table')

  const records = useMemo(() => buildDuelRecords(duels, duelPoints), [duels, duelPoints])

  const rows = useMemo(() => {
    const shaped = entries.map((e) => {
      const duel = records.get(e.entry_id) ?? EMPTY
      /**
       * ⚠ THE PICKING HALF, resolved the way the leaderboard resolves it:
       * `scored_total_points` is canonical and `total_points` is dead-legacy,
       * with match + bonus + adjustment as the fallback for an entry the engine
       * has not written yet.
       */
      const picks = e.scored_total_points
        ?? ((e.match_points ?? 0) + (e.bonus_points ?? 0) + (e.point_adjustment ?? 0))
      return {
        entry: e,
        duel,
        picks,
        // ⚠ ONE HELPER, because four surfaces forgot to add the two and this is
        // what `seasonTotalPoints` exists for.
        combined: seasonTotalPoints({ scored_total_points: picks, duel_points: duel.duelPoints }),
        isYou: myEntryIds.has(e.entry_id),
      }
    })

    if (board === 'table') {
      // ⚠ THE ENGINE'S ORDER, and it is only a SORT because the list arrives
      // unordered — the KEY is `current_rank`, never points. An entry with no
      // rank has not been scored and sits last rather than first.
      return [...shaped].sort(
        (a, b) =>
          (a.entry.current_rank ?? Number.MAX_SAFE_INTEGER) -
          (b.entry.current_rank ?? Number.MAX_SAFE_INTEGER),
      )
    }

    // Ours: duel points, then wins, then the season total.
    return [...shaped].sort(
      (a, b) =>
        b.duel.duelPoints - a.duel.duelPoints ||
        b.duel.won - a.duel.won ||
        b.combined - a.combined,
    )
  }, [entries, records, board, myEntryIds])

  /**
   * The number this board is ORDERED BY, row for row.
   *
   * ⚠ THE SAME VALUE THAT IS PRINTED ON THE RIGHT of each row, which is what
   * keeps the gap line arithmetic a member can check. Measuring the Table gap on
   * duel points, or the Duels gap on the season total, would produce a sentence
   * that contradicts the two numbers either side of it.
   */
  const values = useMemo(
    () => rows.map((r) => ({
      name: r.entry.name,
      value: board === 'table' ? r.combined : r.duel.duelPoints,
    })),
    [rows, board],
  )

  /**
   * ⚠ ONE WIDTH FOR THE WHOLE BOARD — see `ladderNumberChars`. A `min-width`
   * aligned every row whose number fitted and no row that did not, so the form
   * dots landed at a different offset on 1,000 than on 750.
   *
   * ⚠ `ch` IS EXACT HERE AND ONLY BECAUSE `t-num` IS MONOSPACE (Geist Mono, see
   * globals.css). `ch` is the advance of "0", which in a monospace face is the
   * advance of every glyph including the separator — so the column is sized to
   * the character count with nothing left over. Under a proportional font this
   * would be an estimate, and a bad one.
   */
  const numberWidth = `${ladderNumberChars(values)}ch`

  /**
   * Which way each member moved — MEASURED ON THE BOARD BEING SHOWN.
   *
   * ⚠⚠ THE TWO BOARDS MOVE FOR DIFFERENT REASONS, and this row used to arrow
   * both from `current_rank` / `previous_rank`. Those are the SEASON table's
   * order — the engine ranks on `(total_points + duel_points) DESC` — so on the
   * Duels board the number said "first on duel points" while the arrow beside
   * it said "up three in the season table". Two stories in one cell, and each
   * of them true.
   *
   * Table keeps the engine's own answer, which is the right one there and is
   * not ours to recompute. Duels gets `duelMovement`, which rebuilds the board
   * without the most recently SETTLED matchweek — never the highest-numbered
   * one, because rounds are played out of order.
   */
  const duelMoved = useMemo(
    () => (board === 'duels'
      ? duelMovement(duels, rows.map((r) => r.entry.entry_id))
      : null),
    [board, duels, rows],
  )

  return (
    <div className="space-y-4">
      {/* ⚠ PILLS, NOT A SEGMENTED CONTROL — Ryan asked for the tab strip's
          shape rather than something flipping in a corner. Two of them, because
          there are two questions: where you sit, and who is winning fights. */}
      <div className="flex gap-2">
        <BoardPill label="Table" active={board === 'table'} onClick={() => setBoard('table')} />
        <BoardPill label="Duels" active={board === 'duels'} onClick={() => setBoard('duels')} />
      </div>

      <ul className="space-y-2">
        {rows.map((r, i) => (
          <Row
            key={r.entry.entry_id}
            position={i + 1}
            row={r}
            board={board}
            /* ⚠ COMPUTED OFF THE RENDERED ORDER, and only for the viewer's own
               rows. `ladderGap` compares against the NEIGHBOUR rather than
               re-deriving a position, so it is right on both boards without
               being told which order it is looking at. */
            gap={r.isYou ? ladderGap(values, i) : null}
            numberWidth={numberWidth}
            moved={duelMoved ? duelMoved.get(r.entry.entry_id) ?? 0 : null}
          />
        ))}
      </ul>

      {board === 'duels' && (
        // ⚠ THE BOARD SAYS WHAT IT IS, because it is not the pool's order and a
        // member reading it as one would think they were winning. Headed "Duels"
        // with no note, the two boards crown different members of the same pool
        // with nothing on screen saying which is right.
        <p className="t-detail text-muted px-1">
          Duel points only — 500 a win, 250 a draw or a bye. The pool&rsquo;s real order is
          on Table, where these are added to what your picking scored.
        </p>
      )}
    </div>
  )
}

// ------------------------------------------------------------------- a row

function Row({
  position, row, board, gap, numberWidth, moved,
}: {
  position: number
  row: {
    entry: LadderEntry
    duel: DuelRecord
    picks: number
    combined: number
    isYou: boolean
  }
  board: Board
  /** Non-null on the viewer's own rows only — see `ladderGap`'s header. */
  gap: LadderGap | null
  /** The points column, sized once for the whole board. */
  numberWidth: string
  /**
   * Places climbed on the DUELS board, or null on Table — where the engine's
   * own `previous_rank` is the answer and re-deriving it would be a second
   * opinion about a number it stores.
   */
  moved: number | null
}) {
  const { entry, duel, picks, combined, isYou } = row
  // ⚠ Gold for first, because `accent` is already the belt colour in the duel
  // band — the same idea should not arrive in a second colour two tabs on.
  const leader = position === 1

  return (
    <li
      className={`flex items-center gap-3 sm:gap-4 px-3 sm:px-5 py-3 rounded-card border transition-colors
        ${isYou
          ? 'bg-primary-500/12 border-primary-500/40'
          : 'bg-surface border-border-default'}`}
    >
      {/* ⚠ POSITION AND MOVEMENT ARE ONE BLOCK, not two children of the row. As
          siblings they each took the row's gap on both sides, so the arrow
          arrived with 12px either side and pushed the avatar a long way off the
          number. Grouped, the row's gap applies once — between the block and the
          avatar — and the two numbers sit together where they belong.

          ⚠ Both halves stay FIXED WIDTH, which is what keeps the column
          readable down the list: the arrow slot is held open even when a member
          has not moved, or their avatar would sit left of everybody else's. */}
      <span className="flex items-center gap-1 shrink-0">
        <span className={`t-num t-num-black text-base w-6 text-right tabular-nums
          ${leader ? 'text-accent-500' : 'text-muted'}`}>
          {position}
        </span>
        <span className="w-6 flex justify-center">
          {moved === null
            ? <Movement current={entry.current_rank} previous={entry.previous_rank} />
            : <Moved places={moved} />}
        </span>
      </span>

      {entry.person
        ? <PersonFace person={{ ...entry.person, full_name: entry.name }} size={32} />
        : <span className="w-8 h-8 rounded-full bg-mist shrink-0" aria-hidden="true" />}

      <span className="min-w-0 flex-1">
        <span className="t-body font-bold text-ink block truncate">{entry.name}</span>
        {board === 'table' ? (
          /* The two halves as they come — no arithmetic between them. */
          <span className="t-detail text-muted block">
            {picks.toLocaleString()} picks · {duel.duelPoints.toLocaleString()} duels
          </span>
        ) : (
          <span className="t-detail text-muted block">
            {duel.won}W {duel.tied}T {duel.lost}L
            {duel.byes > 0 ? ` · ${duel.byes} bye${duel.byes === 1 ? '' : 's'}` : ''}
          </span>
        )}
        {/* ⚠ THE GAP LINE — Ryan's own note on this board: *"a standings table
            tells you where you sit; a gap tells you what to do about it."*

            ⚠ ON YOUR OWN ROW ONLY, and against the member directly above. The
            distance to the leader is a number nobody in eighth can act on, and
            in a pool built on "no bad feelings" it is a line telling half the
            room the season is over in October.

            ⚠ IT INHERITS YOUR ROW'S TINT rather than taking a colour of its
            own. Green for a lead and red for a deficit would make the board's
            only editorial line the loudest thing on it — and this is a
            statement of distance, not a verdict. */}
        {gap && (
          <span className="t-detail text-primary-700 dark:text-primary-300 font-bold block mt-0.5">
            {ladderGapLabel(gap, board === 'table' ? 'pts' : 'duel pts')}
          </span>
        )}
      </span>

      {board === 'duels' && <Form form={duel.form} />}

      {/* ⚠⚠ A FIXED WIDTH, NOT A MINIMUM, AND THAT IS THE WHOLE FIX.
          The form strip sits immediately left of this, so the strip's x is
          wherever this column's left edge is. `min-width` aligned every row
          whose number fitted inside it and no row that did not — a board
          reading 1,000 / 750 / 0 put three different widths here and the dots
          landed at three different offsets, on the one element whose entire
          purpose is being read DOWN the list.

          A minimum cannot fix that, because the failure is the content
          exceeding it. `numberWidth` is the widest value on this board, so the
          column is constant AND never clips. */}
      <span
        className="t-num t-num-black text-base text-right tabular-nums shrink-0"
        style={{ width: numberWidth }}
      >
        {(board === 'table' ? combined : duel.duelPoints).toLocaleString()}
      </span>
    </li>
  )
}

// ------------------------------------------------------------------- parts

/**
 * Which way they moved since the last matchweek settled.
 *
 * ⚠ RANK IS LOWER-IS-BETTER, SO A FALL IN THE NUMBER IS A CLIMB. Reading it the
 * other way points every arrow at the wrong member.
 */
function Movement({ current, previous }: { current: number | null; previous: number | null }) {
  if (current === null || previous === null || current === previous) return null
  const climbed = current < previous
  return (
    <span className={`inline-flex items-center gap-0.5 t-detail
      ${climbed ? 'text-success-600' : 'text-danger-600'}`}>
      <Icon name={climbed ? 'arrow.up' : 'arrow.down'} size={10} weight="semibold" />
      {Math.abs(previous - current)}
    </span>
  )
}

/**
 * Places climbed on the duels board. Positive is a CLIMB.
 *
 * ⚠ SILENT AT ZERO, and that covers two different things on purpose: a member
 * who did not move, and one with no prior row at all. With nothing played every
 * position is a tie nobody moved into, and an arrow there would be inventing a
 * story.
 */
function Moved({ places }: { places: number }) {
  if (places === 0) return null
  const climbed = places > 0
  return (
    <span className={`inline-flex items-center gap-0.5 t-detail
      ${climbed ? 'text-success-600' : 'text-danger-600'}`}>
      <Icon name={climbed ? 'arrow.up' : 'arrow.down'} size={10} weight="semibold" />
      {Math.abs(places)}
    </span>
  )
}

/** How many duels the strip shows. Fixed, so every row is the same width. */
const FORM_SLOTS = 5

/**
 * The last five duels, as a COLUMN-ALIGNED strip.
 *
 * ⚠ ALWAYS FIVE SLOTS, PADDED AT THE FRONT. Ryan: *"can they all be aligned
 * vertically? Otherwise it's going to be hard to read."* Rendering only the
 * results a member has makes each row a different width, so the fourth duel sits
 * at a different x on every line and the strip cannot be read DOWN. With a fixed
 * grid the rightmost column is always the most recent duel and the one beside it
 * always the one before, for everybody.
 *
 * ⚠ PADDED AT THE FRONT, NOT THE BACK. The strip is anchored on the LATEST
 * duel, so a member with three results has two empty slots on the left rather
 * than trailing gaps that would push their most recent result out of the column
 * everybody else's sits in.
 */
function Form({ form }: { form: DuelFormResult[] }) {
  const slots: (DuelFormResult | null)[] = [
    ...Array<null>(Math.max(0, FORM_SLOTS - form.length)).fill(null),
    ...form.slice(-FORM_SLOTS),
  ]
  const tone = (r: DuelFormResult) =>
    r === 'won' ? 'bg-success-500'
      : r === 'lost' ? 'bg-danger-500'
        : r === 'tied' ? 'bg-accent-500'
          // ⚠ A BYE IS ITS OWN MARK. It pays what a draw pays, so colouring it
          // as one would be defensible and wrong: nobody was drawn against you,
          // and a strip that cannot say so is a record of duels you did not have.
          : 'bg-silver'
  return (
    <span className="hidden sm:flex items-center gap-1 shrink-0" aria-hidden="true">
      {slots.map((r, i) => (
        <span
          key={i}
          className={`w-2 h-2 rounded-full ${r
            ? tone(r)
            // An empty slot is a faint track, not a missing dot — it holds the
            // column open and reads as "no duel here" rather than as a result.
            : 'bg-muted/20'}`}
        />
      ))}
    </span>
  )
}

function BoardPill({
  label, active, onClick,
}: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`px-4 py-2 rounded-pill t-caption transition-colors
        ${active
          ? 'bg-primary-500/16 text-primary-700'
          : 'bg-mist text-muted hover:text-ink'}`}
    >
      {label}
    </button>
  )
}
