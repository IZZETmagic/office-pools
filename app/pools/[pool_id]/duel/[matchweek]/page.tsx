import { redirect, notFound } from 'next/navigation'

import { createClient, createAdminClient } from '@/lib/supabase/server'
import { resultOf } from '@/lib/league/duelPoints'
import { readPoolDuels, readMatchweekPoints, headToHead } from '@/lib/league/duels'
import {
  duelScoreline, duelVerdict, decisiveFixture, bestCall, duelStreak, duelForm, withCalls,
} from '@/lib/league/duelVerdict'
import { chipResults, NO_CHIPS, tookRoom } from '@/lib/league/duelChips'
import { readDuelChips } from '@/lib/league/readDuelChips'
import { DuelDecision } from './DuelDecision'

// /pools/:pool_id/duel/:matchweek — how one settled duel went.
//
// Plan: drafts/2026-08-31_showdown_duel_recap_plan.md
//
// A REAL ROUTE, NOT AN OVERLAY, for three reasons that all matter:
//   · the back button works, which a modal's does not
//   · the URL is shareable, which is the whole point of the card
//   · `next/og` can render a preview image FROM a route (v2)
//
// And it is reachable any time, not only from the popup. A recap is a RECORD; a
// page you can see exactly once is a page nobody links to.
//
// ⚠ THE REVEAL GATE IS ENFORCED BY RLS, DELIBERATELY, NOT BY THIS FILE.
// The duel is read on the USER client, so migration 116/119/120's policy
// decides what exists. A guessable URL — `/duel/38` — therefore returns 404 for
// a sealed pairing rather than leaking who somebody plays in May. Do NOT switch
// this read to the admin client to "simplify" it; that is the entire seal.
export const dynamic = 'force-dynamic'

export default async function DuelDecisionPage({
  params,
}: {
  params: Promise<{ pool_id: string; matchweek: string }>
}) {
  const { pool_id, matchweek } = await params
  const matchweekNumber = Number(matchweek)
  if (!Number.isInteger(matchweekNumber) || matchweekNumber < 1) notFound()

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: userData } = await supabase
    .from('users').select('user_id').eq('auth_user_id', user.id).single()
  if (!userData) redirect('/dashboard')

  const { data: membership } = await supabase
    .from('pool_members')
    .select('member_id')
    .eq('pool_id', pool_id)
    .eq('user_id', userData.user_id)
    .single()
  if (!membership) notFound()

  const { data: pool } = await supabase
    .from('pools').select('pool_name, league_mode, league_season_id, league_chips_from').eq('pool_id', pool_id).single()
  if (!pool || pool.league_mode !== 'showdown') notFound()

  // ⚠ USER CLIENT. See the header — this read IS the reveal gate.
  const { duels } = await readPoolDuels(supabase, pool_id)

  const { data: myEntries } = await supabase
    .from('pool_entries').select('entry_id').eq('member_id', membership.member_id)
  const mine = new Set((myEntries ?? []).map((e) => e.entry_id))

  // The viewer's own duel in this matchweek. Members can see every duel in the
  // pool up to the open matchweek, so this must filter to THEIRS — the page is
  // "how did I do", not a browser for other people's weeks.
  const duel = duels.find(
    (d) => d.matchweek_number === matchweekNumber &&
      (mine.has(d.entry_a) || (d.entry_b !== null && mine.has(d.entry_b))),
  )
  if (!duel || !duel.settled_at || !duel.result) notFound()

  const iAmA = mine.has(duel.entry_a)
  const myEntry = iAmA ? duel.entry_a : duel.entry_b!
  const result = resultOf(duel.result, iAmA ? 'a' : 'b') ?? 'none'
  // Nobody to beat: a bye, or an opponent who had left.
  const theirEntry = result === 'none' ? null : iAmA ? duel.entry_b : duel.entry_a

  // Names and faces for both sides, from the members already visible to us.
  const { data: members } = await supabase
    .from('pool_members')
    .select('users!inner(user_id, username, full_name, avatar_colour), pool_entries(entry_id, entry_name)')
    .eq('pool_id', pool_id)
  type MemberRow = {
    users: {
      user_id: string
      username: string | null
      full_name: string | null
      avatar_colour: string | null
    } | null
    pool_entries: { entry_id: string; entry_name: string | null }[] | null
  }
  const names = new Map<string, string>()
  const people = new Map<
    string,
    { user_id: string; full_name: string | null; username: string | null; avatar_colour: string | null }
  >()
  for (const m of (members ?? []) as unknown as MemberRow[]) {
    for (const e of m.pool_entries ?? []) {
      names.set(e.entry_id, e.entry_name || m.users?.username || 'Entry')
      if (m.users) {
        people.set(e.entry_id, {
          user_id: m.users.user_id,
          full_name: m.users.full_name,
          username: m.users.username,
          avatar_colour: m.users.avatar_colour ?? null,
        })
      }
    }
  }

  // ⚠ ADMIN for the per-fixture scores: `league_match_scores` is deny-all
  // (migration 050) and a user-scoped read returns zero rows and NO error — the
  // card would render a 0-0 scoreline and look merely disappointing.
  //
  // Safe to widen here only because the duel above already passed the reveal
  // gate: the matchweek is settled, so it is long past lock and there is
  // nothing left to withhold.
  const admin = createAdminClient()
  const { points, perFixture, error: pointsErr } = await readMatchweekPoints(admin, pool_id, matchweekNumber)
  // ⚠ LOGGED, NOT DISCARDED. This read used to be `const { points, perFixture }
  // = await …`, which threw the error away — and every number on this page is
  // derived from `perFixture`, so a failed read renders a confident recap of a
  // duel that reads 0–0 with no decisive fixture and no best call. That is the
  // discarded-PostgREST-error pattern this codebase has paid for repeatedly.
  //
  // It matters more since migration 130 moved the read behind an RPC: if the
  // code deploys before the migration is applied, EVERY call fails with
  // "function does not exist" and this is the page where it would have been
  // invisible. The two sibling callers (the pool page and /duel-live) already
  // log; this one now does too.
  //
  // ⚠ It still RENDERS after logging, which is a deliberate half-measure and
  // worth naming: a recap with no numbers is arguably not a recap and should
  // probably say so rather than draw zeros. That is a product call, not a
  // logging one, so it is surfaced rather than made here.
  if (pointsErr) console.error('[duel recap] matchweek points failed:', pointsErr)

  // ⚠ THE POSITION CHANGE IS READ, NOT DERIVED. `previous_final_rank` is frozen
  // by the matchweek snapshot (059/061/094) at the moment a matchweek settles,
  // and `league_finalize_ranks` then recomputes `final_rank` — so the pair
  // spans exactly this matchweek's movement, accuracy AND duel points together.
  // Rebuilding it from the duels alone would give the DUEL table's position,
  // which since 121 is not the table any more.
  //
  // ⚠ Admin: `league_entry_totals` is deny-all (050).
  const { data: totals } = await admin
    .from('league_entry_totals')
    .select('final_rank, previous_final_rank')
    .eq('entry_id', myEntry)
    .maybeSingle()

  // The chips on this duel, and what each one did. The member's own client: a chip follows its duel's seal.
  const chipsRes = pool.league_chips_from !== null
    ? await readDuelChips(supabase, pool_id)
    : { chips: NO_CHIPS, error: null }
  if (chipsRes.error) console.error('[duel recap] chips failed:', chipsRes.error)
  const onDuel = {
    chips: chipsRes.chips, duelId: duel.duel_id, youEntry: myEntry, themEntry: theirEntry,
    themName: theirEntry ? names.get(theirEntry) ?? 'Unknown' : '',
  }
  const dim = tookRoom(onDuel)
  const roomTaken = dim.you || dim.them

  // ⚠ AS THE DUEL COUNTED THEM, not the season: a called-out match counted twice here, and can be the match it
  // turned on. When a side took the room no sheet explains the result, so the stored scores are used outright
  // and nothing is said about which match decided it.
  const counted = withCalls(perFixture, chipsRes.chips.played.filter((c) => c.duelId === duel.duel_id))
  const mineCounted = counted.get(myEntry)
  const theirsCounted = theirEntry ? counted.get(theirEntry) : undefined
  const bySheet = duelScoreline(mineCounted, theirsCounted)
  const scoreline = roomTaken
    ? {
        ...bySheet,
        yourPoints: (iAmA ? duel.accuracy_a : duel.accuracy_b) ?? 0,
        theirPoints: (iAmA ? duel.accuracy_b : duel.accuracy_a) ?? 0,
      }
    : bySheet
  const verdict = duelVerdict(scoreline, result)
  const decisive = theirEntry && !roomTaken ? decisiveFixture(mineCounted, theirsCounted) : null

  const best = theirEntry && !roomTaken ? bestCall(mineCounted, theirsCounted) : null

  // Name the fixtures we are going to mention — the decisive one and the best
  // call. ⚠ ONE QUERY FOR BOTH: they are usually different games but often the
  // same one, and two round trips to say two club names would be silly.
  const wanted = [...new Set([decisive, best].filter((n): n is number => n !== null))]
  const fixtureLabels = new Map<number, {
    home: { name: string; crest: string | null }
    away: { name: string; crest: string | null }
  }>()
  if (wanted.length) {
    // ⚠ SCOPED TO THE POOL'S SEASON. `matchweek_number` is NOT unique — we hold
    // five competitions and every one of them has a matchweek 2 — so an
    // unscoped lookup picks whichever row sorts first and then finds no
    // matching fixture, which reads on screen as the line simply not existing.
    // Found 2026-08-31 when "Your best call" silently failed to render.
    const { data: mw } = await supabase
      .from('league_matchweeks')
      .select('matchweek_id')
      .eq('season_id', pool.league_season_id)
      .eq('matchweek_number', matchweekNumber)
      .maybeSingle()
    if (mw) {
      const { data: fx } = await supabase
        .from('league_fixtures')
        .select('fixture_number, home_club_id, away_club_id')
        .eq('matchweek_id', mw.matchweek_id)
        .in('fixture_number', wanted)
      const ids = (fx ?? []).flatMap((f) => [f.home_club_id, f.away_club_id])
      // ⚠ `crest_url` too — the card shows the two badges rather than the club
      // names. A name in a value column wraps and reads as a sentence; two
      // crests read as a fixture at a glance and cost no width.
      const { data: clubs } = ids.length
        ? await supabase.from('league_clubs')
            .select('club_id, short_name, name, crest_url').in('club_id', ids)
        : { data: [] }
      const club = (id: string) => {
        const c = (clubs ?? []).find((x) => x.club_id === id)
        return c ? { name: c.short_name || c.name || '', crest: c.crest_url } : null
      }
      for (const f of fx ?? []) {
        const h = club(f.home_club_id)
        const a = club(f.away_club_id)
        // ⚠ A crest may be missing from the feed, so the NAME is always carried
        // and the component falls back to it. A blank space where a badge
        // should be is worse than the two words.
        if (h && a) fixtureLabels.set(f.fixture_number, { home: h, away: a })
      }
    }
  }
  const decisiveLabel = decisive !== null ? fixtureLabels.get(decisive) ?? null : null
  const bestCallLabel = best !== null ? fixtureLabels.get(best) ?? null : null

  // ⚠ THE WEEK'S HIGH SCORE, from the map `readMatchweekPoints` already returns
  // — it was being thrown away. Context the card cannot otherwise give: a 400
  // means nothing until you know 700 was the best anybody managed.
  let topOfWeek: { name: string; points: number } | null = null
  for (const [entryId, total] of points) {
    if (!topOfWeek || total > topOfWeek.points) {
      topOfWeek = { name: names.get(entryId) ?? 'Unknown', points: total }
    }
  }

  // ⚠ Over EVERY settled duel, ordered by settled_at. Byes are skipped rather
  // than breaking a run — the rotation hands those out and a member should not
  // lose a streak to the draw.
  const streak = duelStreak(duels, myEntry)

  // ⚠ The RUN row is dots, not words — Ryan, 2026-08-31. Last five duel
  // results oldest-first, so the most recent is on the right where the card
  // pulses it. Ordered by `settled_at`, never matchweek number (101).
  const form = duelForm(duels, myEntry)

  // -----------------------------------------------------------
  // THE BANTER QUOTE — their last word before the games
  // -----------------------------------------------------------
  // The joke in the mockup is somebody's pre-match confidence read back after
  // the result. So: the OPPONENT'S last typed message before this matchweek's
  // first kickoff.
  //
  // ⚠ `message_type = 'text'` ONLY. Of 4,626 messages in the database, 2,955
  // are auto-generated cards — `badge_flex`, `standings_drop`,
  // `prediction_share` — and quoting one of those back at somebody would be
  // absurd. Only 1,671 are words a person typed.
  //
  // ⚠ ON A LOSS TOO — Ryan overturned my call, 2026-08-31, and he is right.
  // I had shown it only on a win, reasoning that their boast read back to
  // somebody who just lost was twisting a knife. But a pool where people talk
  // trash wants the receipt on both sides, and hiding it was us deciding what a
  // member can handle. The message is public either way; they can scroll to it.
  //
  // ⚠ NOT TRUNCATED. A message longer than the card gets DROPPED, not cut:
  // shortening what somebody said changes what they said, and half a sentence
  // read back is a misquote with our name on it.
  //
  // ⚠ AND IT MUST BE OMITTED FROM ANYTHING SHARED (Ryan, 2026-08-31). Quoting
  // Priya inside the pool she posted in is the joke working; putting her words
  // on a card that leaves the pool republishes her somewhere she did not post,
  // and she is not the one pressing the button.
  let quote: { content: string; author: string; at: string } | null = null
  if (theirEntry) {
    // ⚠ SCOPED TO THE POOL'S SEASON, same trap as the fixture lookup above:
    // five competitions, five matchweek 2s. An unscoped window would quote
    // against another league's kickoff time.
    const { data: mwWindow } = await supabase
      .from('league_matchweeks')
      .select('first_kickoff_at')
      .eq('season_id', pool.league_season_id)
      .eq('matchweek_number', matchweekNumber)
      .maybeSingle()
    const themPerson = people.get(theirEntry)
    if (mwWindow?.first_kickoff_at && themPerson) {
      const { data: msg } = await supabase
        .from('pool_messages')
        .select('content, created_at')
        .eq('pool_id', pool_id)
        .eq('user_id', themPerson.user_id)
        .eq('message_type', 'text')
        .is('deleted_at', null)
        .lt('created_at', mwWindow.first_kickoff_at)
        .order('created_at', { ascending: false })
        .limit(1).maybeSingle()
      const content = msg?.content?.trim() ?? ''
      if (content && content.length <= 140) {
        quote = {
          content,
          author: names.get(theirEntry) ?? themPerson.username ?? 'Them',
          at: msg!.created_at,
        }
      }
    }
  }

  return (
    <DuelDecision
      quote={quote}
      poolId={pool_id}
      poolName={pool.pool_name}
      matchweek={matchweekNumber}
      verdict={verdict}
      paid={(iAmA ? duel.points_a : duel.points_b) ?? 0}
      chips={chipResults(onDuel)}
      roomTaken={roomTaken}
      scoreline={scoreline}
      decisiveFixture={decisiveLabel}
      bestCall={bestCallLabel}
      topOfWeek={topOfWeek}
      streak={streak}
      form={form}
      you={{ entryId: myEntry, name: names.get(myEntry) ?? 'You', person: people.get(myEntry) ?? null }}
      them={theirEntry
        ? {
            entryId: theirEntry,
            name: names.get(theirEntry) ?? 'Unknown',
            person: people.get(theirEntry) ?? null,
          }
        : null}
      // ⚠ headToHead over EVERY settled duel between the two, this one included.
      record={theirEntry ? headToHead(duels, myEntry, theirEntry) : null}
      position={{ now: totals?.final_rank ?? null, before: totals?.previous_final_rank ?? null }}
      shareUrl={`/pools/${pool_id}/duel/${matchweekNumber}`}
    />
  )
}
