-- =============================================================
-- One-off repair: Last Man Standing pool 68CH7AS2, round 1
-- =============================================================
-- Fix 5 of drafts/2026-12-15_five_red_fixes_plan.md. Run ONLY after migration 212, and only
-- with Ryan's yes (a production data write). Run it first with c_dry_run = true: it does the
-- whole repair, reports the before/after, and then raises an exception so NOTHING is kept.
--
-- WHAT HAPPENED
--   Round 1 opened when the pool was created (2026-09-12) with one entry, the creator's. Two
--   members joined on 09-16 and 09-17 — BEFORE matchweek 5, the round's first, locked on
--   09-18 18:00 — so under the rule Ryan set on 2026-12-15 they were in round 1. They picked;
--   the pick trigger stored their picks, but with no survivor row the settle step never judged
--   them. The creator went out in MW5 and, alone in the round, won it.
--
-- WHAT THIS DOES
--   1. Finds round 1's entrants who were left out: live entries in the pool, created before
--      round 1's first lock, with no survivor row, and with a pick for that matchweek.
--   2. Judges their pick exactly as `league_lms_settle` does (the club must WIN its completed
--      fixture). ⚠ If any of them SURVIVED, the round's result is different (they, not the
--      creator, would have won it) and this script STOPS — that needs a different repair.
--   3. Otherwise everyone in the round went out in that week, so they share it, the same
--      all-out rule settle applies: survivor rows with eliminated_matchweek = first_matchweek
--      and is_winner = true; their picks settled as 'eliminated' with the deciding fixture.
--   4. Recomputes rounds_won for the pool's live entries from the record (settle's own INSERT)
--      and re-runs the pool's rank step.
--
-- EXPECTED (2026-12-15): rounds_won  creator 050764a6 = 2 · b26d55dc = 4 · 48cb54b0 = 1
--                       (stored before: 2 · 3 · 0).
-- SENDS NOTHING: none of these tables queues a notice, email or push. Writes to
-- league_entry_totals fire only the live-leaderboard broadcast and the pool-read version bump.
-- The creator's stranded MW6 pick (review R4-03, a separate item) is NOT touched.
-- =============================================================

DO $$
DECLARE
  c_dry_run CONSTANT boolean := true;   -- ⚠ flip to false only for the approved real run
  v_pool    uuid;
  v_season  uuid;
  v_round   uuid;
  v_first   integer;
  v_last    integer;
  v_lock    timestamptz;
  v_left_out   uuid[];
  v_survived   integer;
  v_added      integer;
  v_settled    integer;
  v_before     text;
  v_after      text;
BEGIN
  SELECT pool_id, league_season_id INTO v_pool, v_season FROM pools WHERE pool_code = '68CH7AS2';
  IF v_pool IS NULL THEN RAISE EXCEPTION 'pool 68CH7AS2 not found'; END IF;

  SELECT round_id, first_matchweek, last_matchweek INTO v_round, v_first, v_last
    FROM league_lms_rounds WHERE pool_id = v_pool AND round_number = 1;
  IF v_round IS NULL OR v_last IS DISTINCT FROM v_first THEN
    RAISE EXCEPTION 'round 1 is not the expected one-week round (first %, last %)', v_first, v_last;
  END IF;

  SELECT lock_at INTO v_lock FROM league_matchweeks WHERE season_id = v_season AND matchweek_number = v_first;

  SELECT string_agg(left(t.entry_id::text, 8) || '=' || t.rounds_won, ' · ' ORDER BY t.entry_id)
    INTO v_before FROM league_entry_totals t WHERE t.pool_id = v_pool;

  -- 1. Who was left out
  SELECT array_agg(pe.entry_id) INTO v_left_out
    FROM pool_entries pe
    JOIN pool_members pm ON pm.member_id = pe.member_id
   WHERE pm.pool_id = v_pool
     AND pe.retired_at IS NULL
     AND pe.created_at < v_lock
     AND NOT EXISTS (SELECT 1 FROM league_lms_survivors s WHERE s.round_id = v_round AND s.entry_id = pe.entry_id)
     AND EXISTS (SELECT 1 FROM league_lms_picks k
                  WHERE k.round_id = v_round AND k.entry_id = pe.entry_id AND k.matchweek_number = v_first);
  IF v_left_out IS NULL OR cardinality(v_left_out) <> 2 THEN
    RAISE EXCEPTION 'expected exactly 2 left-out entries, found %', coalesce(cardinality(v_left_out), 0);
  END IF;

  -- 2. Judge their picks the way league_lms_settle does
  SELECT count(*) INTO v_survived
    FROM league_lms_picks k
   WHERE k.round_id = v_round AND k.matchweek_number = v_first AND k.entry_id = ANY (v_left_out)
     AND EXISTS (
       SELECT 1 FROM league_fixtures f
         JOIN league_matchweeks mw ON mw.matchweek_id = f.matchweek_id
        WHERE f.season_id = v_season AND mw.matchweek_number = v_first AND f.is_completed
          AND ((f.home_club_id = k.club_id AND f.home_goals > f.away_goals)
            OR (f.away_club_id = k.club_id AND f.away_goals > f.home_goals)));
  IF v_survived > 0 THEN
    RAISE EXCEPTION 'STOP: % left-out pick(s) SURVIVED matchweek % — round 1 had a different winner; this repair does not apply', v_survived, v_first;
  END IF;

  -- 3. Everyone went out that week, so they share the round (settle's all-out branch)
  INSERT INTO league_lms_survivors (round_id, entry_id, eliminated_matchweek, is_winner)
  SELECT v_round, e, v_first, true FROM unnest(v_left_out) AS e;
  GET DIAGNOSTICS v_added = ROW_COUNT;

  UPDATE league_lms_picks pk
     SET result = 'eliminated',
         settled_at = now(),
         fixture_id = league_lms_deciding_fixture(v_season, v_first, pk.club_id)
   WHERE pk.round_id = v_round AND pk.matchweek_number = v_first AND pk.entry_id = ANY (v_left_out);
  GET DIAGNOSTICS v_settled = ROW_COUNT;

  -- 4. rounds_won from the record — league_lms_settle's own statement
  INSERT INTO league_entry_totals (entry_id, pool_id, rounds_won, updated_at)
  SELECT pe.entry_id, v_pool,
         COALESCE((
           SELECT count(*) FROM league_lms_survivors w
             JOIN league_lms_rounds r ON r.round_id = w.round_id
            WHERE r.pool_id = v_pool AND w.entry_id = pe.entry_id AND w.is_winner
         ), 0),
         now()
    FROM pool_entries pe
    JOIN pool_members pm ON pe.member_id = pm.member_id
   WHERE pm.pool_id = v_pool AND pe.retired_at IS NULL
  ON CONFLICT (entry_id) DO UPDATE
    SET rounds_won = EXCLUDED.rounds_won, updated_at = now();

  PERFORM league_finalize_ranks(v_pool);

  SELECT string_agg(left(t.entry_id::text, 8) || '=' || t.rounds_won, ' · ' ORDER BY t.entry_id)
    INTO v_after FROM league_entry_totals t WHERE t.pool_id = v_pool;

  IF c_dry_run THEN
    RAISE EXCEPTION 'DRY RUN — rolled back. survivor rows added %, picks settled %, rounds_won before [%] after [%]',
      v_added, v_settled, v_before, v_after;
  END IF;
  RAISE NOTICE 'APPLIED. survivor rows added %, picks settled %, rounds_won before [%] after [%]',
    v_added, v_settled, v_before, v_after;
END $$;
