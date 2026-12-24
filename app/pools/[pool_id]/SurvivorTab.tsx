'use client'

// =============================================================
// LAST MAN STANDING — who's left, and who you're backing
// =============================================================
// One club a matchweek, to win. Get it wrong and you're out until the round ends
// and a new one opens.
//
// ## The used-clubs rule is shown, not just enforced
//
// A club can be picked once per round. The database enforces it, but a member
// finding that out by tapping a crest and being refused is a bad screen — so the
// clubs already spent are visibly spent, greyed and unclickable, with the
// matchweek they were used in still attached. That is also the strategy surface:
// what you have left IS the game.
//
// ## Two weeks, not one
//
// From Friday kickoff to Monday night the week you are WATCHING and the week you
// can still PICK are different weeks. This screen used to know only the second,
// so on a live Saturday it announced the club you had lined up for next weekend
// and said nothing about the one playing. `inPlayMatchweek` leads; `openMatchweek`
// is the next decision, and is shown as one.
//
// ## The record is per ROUND, and resets with it
//
// Ryan, 2026-08-30: once the next round is active these reset, so the member can
// see who the clubs are playing again. `readLmsState` reads only the OPEN round,
// so both the used-clubs rule and the history below clear themselves when a new
// round starts — the grid comes back fully live and nothing carries over but
// rounds won.
//
// ## Everyone's picks are a WALL, not two lists
//
// This tab used to end with "Still standing" and "Out" — two lists of names
// that said each member's survival a second time and never showed what anybody
// had actually backed. The mobile app answered it as a grid (`LmsEntriesTab`):
// a member per row, a matchweek per column, a crest per cell. Read DOWN a column
// for this week, ACROSS a row for how somebody got here. This is that grid, and
// it is deliberately the same one — the comparator, the four cell states and the
// three member states are ported rather than reinvented, because two screens
// disagreeing about who is doing well is worse than either answer alone.
//
// ⚠ THE PICKER STAYS INLINE, and that is the one place this diverges from
// mobile. There the grid lives on its own route because a scrollable child
// inside the tab pager cannot get a height. That constraint is React Native's;
// the web has the room, so the mode's main action keeps its one click.
//
// ## Nothing here decides anything
//
// Survival, elimination and round winners all come from `league_lms_settle`.
// This renders the record.
// =============================================================

import { useState, useMemo, useCallback, useEffect, useRef } from 'react'
import { useStickyState } from '@/hooks/useStickyState'
import { Card } from '@/components/ui/Card'
import { Icon } from '@/components/ui/Icon'
import { PersonFace, type FacePerson } from '@/components/avatar/PersonFace'
import {
  lmsPickKey,
  type LmsRound, type LmsSurvivor, type LmsPick, type LmsPickFixture, type LmsRosterEntry,
} from '@/lib/league/lms'
import type { SeasonClub } from '@/lib/league/table'
import {
  decodeLmsHistory,
  type LmsHistoryRound, type LmsHistorySlim, type LmsPastRound,
} from '@/lib/league/lmsHistory'
import type { NextFixture } from '@/lib/league/read'

type Props = {
  poolId: string
  round: LmsRound | null
  survivors: LmsSurvivor[]
  myPicks: LmsPick[]
  /**
   * Every pick the viewer may see — the wall's cells.
   *
   * ⚠ RLS DECIDED THIS, not us. `readLmsState` reads `league_lms_picks` on the
   * user's own client, so migration 086's two policies applied: your picks
   * always, everyone else's only once that matchweek locked. Nothing here
   * filters it again — a filter is not a gate, and a second copy of a policy is
   * a liability.
   */
  allPicks: LmsPick[]
  /** Every live entry in the pool. Ordered here, not by the server. */
  roster: LmsRosterEntry[]
  clubs: SeasonClub[]
  entryId: string | null
  /** The week a pick can still be WRITTEN for. Never the one to narrate with. */
  currentMatchweek: number | null
  /** The week being PLAYED. Null between rounds — that is an answer, not a gap. */
  inPlayMatchweek: number | null
  /** The wall's columns — this round's matchweeks, ascending. */
  matchweeks: number[]
  /**
   * Which of them have locked.
   *
   * ⚠ THE ONLY THING THAT READS AN EMPTY CELL. A missing pick is either sealed
   * or never made, and those are opposite accusations — one is the rule working,
   * the other is a member who did not turn up.
   */
  lockedMatchweeks: number[]
  /** Rounds won this season, per entry. */
  roundsWon: Map<string, number>
  /** The finished rounds, oldest first: the season wall's headings. Their picks load on scroll back. */
  pastRounds: LmsPastRound[]
  /**
   * Who each club plays in the OPEN matchweek. A club missing from the map has
   * no fixture this week — a real state under these rules, not a gap.
   */
  fixtures: Map<string, NextFixture>
  /**
   * The game behind each of the viewer's own picks, keyed by `lmsPickKey` and
   * resolved against that pick's OWN matchweek. Frozen once the week settled, so
   * a pick from three weeks ago keeps the opponent it was made against instead
   * of being re-narrated by whatever the open matchweek now holds.
   */
  pickFixtures: Map<string, LmsPickFixture>
  /** entry_id → the person behind it, for the faces in the picks grid. Missing → initials. */
  faces?: Map<string, FacePerson>
}

export default function SurvivorTab({
  poolId, round, survivors, myPicks, allPicks, roster, clubs, entryId,
  currentMatchweek, inPlayMatchweek, matchweeks, lockedMatchweeks,
  roundsWon, fixtures, pickFixtures, pastRounds, faces,
}: Props) {
  // Sticky, not plain useState: this tab unmounts when the member switches tabs
  // and its initialiser would otherwise re-run against the page-load snapshot,
  // showing the club they backed BEFORE the pick they just made. See the header
  // of useStickyState.
  const [picks, setPicks] = useStickyState<LmsPick[]>(`lms:${poolId}`, myPicks)
  const [saving, setSaving] = useState<string | null>(null)
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  const usedBy = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of picks) m.set(p.club_id, p.matchweek_number)
    return m
  }, [picks])

  /** The pick for the week being played, and the pick for the week still open. */
  const inPlayPick = useMemo(
    () => (inPlayMatchweek === null ? null : picks.find((p) => p.matchweek_number === inPlayMatchweek) ?? null),
    [picks, inPlayMatchweek],
  )
  const openPick = useMemo(
    () => picks.find((p) => p.matchweek_number === currentMatchweek) ?? null,
    [picks, currentMatchweek],
  )

  // One lookup for both the crest and the name. The wall draws a badge per
  // member per matchweek, so a linear `find` per cell is the wrong shape once a
  // round is six weeks long.
  const clubById = useMemo(() => new Map(clubs.map((c) => [c.club_id, c])), [clubs])
  const clubName = useCallback(
    (clubId: string) => clubById.get(clubId)?.club_name ?? 'a club',
    [clubById],
  )
  const clubCrest = useCallback(
    (clubId: string) => clubById.get(clubId)?.crest_url ?? null,
    [clubById],
  )

  /**
   * The game behind a pick, from the server-resolved map.
   *
   * ⚠ NEVER `fixtures.get(pick.club_id)`. That map is the OPEN matchweek's
   * fixture list — right for the picker grid below, wrong for anything already
   * chosen, and using it is what made a locked-in pick appear to change who it
   * was playing every time the season moved on.
   */
  const gameFor = useCallback(
    (pick: LmsPick | null) => (pick ? pickFixtures.get(lmsPickKey(pick)) ?? null : null),
    [pickFixtures],
  )

  /**
   * Every pick in this round, most recent first — the record Ryan asked for:
   * which club, against whom, and how it turned out. Scoped to the open round,
   * like everything else here, so it clears when the next round starts.
   */
  const history = useMemo(
    () => picks.slice().sort((a, b) => b.matchweek_number - a.matchweek_number),
    [picks],
  )

  const me = useMemo(
    () => survivors.find((s) => s.entry_id === entryId) ?? null,
    [survivors, entryId],
  )
  const iAmOut = me?.eliminated_matchweek != null
  /**
   * In the pool but NOT in this round: joined after the round's first matchweek locked, so
   * they wait for the next round (Ryan, 2026-12-15; migration 212 puts anyone who joins BEFORE
   * that lock into the round). Out is not the same as "not in this round" — one is the game,
   * the other is nobody's fault — so they get different sentences, as in the app.
   *
   * ⚠ Before 212 this screen showed such a member the club grid and "Locked in", and the
   * database stored a pick the settle step never judged (68CH7AS2, review R4-02). The pick is
   * refused now; this is the screen saying why before anyone taps.
   */
  const notInRound = entryId != null && me === null

  /**
   * Which of the two week-blocks the status card shows.
   *
   * ⚠ `showInPlay` is NOT simply "a week is in play". A round can open on the
   * matchweek AFTER the one still being played, and there is no pick for a week
   * that predates the round — so the block is skipped rather than rendered as an
   * accusation aimed at somebody who did nothing wrong.
   *
   * `bothWeeks` is what turns the card into two columns. It is deliberately the
   * only thing that does: one block on its own gets the full width, because a
   * half-width lone block reads as something that failed to load.
   */
  const showInPlay = inPlayMatchweek !== null && inPlayMatchweek >= (round?.first_matchweek ?? Infinity)
  const showOpen = currentMatchweek !== null
  const bothWeeks = showInPlay && showOpen

  // Only for the count in the heading. Who is standing is SHOWN by the wall's
  // name column now — a dot per member — rather than listed a second time
  // underneath it, which is how the mobile app says it.
  const standing = survivors.filter((s) => s.eliminated_matchweek === null)

  const choose = useCallback(async (clubId: string) => {
    if (!round || !entryId || currentMatchweek === null) return
    setSaving(clubId)
    setMessage(null)
    try {
      const res = await fetch(`/api/pools/${poolId}/lms-pick`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roundId: round.round_id, entryId, matchweekNumber: currentMatchweek, clubId,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        setMessage({ kind: 'error', text: json.error ?? 'That did not save.' })
      } else {
        setPicks((prev) => [
          ...prev.filter((p) => p.matchweek_number !== currentMatchweek),
          // fixture_id null: the week has not settled, so the opponent is still
          // derived live — the two-state contract from migration 115.
          { round_id: round.round_id, entry_id: entryId, matchweek_number: currentMatchweek, club_id: clubId, result: null, fixture_id: null },
        ])
        setMessage({ kind: 'ok', text: 'Saved. You can change it until an hour before the first kick-off.' })
      }
    } catch {
      setMessage({ kind: 'error', text: 'That did not save — check your connection and try again.' })
    } finally {
      setSaving(null)
    }
  }, [poolId, round, entryId, currentMatchweek])

  if (!round) {
    return (
      <Card padding="lg">
        <div className="text-center py-8">
          <Icon name="flame.fill" size={40} className="mx-auto text-neutral-300 mb-3" />
          <p className="text-sm text-neutral-600 font-medium">No round is running</p>
          <p className="text-xs text-neutral-400 mt-1 max-w-sm mx-auto">
            A round opens with the next matchweek.
          </p>
        </div>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between gap-3 flex-wrap">
        <h2 className="text-lg font-bold text-neutral-900">Round {round.round_number}</h2>
        <p className="text-xs text-neutral-500">
          {standing.length} still standing of {survivors.length}
        </p>
      </div>

      {/* Your state, said in one sentence before anything else.
          ⚠ THE WEEK BEING PLAYED LEADS, and the week still open follows it as a
          separate, separately-labelled decision. They are never the same week —
          a matchweek is in play only once it has LOCKED, and open only while it
          has not — which is exactly why handing this screen one number collapsed
          two different questions into one wrong answer. */}
      <Card padding="md">
        {iAmOut ? (
          <div>
            <p className="text-sm font-semibold text-neutral-900">
              You went out in matchweek {me?.eliminated_matchweek}
            </p>
            <p className="text-xs text-neutral-500 mt-1">
              You&apos;re back in as soon as this round ends — everyone starts the next one level.
            </p>
          </div>
        ) : notInRound ? (
          <div>
            <p className="text-sm font-semibold text-neutral-900">You join the next round</p>
            <p className="text-xs text-neutral-500 mt-1">
              This round started before you did, and everyone in it has already spent clubs.
            </p>
          </div>
        ) : (
          /* NOW AND NEXT, SIDE BY SIDE.

             Ryan, 2026-08-30, on the stacked version: "these can be next to
             each other or one on the left and one on the right — this is now
             and the [other] is coming up or next."

             Stacked, the two blocks read as a list of two equal things, and
             the rule under them has to do all the work of saying which is
             which. Side by side they read as a SEQUENCE — left is the game on,
             right is the one to come — which is the relationship, not just the
             order.

             Two columns only when there ARE two. A lone block spanning half
             the card would look like something failed to load, so the grid
             collapses to one column whenever one side is absent, and on a
             phone always. */
          <div className={`grid gap-3 ${bothWeeks ? 'sm:grid-cols-2 sm:gap-0' : ''}`}>
            {/* IN PLAY — the game on now. Skipped when the round began after
                this week did: there is no pick for a matchweek that predates the
                round, and reading that absence as "you missed it" would alarm
                somebody who did nothing wrong. */}
            {showInPlay && (
              <div className={bothWeeks ? 'sm:pr-5' : undefined}>
                <p className="text-[10px] uppercase tracking-wider text-neutral-500 font-bold mb-0.5">
                  Matchweek {inPlayMatchweek} — in play
                </p>
                {inPlayPick ? (
                  <>
                    {/* THE BADGE, THEN THE NAME — the mobile app's shape. Anyone
                        who follows football reads a crest faster than a word,
                        and this line is the one thing on the tab a member checks
                        on a Saturday. */}
                    <p className="text-sm font-semibold text-neutral-900 flex items-center gap-1.5 flex-wrap">
                      <Crest url={clubCrest(inPlayPick.club_id)} name={clubName(inPlayPick.club_id)} />
                      <span>
                        {clubName(inPlayPick.club_id)}
                        <Fixture game={gameFor(inPlayPick)} />
                      </span>
                    </p>
                    <p className="text-xs text-neutral-500 mt-1">{verdictLine(gameFor(inPlayPick))}</p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-semibold text-neutral-900">You didn&apos;t pick this week</p>
                    <p className="text-xs text-neutral-500 mt-1">
                      No pick is an elimination once the week settles — we won&apos;t choose for you.
                    </p>
                  </>
                )}
              </div>
            )}

            {/* NEXT UP — the decision still to make. "Open" is what the DATABASE
                calls this week; "next up" is what it is to the person reading,
                and beside a week that is already running it is the word that
                carries the sequence. The sentence below still says it can be
                changed, which is the part "open" was doing.

                The rule between them turns with the layout: a line ABOVE when
                stacked, a line to the LEFT when side by side. */}
            {showOpen && (
              <div className={showInPlay
                ? 'pt-3 border-t border-border-default sm:pt-0 sm:pl-5 sm:border-t-0 sm:border-l'
                : undefined}>
                <p className="text-[10px] uppercase tracking-wider text-neutral-500 font-bold mb-0.5">
                  Matchweek {currentMatchweek} — next up
                </p>
                {openPick ? (
                  <>
                    <p className="text-sm font-semibold text-neutral-900 flex items-center gap-1.5 flex-wrap">
                      <Crest url={clubCrest(openPick.club_id)} name={clubName(openPick.club_id)} />
                      <span>
                        {clubName(openPick.club_id)}
                        <Fixture game={gameFor(openPick)} />
                      </span>
                    </p>
                    {/* ⚠ Same resolution as the fixture beside the club name.
                        Asking `fixtures` here and `gameFor` there is two sources
                        for one fact, and they can disagree — a club whose game
                        one map has and the other does not would be shown an
                        opponent above a sentence saying it has no game. */}
                    <p className="text-xs text-neutral-500 mt-1">
                      {verdictLine(gameFor(openPick), { changeable: true })}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-semibold text-neutral-900">You haven&apos;t picked yet</p>
                    <p className="text-xs text-neutral-500 mt-1">
                      No pick means you&apos;re out — we won&apos;t choose for you.
                    </p>
                  </>
                )}
              </div>
            )}

            {/* Nothing playing and nothing open: the season has run out of
                matchweeks. Said plainly rather than left as an empty card. */}
            {!showInPlay && !showOpen && (
              <div>
                <p className="text-sm font-semibold text-neutral-900">No matchweek to pick</p>
                <p className="text-xs text-neutral-500 mt-1">
                  The season has no matchweeks left to play.
                </p>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* The club grid */}
      {!iAmOut && !notInRound && currentMatchweek !== null && entryId && (
        <div>
          <p className="text-[10px] uppercase tracking-wider text-neutral-500 font-bold mb-2">
            Matchweek {currentMatchweek} — pick one to win
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {clubs.map((c) => {
              const usedIn = usedBy.get(c.club_id)
              // The grid is the OPEN week's decision, so "currently selected"
              // means the open week's pick — not the club playing right now,
              // which cannot be changed and is not on offer here.
              const isThisWeek = openPick?.club_id === c.club_id
              const spent = usedIn !== undefined && !isThisWeek
              const fixture = fixtures.get(c.club_id) ?? null
              // ⚠ A club with no fixture cannot be backed to WIN, so it cannot
              // be picked. Until migration 103 it could — and `league_lms_settle`
              // survives an entry whose club had no completed fixture, so a
              // non-playing club was a guaranteed pass. In a blank matchweek
              // everybody could take one and nobody would ever go out.
              const notPlaying = fixture === null
              return (
                <button
                  key={c.club_id}
                  type="button"
                  disabled={spent || notPlaying || saving !== null}
                  onClick={() => choose(c.club_id)}
                  className={`flex items-center gap-2 p-2.5 rounded-chip border-2 text-left transition-all ${
                    isThisWeek
                      ? 'border-primary-600 bg-primary-600/8'
                      : spent || notPlaying
                        ? 'border-neutral-200 bg-neutral-50 opacity-45 cursor-not-allowed'
                        : 'border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50'
                  }`}
                >
                  {c.crest_url && <img src={c.crest_url} alt="" className="w-6 h-6 object-contain shrink-0" />}
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-neutral-900 truncate">{c.club_name}</span>
                    {/* WHO THEY PLAY. The whole decision in this mode is "can
                        this club win THIS week", and until now the screen
                        offered twenty crests and no fixtures — so the answer
                        lived on another tab, or in the member's head.

                        Home and away are named rather than implied by order,
                        because "v" and "at" are doing real work here: a good
                        side away at a rival is a different bet from the same
                        side at home. */}
                    {fixture ? (
                      <span className="block text-[10px] text-neutral-500 truncate">
                        {fixture.isHome ? 'v ' : 'at '}
                        {fixture.opponentName}
                      </span>
                    ) : (
                      // Greyed out AND labelled. A blank space would read as a
                      // loading state; "not playing" is the reason the tile
                      // cannot be tapped, and the reason is the whole point —
                      // what you have left to spend IS the game.
                      <span className="block text-[10px] text-neutral-400 truncate">not playing this week</span>
                    )}
                    {spent && (
                      <span className="block text-[10px] text-neutral-500">used in MW {usedIn}</span>
                    )}
                  </span>
                </button>
              )
            })}
          </div>
          <p className="text-xs text-neutral-400 mt-2">
            One club per round — once you&apos;ve used them, they&apos;re gone until the next round.
            Clubs with no game this matchweek can&apos;t be picked.
          </p>
        </div>
      )}

      {message && (
        <p className={`text-sm ${message.kind === 'ok' ? 'text-green-text' : 'text-red-text'}`} role="status">
          {message.text}
        </p>
      )}

      {/* YOUR ROUND SO FAR — the record, and the answer to "why am I still in".
          A club on its own does not explain a week: "Arsenal" is not the story,
          "Arsenal beat Fulham 2-1" is. Until migration 115 the opponent was
          re-derived from whichever matchweek happened to be open, so this list
          could not be written at all — every row would have narrated an old pick
          with next weekend's fixture.

          Scoped to the OPEN round, like the used-clubs rule above it. When the
          next round starts this clears and the grid comes back fully live. */}
      {history.length > 0 && (
        <Card padding="none" className="overflow-hidden">
          <div className="px-4 py-2.5 bg-neutral-50 text-[10px] uppercase tracking-wider text-neutral-500 font-bold">
            Your round {round.round_number} so far
          </div>
          <ul>
            {history.map((p) => {
              const game = gameFor(p)
              return (
                <li
                  key={p.matchweek_number}
                  className="px-4 py-2.5 border-t border-border-default flex items-center justify-between gap-3"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-neutral-900 truncate">
                      MW {p.matchweek_number} — {clubName(p.club_id)}
                    </span>
                    <span className="block text-[11px] text-neutral-500 truncate">
                      {game
                        ? `${game.isHome ? 'v' : 'at'} ${game.opponentName}${
                            game.isCompleted && game.clubGoals != null && game.opponentGoals != null
                              ? ` ${game.clubGoals}–${game.opponentGoals}`
                              : ''
                          }`
                        : 'No game that matchweek'}
                    </span>
                  </span>
                  <span className={`text-xs shrink-0 font-semibold ${
                    p.result === 'survived' ? 'text-green-text'
                      : p.result === 'eliminated' ? 'text-red-text'
                        : 'text-neutral-400'
                  }`}>
                    {p.result === 'survived' ? 'Survived' : p.result === 'eliminated' ? 'Out' : 'Not settled'}
                  </span>
                </li>
              )
            })}
          </ul>
        </Card>
      )}

      {/* EVERYONE'S PICKS — the wall, and what replaced the two name lists that
          used to sit here. A member per row, a matchweek per column, a crest in
          each cell. This mode's whole story is who backed what and when it went
          wrong, and that is a grid, not a list: you read DOWN a column to see
          the week and ACROSS a row to see how somebody got here.

          The lists it replaced said each member's survival a second time —
          "Still standing" over a name the wall already marks with a green dot.
          The ranked view of the same people is the Leaderboard tab's job. */}
      <PicksWall
        poolId={poolId}
        pastRounds={pastRounds}
        roster={roster}
        picks={allPicks}
        matchweeks={matchweeks}
        lockedMatchweeks={lockedMatchweeks}
        roundNumber={round.round_number}
        inPlayMatchweek={inPlayMatchweek}
        entryId={entryId}
        roundsWon={roundsWon}
        clubName={clubName}
        clubCrest={clubCrest}
        faces={faces}
      />

      <p className="text-xs text-neutral-400">
        When one player is left the round ends and a new one opens with everyone back in.
        Your season score is rounds won.
      </p>
    </div>
  )
}

// The wall's geometry. A row has to clear a 34px badge with air around it, and
// the name column has to hold a real display name without truncating every one.
const ROW_H = 44
const HEAD_H = 31
const CELL_W = 56
/**
 * The frozen name column.
 *
 * Narrower on a phone: at 176px it ate 47% of a 375px viewport and left the
 * weeks — the thing you came to read — in a third of the screen. The mobile app
 * runs 112px for the same reason, and gets the room back on a desktop browser
 * where there is room to give.
 */
// ⚠ FACES IN THE NAMES COLUMN, ON A TINT (Ryan, 2026-12-23: "add faces to the website's picks grid",
// then option B, "first names on the tinted column"). The column sits on `bg-surface-tertiary` — the
// palette's mist in BOTH themes, the app's `mist` — so the people read as people and the crests as
// clubs. ⚠ NOT `bg-neutral-100`: in dark mode that token is the card's own colour and the tint vanishes.
// On a phone: dot, face with the FIRST name under it, trophy — the app's grid. 124px could not hold
// a face beside a full name. From `sm`: the full name beside the face, as before.
const NAME_COL = 'w-[116px] sm:w-[200px]'
/** The trophy count and the phone's first name: one name for the size, so it is written once. */
const NAME_TINY = 'text-[9px] font-bold'

/** "Aisha K" → "Aisha". The full name stays in the row for screen readers. */
function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name
}

/** A member's cell in one matchweek, resolved to one of five states. */
type CellState =
  /** A club, with its result once settled. `ring`: they took this round, and this was their last week in it. */
  | { kind: 'pick'; name: string; crest: string | null; result: 'survived' | 'eliminated' | null; ring?: boolean }
  /** Their club is hidden from you — the week has not locked. */
  | { kind: 'sealed' }
  /** They were already out, or never in the round. Nothing was owed. */
  | { kind: 'gone' }
  /** Nothing picked, and nothing hiding it. */
  | { kind: 'none'; ring?: boolean }
  /** An earlier round whose picks have not arrived yet; `active` while they are on their way. */
  | { kind: 'loading'; active: boolean }

/** The round headings above the matchweeks, once there are earlier rounds to head. */
const BAND_H = 24
/** The headings' and matchweek labels' type: tiny, bold, spaced. */
const MICRO = 'text-[9px] font-bold tracking-wider'

/** Finished rounds' picks, per pool and newest finished round. A finished round never changes. */
const historyCache = new Map<string, LmsHistoryRound[]>()

/**
 * EVERYONE'S PICKS, as a grid — the whole season (Ryan, 2026-12-23, option B).
 *
 * A column per matchweek, grouped under its round, oldest left; it opens on the current round. The
 * earlier rounds' headings and empty columns come with the page (`pastRounds`), so nothing jumps; their
 * picks are fetched once any of those columns comes into view (`/lms/history`) and kept.
 *
 * ⚠ WHAT IS MISSING FROM `picks` IS NOT NOTHING. The current round's rows arrive already gated by
 * migration 086's policies — your own always, everyone else's only once that matchweek has LOCKED — so
 * an absent cell is ambiguous by construction, and `lockedMatchweeks` is the only thing that resolves
 * it. Rendering sealed and never-picked the same way would accuse half the pool of not turning up.
 * Every week of an earlier round has locked, so there an absent pick is a missing pick.
 *
 * Ported from `LmsEntriesTab` on mobile, down to the cell states and the ordering, because two screens
 * disagreeing about who is doing well is worse than either answer on its own.
 */
function PicksWall({
  poolId, pastRounds, roster, picks, matchweeks, lockedMatchweeks, roundNumber, inPlayMatchweek, entryId,
  roundsWon, clubName, clubCrest, faces,
}: {
  poolId: string
  pastRounds: LmsPastRound[]
  roster: LmsRosterEntry[]
  picks: LmsPick[]
  matchweeks: number[]
  lockedMatchweeks: number[]
  roundNumber: number
  inPlayMatchweek: number | null
  entryId: string | null
  roundsWon: Map<string, number>
  clubName: (clubId: string) => string
  clubCrest: (clubId: string) => string | null
  faces?: Map<string, FacePerson>
}) {
  const locked = useMemo(() => new Set(lockedMatchweeks), [lockedMatchweeks])
  const byCell = useMemo(() => {
    const m = new Map<string, LmsPick>()
    for (const p of picks) m.set(`${p.entry_id}:${p.matchweek_number}`, p)
    return m
  }, [picks])

  /**
   * Standing above out, then whoever lasted longer, then by name.
   *
   * ⚠ Byte-for-byte the mobile wall's comparator, and it must stay that way.
   * The same eight people in two different orders on two devices is a bug the
   * user finds before we do.
   */
  const members = useMemo(
    () =>
      [...roster].sort((a, b) => {
        const g = (m: LmsRosterEntry) => (!m.inRound ? 2 : m.eliminatedMatchweek === null ? 0 : 1)
        if (g(a) !== g(b)) return g(a) - g(b)
        if ((a.eliminatedMatchweek ?? 0) !== (b.eliminatedMatchweek ?? 0)) {
          return (b.eliminatedMatchweek ?? 0) - (a.eliminatedMatchweek ?? 0)
        }
        return a.name.localeCompare(b.name)
      }),
    [roster],
  )

  /** The scrolling weeks — read to open on the newest one and to see when earlier rounds come into view. */
  const scrollRef = useRef<HTMLDivElement>(null)

  // ── the earlier rounds ──────────────────────────────────────────────────────────────────────
  const through = pastRounds.length > 0 ? pastRounds[pastRounds.length - 1].round_number : 0
  const cacheKey = `${poolId}:${through}`
  const [history, setHistory] = useState<LmsHistoryRound[] | null>(() => historyCache.get(cacheKey) ?? null)
  const [historyFailed, setHistoryFailed] = useState(false)
  const [historyLoading, setHistoryLoading] = useState(false)
  const asked = useRef(false)
  const pastWidth = pastRounds.reduce((w, r) => w + (r.last_matchweek - r.first_matchweek + 1) * CELL_W, 0)

  const loadHistory = useCallback(() => {
    if (asked.current || history || through === 0) return
    asked.current = true
    setHistoryFailed(false)
    setHistoryLoading(true)
    fetch(`/api/pools/${poolId}/lms/history?through=${through}`)
      .then((r) => (r.ok ? (r.json() as Promise<LmsHistorySlim>) : Promise.reject(new Error(`${r.status}`))))
      .then((slim) => {
        const rounds = decodeLmsHistory(slim)
        historyCache.set(cacheKey, rounds)
        setHistory(rounds)
      })
      .catch((e) => {
        console.error('[lms wall] earlier rounds failed:', e)
        asked.current = false
        setHistoryFailed(true)
      })
      .finally(() => setHistoryLoading(false))
  }, [history, through, poolId, cacheKey])

  /**
   * Earlier rounds load once a whole earlier matchweek is in view: at once on a wide screen, on a
   * phone when the member swipes back. ⚠ A WHOLE COLUMN, not any of one: a three-week round leaves the
   * edge of the last earlier week peeking in on a phone, and that alone should not cost a download.
   */
  const loadIfInView = useCallback(() => {
    const el = scrollRef.current
    if (el && pastWidth - el.scrollLeft >= CELL_W) loadHistory()
  }, [pastWidth, loadHistory])
  const loadIfInViewRef = useRef(loadIfInView)
  useEffect(() => {
    loadIfInViewRef.current = loadIfInView
  }, [loadIfInView])

  /**
   * THE NEWEST MATCHWEEK IS THE ONE YOU CAME TO READ, so the wall opens showing
   * it.
   *
   * Columns run oldest-left, which is the only order a season reads in — but it
   * means the week that just happened is the one that scrolls off.
   *
   * ⚠ Set on the ELEMENT, not via `scrollIntoView`. Scrolling a child into view
   * walks up the ancestor chain and moves the PAGE too, which would jump the
   * member past the status card and their own picker to get here.
   *
   * Re-runs when a column is added — a new column arriving should bring the
   * view with it. Then, on a screen wide enough to show earlier rounds already,
   * their picks are asked for.
   */
  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollLeft = el.scrollWidth
    loadIfInViewRef.current()
  }, [matchweeks.length, pastRounds.length])

  const pastByNumber = useMemo(() => new Map((history ?? []).map((r) => [r.roundNumber, r])), [history])

  /** Every column, oldest first: each earlier round's matchweeks, then this round's. */
  const cols = useMemo(
    () => [
      ...pastRounds.flatMap((r) =>
        Array.from({ length: r.last_matchweek - r.first_matchweek + 1 }, (_, i) => ({
          key: `p${r.round_number}:${r.first_matchweek + i}`,
          mw: r.first_matchweek + i,
          round: r.round_number,
          past: true,
          divider: i === 0 && r.round_number !== pastRounds[0].round_number,
        })),
      ),
      ...matchweeks.map((mw, i) => ({ key: `c:${mw}`, mw, round: roundNumber, past: false, divider: i === 0 && pastRounds.length > 0 })),
    ],
    [pastRounds, matchweeks, roundNumber],
  )

  const cellFor = useCallback(
    (member: LmsRosterEntry, mw: number): CellState => {
      const pick = byCell.get(`${member.entry_id}:${mw}`)
      if (pick) return { kind: 'pick', name: clubName(pick.club_id), crest: clubCrest(pick.club_id), result: pick.result }
      if (!member.inRound) return { kind: 'gone' }
      // Out already: no pick was owed for a week they never played.
      if (member.eliminatedMatchweek !== null && mw > member.eliminatedMatchweek) {
        return { kind: 'gone' }
      }
      if (!locked.has(mw)) return { kind: 'sealed' }
      return { kind: 'none' }
    },
    [byCell, locked, clubName, clubCrest],
  )

  /** An earlier round's cell. Every week of it locked, so an absent pick is a missing pick. */
  const pastCellFor = useCallback(
    (member: LmsRosterEntry, roundN: number, mw: number): CellState => {
      const r = pastByNumber.get(roundN)
      if (!r) return { kind: 'loading', active: historyLoading }
      const s = r.survivors.get(member.entry_id)
      const pick = r.picks.get(`${member.entry_id}:${mw}`)
      // The gold ring: they took the round, on the last week they played in it.
      const ring = !!s?.won && mw === (s.out ?? r.lastMatchweek)
      if (pick) return { kind: 'pick', name: pick.name, crest: pick.crest, result: pick.result, ring }
      if (!s) return { kind: 'gone' }
      if (s.out !== null && mw > s.out) return { kind: 'gone' }
      return { kind: 'none', ring }
    },
    [pastByNumber, historyLoading],
  )

  if (matchweeks.length === 0 && pastRounds.length === 0) {
    return (
      <div>
        <p className="text-[10px] uppercase tracking-wider text-neutral-500 font-bold mb-2">
          Everyone&apos;s picks
        </p>
        <p className="text-xs text-neutral-500">
          Nothing to show until the round&apos;s first matchweek opens.
        </p>
      </div>
    )
  }

  const hasPast = pastRounds.length > 0
  const wonBy = (m: (typeof members)[number]) => roundsWon.get(m.entry_id) ?? m.roundsWon
  // ⚠ THE TROPHIES STAND IN ONE COLUMN (Ryan, 2026-12-23), at the names column's right edge: the
  // name takes the room and truncates, and the trophy keeps a fixed slot that fits "×12" (28px),
  // icon on the left. Held only when somebody has won a round.
  const trophySlot = members.some((m) => wonBy(m) > 0)

  return (
    <div>
      <p className="text-[10px] uppercase tracking-wider text-neutral-500 font-bold mb-2">
        {hasPast ? <>Everyone&apos;s picks — the season</> : <>Everyone&apos;s picks — round {roundNumber}</>}
      </p>

      <Card padding="none" className="overflow-hidden">
        <div className="flex">
          {/* Names stay put; only the weeks scroll. A member's row has to stay
              findable across a whole season. */}
          <div className={`shrink-0 border-r border-border-default bg-surface-tertiary ${NAME_COL}`}>
            <div style={{ height: HEAD_H + (hasPast ? BAND_H : 0) }} />
            {members.map((m) => (
              <div
                key={m.entry_id}
                className={`flex items-center gap-1.5 pl-3 pr-2 ${
                  m.entry_id === entryId ? 'bg-primary-600/6' : ''
                }`}
                style={{ height: ROW_H }}
              >
                <StateDot member={m} />
                <span className="shrink-0 w-[44px] sm:w-auto flex flex-col items-center gap-0.5">
                  <PersonFace
                    // Initials from the name the row shows; an entry with no person on the page keys
                    // its colour on the entry, which only happens before the board loads.
                    person={{ ...(faces?.get(m.entry_id) ?? { user_id: m.entry_id }), full_name: m.name }}
                    size={24}
                  />
                  <span
                    aria-hidden
                    className={`sm:hidden block max-w-full truncate leading-none ${NAME_TINY} ${
                      m.eliminatedMatchweek === null ? 'text-neutral-900' : 'text-neutral-500'
                    }`}
                  >
                    {firstName(m.name)}
                  </span>
                </span>
                <span
                  className={`hidden sm:block min-w-0 flex-1 text-xs font-semibold truncate ${
                    m.eliminatedMatchweek === null ? 'text-neutral-900' : 'text-neutral-500'
                  }`}
                >
                  {m.name}
                </span>
                <span className="sr-only sm:hidden">{m.name}</span>
                {/* The trophy is the season's score: rounds won. */}
                {trophySlot && (
                  <span className="shrink-0 w-[28px] flex">
                    {wonBy(m) > 0 && (
                      <span
                        className="flex items-center gap-0.5 text-gold-text"
                        title={`${wonBy(m)} round(s) won`}
                      >
                        <Icon name="trophy.fill" size={10} />
                        {wonBy(m) > 1 && <span className={NAME_TINY}>×{wonBy(m)}</span>}
                      </span>
                    )}
                  </span>
                )}
              </div>
            ))}
          </div>

          {/* ⚠ `flex-1 min-w-0` BOTH. Without flex-1 the region is only as
              wide as its columns, so the current-user row tint stopped a
              third of the way across the card. Without min-w-0 a flex child
              refuses to shrink below its content and scrolls the PAGE
              sideways instead of scrolling itself.

              ⚠ AND THE CELLS DO NOT GROW: `min-w-full` on the thing the rows
              live in, so the columns stay packed at CELL_W and the row's
              background covers the rest. */}
          <div ref={scrollRef} onScroll={hasPast ? loadIfInView : undefined} className="overflow-x-auto flex-1 min-w-0">
            <div className="min-w-full w-max">
              {hasPast && (
                <div className="flex items-end" style={{ height: BAND_H }}>
                  {pastRounds.map((r) => {
                    const span = r.last_matchweek - r.first_matchweek + 1
                    return (
                      <div
                        key={r.round_number}
                        // ⚠ `bg-surface-tertiary` (mist in both themes, as the app's bands): `bg-neutral-100`
                        // is the card's own colour in dark mode, and the past headings had no backing there.
                        className={`mx-px flex items-center justify-center gap-0.5 h-[20px] rounded-inset bg-surface-tertiary text-neutral-500 whitespace-nowrap overflow-hidden ${MICRO}`}
                        style={{ width: span * CELL_W - 2 }}
                        title={`Round ${r.round_number}: ${r.winners} won`}
                      >
                        {span > 1 ? `Round ${r.round_number}` : `R${r.round_number}`}
                        <Icon name="trophy.fill" size={8} className="text-gold-text" />
                        {r.winners}
                      </div>
                    )
                  })}
                  {matchweeks.length > 0 && (
                    <div
                      className={`mx-px flex items-center justify-center h-[20px] rounded-inset bg-primary-600/10 text-primary-text whitespace-nowrap ${MICRO}`}
                      style={{ width: matchweeks.length * CELL_W - 2 }}
                    >
                      Round {roundNumber}
                    </div>
                  )}
                </div>
              )}
              <div className="flex" style={{ height: HEAD_H }}>
                {cols.map((c) => (
                  <div
                    key={c.key}
                    className={`flex items-center justify-center ${MICRO} ${
                      !c.past && c.mw === inPlayMatchweek ? 'text-primary-text' : 'text-neutral-500'
                    } ${c.divider ? 'border-l-2 border-border-default' : ''}`}
                    style={{ width: CELL_W }}
                  >
                    MW{c.mw}
                  </div>
                ))}
              </div>

              {members.map((m) => (
                <div
                  key={m.entry_id}
                  className={`flex ${m.entry_id === entryId ? 'bg-primary-600/6' : ''}`}
                  style={{ height: ROW_H }}
                >
                  {cols.map((c) => (
                    <WallCell
                      key={c.key}
                      cell={c.past ? pastCellFor(m, c.round, c.mw) : cellFor(m, c.mw)}
                      divider={c.divider}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </Card>

      {historyFailed && (
        <button type="button" onClick={loadHistory} className="mt-2 text-xs font-semibold text-primary-text">
          Earlier rounds didn&apos;t load. Try again
        </button>
      )}
      <p className="text-xs text-neutral-400 mt-2">
        Clubs stay hidden until their matchweek locks — otherwise the pool could copy the best
        player.
      </p>
    </div>
  )
}

/** A colour before any words — the row's state readable at a glance down the list. */
function StateDot({ member }: { member: LmsRosterEntry }) {
  // ⚠ THREE STATES, NOT TWO. Grey is somebody who joined after the round opened,
  // and it must never be the red of an elimination: that would accuse them of
  // losing a round they were never allowed to play.
  const tone = !member.inRound
    ? 'bg-neutral-400'
    : member.eliminatedMatchweek === null
      ? 'bg-success-600'
      : 'bg-danger-600'
  return <span className={`shrink-0 w-[7px] h-[7px] rounded-pill ${tone}`} />
}

function WallCell({ cell, divider = false }: { cell: CellState; divider?: boolean }) {
  // A thin rule before the first matchweek of each round.
  const base = `flex items-center justify-center ${divider ? 'border-l-2 border-border-default' : ''}`
  /** A round's winner, on the last week they played in it: a gold ring (Ryan, 2026-12-23). */
  const ringStyle = (ring?: boolean) => (ring ? { boxShadow: '0 0 0 2px rgba(183,121,31,0.6)' } : undefined)

  if (cell.kind === 'loading') {
    return (
      <div className={base} style={{ width: CELL_W, height: ROW_H }}>
        <span className={`w-6 h-6 rounded-pill bg-neutral-100 ${cell.active ? 'animate-pulse motion-reduce:animate-none' : ''}`} />
      </div>
    )
  }

  if (cell.kind === 'sealed') {
    return (
      <div className={base} style={{ width: CELL_W, height: ROW_H }} title="Hidden until this matchweek locks">
        <Icon name="lock.fill" size={11} className="text-neutral-400" />
      </div>
    )
  }

  if (cell.kind === 'gone') {
    return (
      <div className={base} style={{ width: CELL_W, height: ROW_H }}>
        <span className="text-neutral-300 text-sm leading-none">·</span>
      </div>
    )
  }

  // ⚠ A locked week with no pick is a real, costly fact — it is how you go out
  // without ever being beaten — so it is marked rather than left blank.
  if (cell.kind === 'none') {
    return (
      <div className={base} style={{ width: CELL_W, height: ROW_H }} title="No pick that matchweek">
        <span className="w-[34px] h-[34px] rounded-pill flex items-center justify-center" style={ringStyle(cell.ring)}>
          <Icon name="xmark" size={10} className="text-neutral-400" />
        </span>
      </div>
    )
  }

  const tint =
    cell.result === 'survived'
      ? 'bg-success-600/14'
      : cell.result === 'eliminated'
        ? 'bg-danger-600/14'
        : ''

  return (
    <div className={base} style={{ width: CELL_W, height: ROW_H }}>
      <span
        className={`w-[34px] h-[34px] rounded-pill flex items-center justify-center ${tint}`}
        style={ringStyle(cell.ring)}
        title={cell.ring ? `${cell.name} — won the round` : cell.name}
      >
        {cell.crest ? (
          <img src={cell.crest} alt={cell.name} className="w-6 h-6 object-contain" />
        ) : (
          // ⚠ `crest_url` is nullable. An abbreviation beats a blank, which would
          // read as a cell where nobody picked.
          <span className="text-[9px] font-bold text-neutral-900">
            {cell.name.slice(0, 3).toUpperCase()}
          </span>
        )}
      </span>
    </div>
  )
}

/**
 * A club's badge, at text size.
 *
 * Renders nothing without a URL rather than a placeholder box: the club's name
 * is always beside it, so a missing crest costs nothing, and `crest_url` is
 * nullable in this feed.
 */
function Crest({ url, name }: { url: string | null; name: string }) {
  if (!url) return null
  return <img src={url} alt={name} className="w-5 h-5 object-contain shrink-0" />
}

/**
 * The opponent, on the same line as the club.
 *
 * Home and away are NAMED rather than implied by order — "v" and "at" are doing
 * real work in this mode, because a good side away at a rival is a different bet
 * from the same side at home. Renders nothing when there is no game: a club with
 * no fixture is a real state under these rules, and the sentence beneath says so
 * in full rather than leaving a dash to be interpreted.
 */
function Fixture({ game }: { game: LmsPickFixture | null }) {
  if (!game) return null
  return (
    <span className="font-normal text-neutral-500">
      {' '}— {game.isHome ? 'v' : 'at'} {game.opponentName}
      {game.isCompleted && game.clubGoals != null && game.opponentGoals != null && (
        <span className="text-neutral-900 font-semibold">
          {' '}{game.clubGoals}–{game.opponentGoals}
        </span>
      )}
    </span>
  )
}

/**
 * What has to happen, or what already did, for the week being played.
 *
 * The score is shown but the VERDICT is not claimed here — survival comes from
 * `league_lms_settle` and only from there. A club that has won is "so far so
 * good", never "you survived": the week is not over until the engine says it is,
 * and a screen that calls it early is a screen that can be wrong.
 */
function verdictLine(game: LmsPickFixture | null, opts: { changeable?: boolean } = {}): string {
  const yetToPlay = opts.changeable
    ? 'They have to win. A draw is not enough — you can change it until an hour before the first kick-off.'
    : 'They have to win. A draw is not enough.'
  if (!game) {
    return 'They have no game this matchweek, so you go through — you cannot be beaten by a match that was not played.'
  }
  // Not settled yet, or settled with no scoreline to read: either way the ask is
  // unchanged, so it is one branch rather than two identical ones.
  if (!game.isCompleted || game.clubGoals == null || game.opponentGoals == null) return yetToPlay
  if (game.clubGoals > game.opponentGoals) return 'They won — so far so good. The week settles once every game is in.'
  return 'They didn’t win, so this one is gone once the week settles. A draw is not enough.'
}
