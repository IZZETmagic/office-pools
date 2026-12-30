'use client'

// =============================================================
// THE DECISION — one settled duel, told properly
// =============================================================
// The Fight Night "06 Decision" card. Plan:
// drafts/2026-08-31_showdown_duel_recap_plan.md
//
// ## ⚠ THIS HAS TO BE WORTH OPENING WHEN YOU LOST
//
// The mockup is the winner's view. If only wins get a well-made card, half the
// pool learns that Skip is the right button — quietly, and nobody would ever
// report it. That is the SYMMETRY gate failing, and it is the one this design
// can actually fail.
//
// So a loss gets the same structure, the same decisive-fixture line, the same
// record. What it does NOT get is consolation. Stating a defeat plainly is
// respect; dressing it up is what produces the bad feeling the product exists
// to avoid. There is no "unlucky!", no "so close!", no softening adverb.
//
// ## ⚠ "WHAT IT MOVED" MUST BE WILLING TO SAY NOTHING MOVED
//
// Win and stay 4th and it says 4th. A block that only ever reports good news is
// not a record, it is a slot machine.
// =============================================================

import { useState } from 'react'
import Link from 'next/link'

import { Avatar, type AvatarPerson } from '@/components/ui/Avatar'
import { ChipResults } from '@/components/showdown/ChipResults'
import type { chipResults } from '@/lib/league/duelChips'
import { avatarColor, duelColourIndices, AVATAR_GRADIENTS } from '@/lib/design/avatarGradient'
import type {
  DuelScoreline, DuelVerdict, DuelFormResult,
} from '@/lib/league/duelVerdict'

/** A fixture, as the card names one: two badges, with names as the fallback. */
export type FixtureBadge = {
  home: { name: string; crest: string | null }
  away: { name: string; crest: string | null }
}

type Side = {
  /**
   * ⚠ NOT "you" or "them" — the entry's own id, which every viewer agrees on. It is what
   * `duelColourIndices` breaks a colour tie with, and keying that off the viewer would show
   * the two participants each other's colours changed.
   */
  entryId: string
  name: string
  person: AvatarPerson | null
}

/**
 * "Monday" — or a date once it is old enough for a weekday to be ambiguous.
 *
 * ⚠ Formatted in the CLIENT, deliberately. This component is `'use client'`, so
 * `toLocaleDateString` runs in the reader's timezone. Formatting it on the
 * server would stamp UTC and tell somebody in Bermuda that a Sunday-night
 * message was posted on Monday — the frozen-UTC bug `LocalTime` exists to fix.
 */
function dayOf(iso: string): string {
  const d = new Date(iso)
  const days = (Date.now() - d.getTime()) / 86_400_000
  return days <= 6
    ? d.toLocaleDateString(undefined, { weekday: 'long' })
    : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

/** 1st, 2nd, 3rd, 4th… including the 11th/12th/13th exceptions. */
function ordinal(n: number): string {
  const rem100 = n % 100
  if (rem100 >= 11 && rem100 <= 13) return `${n}th`
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`
}

/**
 * Share the result.
 *
 * ⚠ IT SHARES A LINK, NOT AN IMAGE, AND THAT IS WHY IT IS SAFE TODAY. The page
 * behind this URL is membership-gated — a non-member gets a 404 — so the banter
 * quote cannot leave the pool by this route no matter who the link is sent to.
 *
 * ⚠ THAT PROTECTION DISAPPEARS THE DAY AN OG IMAGE EXISTS. An `opengraph-image`
 * renders the card into a picture that unfurls in any chat app, to anybody, with
 * no membership check at all. Ryan's rule (2026-08-31) applies there: the quote
 * does NOT go in it. Whoever builds that is reading this comment, not the plan
 * doc.
 *
 * `navigator.share` where it exists — a phone's own sheet is better than
 * anything here — and a clipboard copy everywhere else.
 */
function ShareButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false)
  const share = async () => {
    const absolute = typeof window === 'undefined' ? url : new URL(url, window.location.origin).toString()
    if (navigator.share) {
      // A cancelled share rejects. That is the member changing their mind, not
      // a failure, so it must not surface as one.
      try { await navigator.share({ url: absolute }); return } catch { return }
    }
    try {
      await navigator.clipboard.writeText(absolute)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // No clipboard permission and no share sheet. Say nothing rather than
      // claiming a copy that did not happen.
    }
  }
  return (
    <button
      type="button"
      onClick={share}
      className="rounded-pill bg-accent-400 text-neutral-900 t-caption py-3.5
                 hover:bg-accent-300 active:bg-accent-500 transition-colors"
    >
      {copied ? 'Link copied' : 'Share the result'}
    </button>
  )
}

/**
 * Just the circle. The NAME is rendered on its own row below the scoreline —
 * see the layout note where it is used — so this no longer carries one.
 */
/**
 * A fixture as two badges. ⚠ The club NAME is the fallback, not decoration —
 * `crest_url` is nullable in the feed, and a blank where a badge should be is
 * worse than the two words.
 */
function Fixture({ fixture }: { fixture: FixtureBadge }) {
  const side = (c: { name: string; crest: string | null }) =>
    c.crest
      // eslint-disable-next-line @next/next/no-img-element
      ? <img src={c.crest} alt={c.name} title={c.name} className="w-5 h-5 object-contain" />
      : <span className="t-detail text-white/70">{c.name}</span>
  return (
    <span className="flex items-center gap-1.5">
      {side(fixture.home)}
      <span className="t-detail text-white/30">v</span>
      {side(fixture.away)}
    </span>
  )
}

/**
 * The run, as dots rather than words — oldest left, and the MOST RECENT PULSES
 * because it is the one this page is about.
 *
 * ⚠ Same colours as the season table's form guide, and deliberately not the
 * tier ramp `formDots.ts` uses: that one colours PICK ACCURACY, and one strip
 * of dots meaning two different things on two screens is the drift that file
 * exists to prevent.
 */
function FormRun({ form, streak }: {
  form: DuelFormResult[]
  /** The run these dots describe — the TEXT equivalent, see below. */
  streak: { outcome: 'won' | 'lost' | 'tied'; run: number } | null
}) {
  const tone = (r: DuelFormResult) =>
    r === 'won' ? 'bg-success-400'
      : r === 'lost' ? 'bg-danger-400'
        : r === 'tied' ? 'bg-white/35' : 'border border-white/30'

  // ⚠ THE DOTS ARE `aria-hidden`, so without this a screen reader gets an empty
  // row labelled "Run". Coloured circles carry no meaning to anything that
  // cannot see colour, and the streak sentence — which this row REPLACED
  // visually — is exactly the text equivalent. Nothing is lost, it just moved
  // to where only some readers need it.
  const label = streak
    ? `${streak.run} ${streak.outcome === 'won' ? 'win' : streak.outcome === 'lost' ? 'defeat' : 'draw'}${
        streak.run === 1 ? '' : streak.outcome === 'lost' ? 's' : 's'} in a row`
    : 'No settled duels yet'

  return (
    <span className="flex gap-1.5 justify-end" role="img" aria-label={label}>
      {form.map((r, i) => {
        const latest = i === form.length - 1
        return (
          <span key={i} className="relative flex w-2.5 h-2.5" aria-hidden="true">
            {latest && (
              <span className={`absolute inline-flex w-full h-full rounded-pill opacity-75
                                animate-ping motion-reduce:hidden ${tone(r)}`} />
            )}
            <span className={`relative inline-flex w-2.5 h-2.5 rounded-pill ${tone(r)}`} />
          </span>
        )
      })}
    </span>
  )
}

function Face({ side, dim }: { side: Side; dim: boolean }) {
  const ring = side.person ? avatarColor(side.person.user_id, side.person.avatar_colour) : 'rgba(255,255,255,0.2)'
  return (
    <span
      className={`w-14 h-14 sm:w-16 sm:h-16 rounded-pill shrink-0 ${dim ? 'opacity-55' : ''}`}
      style={{ boxShadow: `0 0 0 3px color-mix(in srgb, ${ring} 45%, transparent)` }}
    >
      {side.person
        ? <Avatar person={side.person} size={64} />
        : <span className="block w-14 h-14 sm:w-16 sm:h-16 rounded-pill bg-white/10" aria-hidden="true" />}
    </span>
  )
}

/**
 * One labelled row. Shared by "How it went" and "What it moved" — the two
 * blocks are deliberately the same shape, so the page reads as result, then
 * how, then consequences, rather than as a wall of prose followed by a table.
 */
function StatRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 border-t border-white/10">
      <span className="t-body text-white/70">{label}</span>
      <span className="t-num t-num-extrabold text-white text-right">{children}</span>
    </div>
  )
}

export function DuelDecision({
  poolId, poolName, matchweek, verdict, paid, scoreline, decisiveFixture, you, them, record, quote,
  position, shareUrl, bestCall, topOfWeek, streak, form, chips, roomTaken,
}: {
  /** The chips on this duel and what each one did. Empty when nobody played one. */
  chips: ReturnType<typeof chipResults>
  /**
   * One side's score was the pool's middle score. ⚠ THE BIG NUMBERS ARE THEN POINTS: fixtures won would
   * describe two sheets, and this duel was not settled by two sheets.
   */
  roomTaken: boolean
  poolId: string
  poolName: string
  matchweek: number
  verdict: DuelVerdict
  /** What this duel paid you, from the row. */
  paid: number
  scoreline: DuelScoreline
  /** The fixture that decided it, or null when no single one did. */
  decisiveFixture: FixtureBadge | null
  you: Side
  them: Side | null
  record: { won: number; drawn: number; lost: number } | null
  /**
   * The opponent's last typed word before kickoff, when there was one.
   *
   * ⚠ OMIT THIS FROM ANYTHING SHARED — Ryan, 2026-08-31. Quoting somebody
   * inside the pool they posted in is the joke working. Putting their words on
   * a card that leaves the pool republishes them somewhere they did not post,
   * they cannot consent at the moment it happens, and they are not the one
   * pressing the button. When the share image lands (`next/og`, v2), this block
   * does not go in it.
   */
  quote: { content: string; author: string; at: string } | null
  /**
   * Position in the pool table, after and before this matchweek settled.
   *
   * ⚠ Both may be null — a pool that has never settled a matchweek has no
   * previous rank, and the row shows the current position with no arrow rather
   * than inventing a move.
   */
  position: { now: number | null; before: number | null }
  /** Path to this page. See the share note on the button. */
  shareUrl: string
  /** The fixture you gained most on — not the same as the decisive one. */
  bestCall: FixtureBadge | null
  /** The best weekly score in the whole pool, for context. */
  topOfWeek: { name: string; points: number } | null
  /** The run this result is part of. `run` of 1 is not worth saying. */
  streak: { outcome: 'won' | 'lost' | 'tied'; run: number } | null
  /** Last five duel results, oldest first. The last one pulses. */
  form: DuelFormResult[]
}) {
  const bye = verdict.outcome === 'bye'
  const eyebrow =
    bye ? 'No opponent this week'
      : verdict.outcome === 'won' ? `You beat ${them!.name}`
        : verdict.outcome === 'tied' ? `Level with ${them!.name}`
          : `${them!.name} beat you`

  /**
   * ⭐ Resolved as a PAIR. Two members can both be teal — one chose it, one hashed into it —
   * and this screen shows them facing each other. `duelColourIndices` moves whichever side has
   * the weaker claim to the colour, from the entry ids, so it composes the same for both.
   */
  const duelPair =
    you.person && them?.person
      ? duelColourIndices(
          { entryId: you.entryId, userId: you.person.user_id, chosen: you.person.avatar_colour },
          { entryId: them.entryId, userId: them.person.user_id, chosen: them.person.avatar_colour },
        )
      : null
  const youColour = duelPair
    ? AVATAR_GRADIENTS[duelPair.a][0]
    : you.person
      ? avatarColor(you.person.user_id, you.person.avatar_colour)
      : 'rgba(255,255,255,0.5)'
  const themColour = duelPair
    ? AVATAR_GRADIENTS[duelPair.b][0]
    : them?.person
      ? avatarColor(them.person.user_id, them.person.avatar_colour)
      : 'rgba(255,255,255,0.5)'

  // The history line. ⚠ `record` counts THIS duel too, so a first meeting is
  // a total of one — not zero.
  const meetings = record ? record.won + record.drawn + record.lost : 0
  const history =
    !record || !them ? null
      : meetings <= 1 ? 'First meeting'
        : verdict.outcome === 'won' && record.won === 1
          ? `Your first win over ${them.name}`
          : `${meetings} meetings · ${record.won}–${record.drawn}–${record.lost}`
  /** Fixtures that actually separated the two of them. */
  const separated = scoreline.yourFixtures + scoreline.theirFixtures

  return (
    <main className="min-h-screen bg-snow dark:bg-midnight px-4 py-6 sm:py-10">
      <div className="max-w-lg mx-auto flex flex-col gap-4">
        <Link href={`/pools/${poolId}`} className="t-caption text-muted hover:text-ink transition-colors">
          &larr; {poolName}
        </Link>

        {/* THE DECISION */}
        <div className="rounded-card overflow-hidden bg-midnight relative">
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(150deg,' +
                ` color-mix(in srgb, ${youColour} 20%, transparent) 0%,` +
                ` transparent 50%, color-mix(in srgb, ${themColour} 18%, transparent) 100%)`,
            }}
          />
          <div className="relative px-5 sm:px-8 py-7">
            {/* ⚠ THE NEWS IS THE HEADLINE, THE VERDICT IS THE FLAVOUR. Until
                2026-08-31 this was the other way round — "DECISION" in 48px
                gold above "you beat sarah c" in 11px grey — so the biggest
                thing on the card was a word we chose and the smallest was what
                actually happened. Ryan's call, and he is right: the term is
                colour, the result is the point. */}
            <p className="t-caption text-white/40 text-center">Result</p>
            <p className="t-display text-3xl sm:text-4xl text-white text-center mt-1.5">
              {eyebrow}
            </p>
            <p className="t-caption text-accent-400 text-center mt-2">{verdict.term}</p>

            {bye ? (
              <p className="t-body text-white/70 text-center mt-6 max-w-xs mx-auto">
                There was no opponent, so there was no defeat.
              </p>
            ) : (
              <>
                {/* ⭐ FIXTURES, not points — Ryan's call. A pick count is a
                    number a member actually experienced, and unlike raw points
                    it means the same thing at both scoring depths. The points
                    sit underneath as the audit trail.

                    ⚠ FACES IN LINE WITH THE SCORES, NAMES ON THEIR OWN ROW —
                    the same fix the duel card's hero needed, for the same
                    reason. The faces sat in a separate block below, so the
                    scoreline was two numbers belonging to nobody and you read
                    the card twice: once for the score, once for whose it was.
                    Sharing a row with a 60px numeral is what forces the name
                    onto its own line, not a preference — "IZZETmagic" has half
                    the card that way instead of a quarter, and truncates at
                    neither size. */}
                <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3 sm:gap-4 mt-6">
                  <Face side={you} dim={verdict.outcome === 'lost'} />
                  <span className="flex items-center justify-center gap-2 sm:gap-3">
                    <span className={`t-display ${roomTaken ? 'text-3xl' : 'text-5xl'} sm:text-6xl`}
                          style={{ color: youColour }}>{roomTaken ? scoreline.yourPoints : scoreline.yourFixtures}</span>
                    <span className="t-display text-2xl text-white/25">&ndash;</span>
                    <span className={`t-display ${roomTaken ? 'text-3xl' : 'text-5xl'} sm:text-6xl`}
                          style={{ color: themColour }}>{roomTaken ? scoreline.theirPoints : scoreline.theirFixtures}</span>
                  </span>
                  <Face side={them!} dim={verdict.outcome === 'won'} />
                </div>

                <div className="grid grid-cols-2 gap-4 mt-3">
                  <p className={`t-display text-lg sm:text-xl text-white truncate ${
                    verdict.outcome === 'lost' ? 'opacity-55' : ''}`}>{you.name}</p>
                  <p className={`t-display text-lg sm:text-xl text-white truncate text-right ${
                    verdict.outcome === 'won' ? 'opacity-55' : ''}`}>{them!.name}</p>
                </div>

                <p className="t-num t-num-medium text-xs text-white/40 text-center mt-4">
                  {roomTaken ? 'points' : <>fixtures won &middot; {scoreline.yourPoints}&ndash;{scoreline.theirPoints} points</>}
                </p>

                {/* ⚠ THE QUOTE LIVES HERE, at the foot of the result — Ryan,
                    2026-08-31. It briefly sat in "How it went" with the rows,
                    which was wrong: it is not a statistic, it is the moment.
                    Beside the scoreline it reads as somebody's confidence
                    meeting the result, which is the entire joke.

                    Their words, unedited — the server DROPS anything over 140
                    characters rather than truncating it. And this block is the
                    one thing that must not go into the share image. */}
                {quote && (
                  <figure className="mt-6 pt-5 pl-4 border-t border-white/10
                                     border-l-2 border-l-danger-400/70 text-left">
                    <blockquote className="t-body text-white/85 italic">
                      &ldquo;{quote.content}&rdquo;
                    </blockquote>
                    <figcaption className="t-detail text-white/40 mt-1.5">
                      &mdash; {quote.author}, {dayOf(quote.at)}
                    </figcaption>
                  </figure>
                )}

                {/* ⚠ THE DISAGREEMENT IS NAMED, not hidden. At Scores depth you
                    can take more fixtures and still lose on points, and a 6-4
                    sitting above "Sarah beat you" would look broken unless the
                    card says what happened. */}
                {verdict.scorelineDisagrees && !roomTaken && (
                  <p className="t-body text-white/70 text-center mt-4">
                    You took more of the games. {them!.name} took more of the points &mdash; and the
                    duel is decided on points.
                  </p>
                )}

                {/* ⚠ The story moved OUT of this card on 2026-08-31. Five
                    centred sentences stacked under the scoreline was a wall
                    nobody would finish; they are labelled rows in their own
                    card below now. This card is the result and nothing else. */}
              </>
            )}
          </div>
        </div>

        {/* HOW IT WENT — the story, as rows rather than prose.
            ⚠ Every row is omitted when it has nothing true to say. A card that
            always shows five rows would need filler for the weeks that have no
            decisive fixture, no streak and no history — and filler is how a
            member learns to stop reading the card. */}
        {!bye && (
          <div className="rounded-card overflow-hidden bg-midnight px-5 sm:px-8 pt-6 pb-5">
            <p className="t-card-title text-white pb-4">How it went</p>

            {!roomTaken && (
              <StatRow label="Decided by">
                {decisiveFixture
                  ? <Fixture fixture={decisiveFixture} />
                  : <span className="t-body text-white/50">No single fixture</span>}
              </StatRow>
            )}

            {separated > 0 && !roomTaken && (
              <StatRow label="Turned on">
                {separated} of {separated + scoreline.levelFixtures} fixtures
              </StatRow>
            )}

            {/* ⚠ Suppressed when it IS the decisive fixture. In a one-fixture
                win they are usually the same game, and two rows naming it twice
                reads as a bug. */}
            {bestCall && bestCall !== decisiveFixture && (
              <StatRow label="Your best call"><Fixture fixture={bestCall} /></StatRow>
            )}

            {history && <StatRow label="Head to head">{history}</StatRow>}

            {/* ⚠ Dots, not "Third win in a row" — Ryan, 2026-08-31. The words
                said one thing; five dots say the same thing AND the shape of
                the month around it. */}
            {form.length > 0 && (
              <StatRow label="Run"><FormRun form={form} streak={streak} /></StatRow>
            )}

          </div>
        )}

        {chips.length > 0 && (
          <div className="rounded-card overflow-hidden bg-midnight px-5 sm:px-8 pt-6 pb-5">
            <p className="t-card-title text-white pb-4">Chips</p>
            <ChipResults rows={chips} />
          </div>
        )}

        {/* WHAT IT MOVED */}
        <div className="rounded-card overflow-hidden bg-midnight px-5 sm:px-8 pt-6 pb-5">
          <p className="t-card-title text-white pb-4">What it moved</p>
          {/* ⚠ AND IT SAYS WHEN NOTHING MOVED. Win, stay 4th, and it reads
              "4th" with no arrow — a block that only ever reports good news is
              not a record, it is a slot machine. */}
          {position.now !== null && (
            <StatRow label="Your position">
              {position.before !== null && position.before !== position.now ? (
                <>
                  <span className="text-white/45">{ordinal(position.before)}</span>
                  <span className={`mx-1.5 ${
                    position.now < position.before ? 'text-success-400' : 'text-danger-400'}`}>&rarr;</span>
                  <span className={position.now < position.before ? 'text-success-400' : 'text-danger-400'}>
                    {ordinal(position.now)}
                  </span>
                </>
              ) : (
                <span>{ordinal(position.now)}</span>
              )}
            </StatRow>
          )}
          <StatRow label="Duel points">
            <span className={paid > 0 ? 'text-success-400' : 'text-white/50'}>
              +{paid.toLocaleString('en-GB')}
            </span>
          </StatRow>
          {record && them && (
            <StatRow label={`Record v ${them.name}`}>
              {record.won}&ndash;{record.drawn}&ndash;{record.lost}
            </StatRow>
          )}
          {topOfWeek && (
            <StatRow label="Best in the pool this week">
              <span className="text-white/70">{topOfWeek.name}</span>
              <span className="ml-2">{topOfWeek.points}</span>
            </StatRow>
          )}
          <StatRow label={`Matchweek ${matchweek + 1}`}>
            <span className="t-caption text-white/45 border border-white/20 rounded-pill px-2.5 py-1">
              Sealed
            </span>
          </StatRow>
        </div>

        <ShareButton url={shareUrl} />

        <Link
          href={`/pools/${poolId}`}
          className="rounded-pill text-ink dark:text-white t-caption text-center py-3.5
                     hover:bg-white/5 transition-colors border border-border-default"
        >
          Back to the pool
        </Link>
      </div>
    </main>
  )
}
