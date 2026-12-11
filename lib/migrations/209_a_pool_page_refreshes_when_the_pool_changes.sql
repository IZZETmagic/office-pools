-- =============================================================
-- 209 — A POOL PAGE REFRESHES WHEN THE POOL CHANGES, NOT ON A TIMER
-- =============================================================
-- Item 9, step 6 (part 2) of drafts/2026-12-09_finishing_the_open_recommendations_plan.md
-- (recommendation 8 of "SportPool data from database to screen").
--
-- The website's pool page (`lib/poolData.ts`) is one shared read per pool,
-- cached for 45 seconds and cleared early only by the writers that remember to
-- call `invalidatePoolCache`. Mapped 2026-12-11, the writers that DON'T:
--   * joining (a new member can open the pool and find no entry of their own
--     for up to 45 s, because their entries come from the shared read);
--   * creating, renaming, retiring and restoring entries;
--   * submitting picks (the submitted flags live on `pool_entries`);
--   * an admin's points adjustment, member roles and fees, the pool's own
--     settings, a member's name or avatar;
--   * and writes that land AFTER the clear: the shadow engine's totals, the XP
--     sweep, and league scoring (cleared only by the 2-minute outbox).
-- And a quiet pool is re-read every 45 s whether or not anything changed.
--
-- So each pool gets a version number, raised in the same transaction as any
-- write that changes what the pool read returns. The page cache keys on it
-- (`pool_read_key`), so a change shows on the next view and an unchanged pool
-- is not re-read. A 15-minute timer stays as the backstop for what no trigger
-- here can see (the `teams` table, `sync_settings` flags, a pick unlocked by an
-- admin after its match finished) — all rare, all admin-made.
--
-- Fixtures belong to a tournament, not a pool, so they raise a TOURNAMENT
-- version instead: one row per live tick, not one per pool in it (623 World
-- Cup pools share one tournament). The key is "<pool version>.<tournament
-- version>". A league pool's tournament row has no fixtures, so its second
-- half stays 0; league fixtures are read from the season, which has its own
-- cache.
--
-- THE RULES EVERY TRIGGER HERE FOLLOWS (from 033, which this copies)
-- ------------------------------------------------------------------
-- 1. STATEMENT-LEVEL, with transition tables. A scoring statement writes
--    thousands of rows; this raises each touched pool once per statement.
-- 2. AN UPDATE IS DIFFED. Only a change to a column the pool read returns
--    raises the version. That is what keeps these silent for:
--      * `pool_entries.predictions_last_saved_at` — written on EVERY picks
--        save. If it counted, a busy pool at kickoff would be re-read on
--        nearly every view, which is worse than the timer. The one place it
--        shows ("Saved 3m ago", the viewer's own entry) is read fresh by the
--        page instead.
--      * `pool_entries.last_recap_seen_at` / `last_reveal_seen_duel`, and
--        `pool_members.last_read_at` / `has_seen_how_to_play` — one viewer's
--        own markers, not pool data.
--      * every `updated_at`, and the sync's once-a-minute rewrite of
--        unchanged fixture rows.
-- 3. ONE PLACE RAISES A VERSION: `bump_pool_read_versions` and
--    `bump_tournament_read_versions`. They raise rows in pool_id order, so two
--    statements touching the same pools take the row locks in the same order.
--
-- ⚠ WHAT THIS COSTS. A pool's version is one row. Two writes to the same pool
-- queue on it until the first commits. Every write path that reaches these
-- tables is a short autocommit request or a short RPC; measured before
-- applying, in a rolled-back transaction on production (see CHECKED BEFORE
-- APPLYING at the end of this file).
--
-- ⚠ NO FOREIGN KEY to pools or tournaments, on purpose. Deleting a pool
-- cascades to its members and entries, whose DELETE triggers would then try
-- to raise a version for a pool that no longer exists — with a foreign key,
-- that would fail the delete. An orphaned version row is a few bytes.
--
-- Deny-all: RLS on, no policies. Only the website's admin client reads these,
-- through `pool_read_key`, which EXECUTE is granted to service_role only.
--
-- Reversible: drop the triggers, the functions and the two tables. The website
-- falls back to the 45-second timer by itself when `pool_read_key` is missing.
-- =============================================================

BEGIN;

-- 1. The two version tables -------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pool_read_version (
  pool_id    uuid PRIMARY KEY,
  version    bigint NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.pool_read_version ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.tournament_read_version (
  tournament_id uuid PRIMARY KEY,
  version       bigint NOT NULL DEFAULT 1,
  updated_at    timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.tournament_read_version ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.pool_read_version IS
  'Migration 209. Raised by statement triggers whenever a write changes what lib/poolData.ts returns for the pool; the website''s pool page cache keys on it (pool_read_key). Deny-all. No FK on purpose (a pool delete cascades into tables whose triggers raise it).';
COMMENT ON TABLE public.tournament_read_version IS
  'Migration 209. Raised when a tournament''s fixtures, conduct or podium change; the second half of pool_read_key. Deny-all. No FK on purpose.';

-- 2. The one place a version is raised --------------------------------------
CREATE OR REPLACE FUNCTION public.bump_pool_read_versions(p_pool_ids uuid[])
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  INSERT INTO public.pool_read_version AS v (pool_id, version, updated_at)
  SELECT s.id, 1, now()
  FROM (SELECT DISTINCT unnest(p_pool_ids) AS id) s
  WHERE s.id IS NOT NULL
  ORDER BY s.id
  ON CONFLICT (pool_id) DO UPDATE
    SET version = v.version + 1, updated_at = now();
$function$;

CREATE OR REPLACE FUNCTION public.bump_tournament_read_versions(p_tournament_ids uuid[])
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  INSERT INTO public.tournament_read_version AS v (tournament_id, version, updated_at)
  SELECT s.id, 1, now()
  FROM (SELECT DISTINCT unnest(p_tournament_ids) AS id) s
  WHERE s.id IS NOT NULL
  ORDER BY s.id
  ON CONFLICT (tournament_id) DO UPDATE
    SET version = v.version + 1, updated_at = now();
$function$;

REVOKE ALL ON FUNCTION public.bump_pool_read_versions(uuid[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.bump_tournament_read_versions(uuid[]) FROM PUBLIC, anon, authenticated;

-- 3. INSERT and DELETE: every row counts, no diff ----------------------------
-- TG_ARGV[0] says how a row reaches its pool or tournament. The transition
-- table is always named `changed_rows`. PL/pgSQL plans each branch on first
-- use per table, so a branch naming a column another table lacks is never
-- planned for that table.
CREATE OR REPLACE FUNCTION public.pool_read_bump_rows()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  CASE TG_ARGV[0]
    WHEN 'pool_id' THEN
      PERFORM public.bump_pool_read_versions(ARRAY(SELECT DISTINCT c.pool_id FROM changed_rows c));
    WHEN 'entry_id' THEN
      PERFORM public.bump_pool_read_versions(ARRAY(
        SELECT DISTINCT e.pool_id FROM changed_rows c JOIN public.pool_entries e ON e.entry_id = c.entry_id));
    WHEN 'tournament_id' THEN
      PERFORM public.bump_tournament_read_versions(ARRAY(SELECT DISTINCT c.tournament_id FROM changed_rows c));
    WHEN 'match_id' THEN
      PERFORM public.bump_tournament_read_versions(ARRAY(
        SELECT DISTINCT m.tournament_id FROM changed_rows c JOIN public.matches m ON m.match_id = c.match_id));
    ELSE
      RAISE EXCEPTION 'pool_read_bump_rows: unknown route %', TG_ARGV[0];
  END CASE;
  RETURN NULL;
END;
$function$;

-- 4. UPDATE: only a change to a column the pool read returns counts ----------
CREATE OR REPLACE FUNCTION public.pool_read_bump_updated()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  CASE TG_TABLE_NAME
    WHEN 'pools' THEN
      -- `pools(*)` is read whole, so everything but the stamp counts.
      PERFORM public.bump_pool_read_versions(ARRAY(
        SELECT n.pool_id FROM new_rows n JOIN old_rows o ON o.pool_id = n.pool_id
        WHERE to_jsonb(n) - 'updated_at' IS DISTINCT FROM to_jsonb(o) - 'updated_at'));

    WHEN 'pool_settings' THEN
      PERFORM public.bump_pool_read_versions(ARRAY(
        SELECT n.pool_id FROM new_rows n JOIN old_rows o ON o.setting_id = n.setting_id
        WHERE to_jsonb(n) - 'updated_at' IS DISTINCT FROM to_jsonb(o) - 'updated_at'));

    WHEN 'pool_members' THEN
      -- POOL_MEMBER_COLUMNS. Not last_read_at / has_seen_how_to_play (one
      -- viewer's markers) or payment_method / payment_notes (not read).
      PERFORM public.bump_pool_read_versions(ARRAY(
        SELECT unnest(ARRAY[n.pool_id, o.pool_id])
        FROM new_rows n JOIN old_rows o ON o.member_id = n.member_id
        WHERE (n.pool_id, n.user_id, n.role, n.entry_fee_paid, n.joined_at)
              IS DISTINCT FROM (o.pool_id, o.user_id, o.role, o.entry_fee_paid, o.joined_at)));

    WHEN 'pool_entries' THEN
      -- `pool_entries(*)` is read whole. Minus one viewer's markers, and minus
      -- predictions_last_saved_at, which every picks save writes (see header).
      PERFORM public.bump_pool_read_versions(ARRAY(
        SELECT unnest(ARRAY[n.pool_id, o.pool_id])
        FROM new_rows n JOIN old_rows o ON o.entry_id = n.entry_id
        WHERE to_jsonb(n) - ARRAY['predictions_last_saved_at', 'last_recap_seen_at', 'last_reveal_seen_duel']
              IS DISTINCT FROM
              to_jsonb(o) - ARRAY['predictions_last_saved_at', 'last_recap_seen_at', 'last_reveal_seen_duel']));

    WHEN 'users' THEN
      -- The embed in the members read: users(user_id, username, full_name, avatar_colour, avatar_build).
      PERFORM public.bump_pool_read_versions(ARRAY(
        SELECT DISTINCT pm.pool_id
        FROM new_rows n
        JOIN old_rows o ON o.user_id = n.user_id
        JOIN public.pool_members pm ON pm.user_id = n.user_id
        WHERE (n.username, n.full_name, n.avatar_colour, n.avatar_build::text)
              IS DISTINCT FROM (o.username, o.full_name, o.avatar_colour, o.avatar_build::text)));

    WHEN 'shadow_entry_totals' THEN
      -- readEntryScoring, shadow arm.
      PERFORM public.bump_pool_read_versions(ARRAY(
        SELECT n.pool_id FROM new_rows n JOIN old_rows o ON o.entry_id = n.entry_id AND o.pool_id = n.pool_id
        WHERE (n.match_points, n.bonus_points, n.total_points, n.final_rank, n.previous_final_rank)
              IS DISTINCT FROM (o.match_points, o.bonus_points, o.total_points, o.final_rank, o.previous_final_rank)));

    WHEN 'league_entry_totals' THEN
      -- readEntryScoring, league arm.
      PERFORM public.bump_pool_read_versions(ARRAY(
        SELECT n.pool_id FROM new_rows n JOIN old_rows o ON o.entry_id = n.entry_id
        WHERE (n.match_points, n.bonus_points, n.point_adjustment, n.total_points, n.duel_points, n.final_rank, n.previous_final_rank)
              IS DISTINCT FROM (o.match_points, o.bonus_points, o.point_adjustment, o.total_points, o.duel_points, o.final_rank, o.previous_final_rank)));

    WHEN 'entry_xp_state' THEN
      -- readEntryStats' column list.
      PERFORM public.bump_pool_read_versions(ARRAY(
        SELECT DISTINCT e.pool_id
        FROM new_rows n
        JOIN old_rows o ON o.entry_id = n.entry_id
        JOIN public.pool_entries e ON e.entry_id = n.entry_id
        WHERE (n.hit_rate, n.exact_count, n.total_completed, n.contrarian_wins, n.crowd_agreement_pct, n.total_xp,
               n.current_level, n.highest_level_reached, n.last_five::text, n.current_streak, n.earned_badge_ids::text)
              IS DISTINCT FROM
              (o.hit_rate, o.exact_count, o.total_completed, o.contrarian_wins, o.crowd_agreement_pct, o.total_xp,
               o.current_level, o.highest_level_reached, o.last_five::text, o.current_streak, o.earned_badge_ids::text)));

    WHEN 'matches' THEN
      -- MATCH_COLUMNS, including the live clock. The once-a-minute sync rewrites
      -- unchanged rows; only a real change counts.
      PERFORM public.bump_tournament_read_versions(ARRAY(
        SELECT unnest(ARRAY[n.tournament_id, o.tournament_id])
        FROM new_rows n JOIN old_rows o ON o.match_id = n.match_id
        WHERE (n.tournament_id, n.match_number, n.stage, n.group_letter, n.home_team_id, n.away_team_id,
               n.home_team_placeholder, n.away_team_placeholder, n.match_date, n.venue, n.status,
               n.home_score_ft, n.away_score_ft, n.home_score_pso, n.away_score_pso, n.winner_team_id,
               n.is_completed, n.completed_at, n.status_detail, n.original_match_date,
               n.live_minute, n.live_period, n.live_added)
              IS DISTINCT FROM
              (o.tournament_id, o.match_number, o.stage, o.group_letter, o.home_team_id, o.away_team_id,
               o.home_team_placeholder, o.away_team_placeholder, o.match_date, o.venue, o.status,
               o.home_score_ft, o.away_score_ft, o.home_score_pso, o.away_score_pso, o.winner_team_id,
               o.is_completed, o.completed_at, o.status_detail, o.original_match_date,
               o.live_minute, o.live_period, o.live_added)));

    ELSE
      RAISE EXCEPTION 'pool_read_bump_updated: no diff for table %', TG_TABLE_NAME;
  END CASE;
  RETURN NULL;
END;
$function$;

-- 5. The triggers -----------------------------------------------------------
-- Postgres allows a transition table only on a single-event trigger, so each
-- event is its own trigger. Names: pool_read_<table>_<ins|upd|del>.
DO $do$
DECLARE
  -- table, route for INSERT/DELETE rows, whether UPDATE is diffed (else routed like INSERT)
  spec text[][] := ARRAY[
    ['pools',               'pool_id',       'diff'],
    ['pool_settings',       'pool_id',       'diff'],
    ['pool_members',        'pool_id',       'diff'],
    ['pool_entries',        'pool_id',       'diff'],
    ['shadow_entry_totals', 'pool_id',       'diff'],
    ['league_entry_totals', 'pool_id',       'diff'],
    ['entry_xp_state',      'entry_id',      'diff'],
    ['shadow_bonus_scores', 'pool_id',       'rows'],
    ['bonus_scores',        'entry_id',      'rows'],
    ['shadow_match_scores', 'pool_id',       'rows'],
    ['match_scores',        'pool_id',       'rows'],
    ['matches',             'tournament_id', 'diff'],
    ['match_conduct',       'match_id',      'rows'],
    ['tournament_awards',   'tournament_id', 'rows']
  ];
  t text; route text; upd text;
  i int;
BEGIN
  FOR i IN 1 .. array_length(spec, 1) LOOP
    t := spec[i][1]; route := spec[i][2]; upd := spec[i][3];

    -- A pool's own row is never deleted into a version (see header: no FK).
    IF t <> 'pools' THEN
      EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', 'pool_read_' || t || '_del', t);
      EXECUTE format(
        'CREATE TRIGGER %I AFTER DELETE ON public.%I REFERENCING OLD TABLE AS changed_rows '
        'FOR EACH STATEMENT EXECUTE FUNCTION public.pool_read_bump_rows(%L)',
        'pool_read_' || t || '_del', t, route);
    END IF;

    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', 'pool_read_' || t || '_ins', t);
    EXECUTE format(
      'CREATE TRIGGER %I AFTER INSERT ON public.%I REFERENCING NEW TABLE AS changed_rows '
      'FOR EACH STATEMENT EXECUTE FUNCTION public.pool_read_bump_rows(%L)',
      'pool_read_' || t || '_ins', t, route);

    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', 'pool_read_' || t || '_upd', t);
    IF upd = 'diff' THEN
      EXECUTE format(
        'CREATE TRIGGER %I AFTER UPDATE ON public.%I REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows '
        'FOR EACH STATEMENT EXECUTE FUNCTION public.pool_read_bump_updated()',
        'pool_read_' || t || '_upd', t);
    ELSE
      EXECUTE format(
        'CREATE TRIGGER %I AFTER UPDATE ON public.%I REFERENCING NEW TABLE AS changed_rows '
        'FOR EACH STATEMENT EXECUTE FUNCTION public.pool_read_bump_rows(%L)',
        'pool_read_' || t || '_upd', t, route);
    END IF;
  END LOOP;
END
$do$;

-- users: UPDATE only (a new user is in no pool; a deleted one leaves through
-- pool_members' DELETE).
DROP TRIGGER IF EXISTS pool_read_users_upd ON public.users;
CREATE TRIGGER pool_read_users_upd
  AFTER UPDATE ON public.users
  REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows
  FOR EACH STATEMENT EXECUTE FUNCTION public.pool_read_bump_updated();

-- 6. The read: one call, one string -----------------------------------------
-- "<pool version>.<tournament version>", 0 where nothing has been raised yet.
CREATE OR REPLACE FUNCTION public.pool_read_key(p_pool_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT COALESCE((SELECT v.version FROM public.pool_read_version v WHERE v.pool_id = p_pool_id), 0)::text
      || '.'
      || COALESCE((SELECT t.version
                   FROM public.pools p
                   JOIN public.tournament_read_version t ON t.tournament_id = p.tournament_id
                   WHERE p.pool_id = p_pool_id), 0)::text;
$function$;

REVOKE ALL ON FUNCTION public.pool_read_key(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pool_read_key(uuid) TO service_role;

COMMENT ON FUNCTION public.pool_read_key(uuid) IS
  'Migration 209. The website pool page''s cache key: "<pool_read_version>.<tournament_read_version>", 0 where unset. service_role only.';

COMMIT;

-- ============================================================
-- CHECKED BEFORE APPLYING, 2026-12-11, production, rolled back
-- ============================================================
-- The whole migration ran in a transaction that ended in RAISE. md5(prosrc) of
-- pool_read_bump_rows / pool_read_bump_updated / bump_pool_read_versions /
-- pool_read_key matched this file (bf96a4a2… / 80e741fc… / 8bdc872f… /
-- 21499c08…). 42 triggers.
--
-- Nine writes that must NOT count left both keys at 0.0: a member's chat read
-- marker, a picks save time + recap marker, a no-op rename, the settings and pool
-- `updated_at` stamps, a league `exact_count` (not read), a no-op username, the
-- sync's no-op rewrite of every fixture, and the XP stamp.
--
-- Writes that MUST count moved only their own half, once per statement:
--   submit flag on one entry           wc 0.0 -> 1.0
--   a scoring setting                  wc 1.0 -> 2.0
--   XP on all 192 entries, 1 statement wc 2.0 -> 3.0
--   the live minute on one fixture     wc 3.0 -> 3.1 (tournament half)
--   a member's display name            league 0.0 -> 1.0, and the 21 pools they are in
--   every league total (77 rows)       league 1.0 -> 2.0, 16 ms for the statement
--
-- Cost: pool_read_key 0.58 ms. A diffed UPDATE of every World Cup entry with no
-- change (4,976 rows) was no slower with the trigger (540 ms with, 670 without —
-- noise). The trigger's own work for a change to every shadow total (4,269
-- rows, 355 pools): the diff 23 ms, raising the 355 versions 9–12 ms. One pool
-- 1.4 ms. (A first with/without comparison showed 1,115 vs 346 ms, but the
-- second run re-updated rows the transaction already held; measured in
-- isolation the trigger is ~35 ms of that.)

