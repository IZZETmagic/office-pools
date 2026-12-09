-- =============================================================
-- 203 — A FIXTURE UPDATE GOES OUT ONCE PER SEASON
-- =============================================================
-- Recommendation 10 of "SportPool data from database to screen", item 4 of
-- drafts/2026-12-09_finishing_the_open_recommendations_plan.md.
--
-- ## What was wrong
--
-- `broadcast_league_fixtures()` (125) sends the same `fixtures_update` message
-- to EVERY live pool playing the season, one `realtime.send` per pool. The
-- message has no pool in it: it is the season's score, status and minute.
-- Sunday 6 December: 3,679 sends for 1,485 different updates. The Premier
-- League has 8 live pools, so it sent each update 8 times, and the count grows
-- with every pool created on a season.
--
-- ## What this does
--
-- 1. The function ALSO sends each update once to `season:{season_id}:fixtures`.
--    Same event name, same payload. Only seasons with at least one live pool:
--    nobody can be listening to a season nobody plays.
-- 2. The per-pool sends STAY ON for now. App builds older than the update
--    that moves to the season topic only listen on `pool:{id}:leaderboard`,
--    and they keep working until the per-pool switch is turned off.
-- 3. A read rule on `realtime.messages`: any signed-in user may join a
--    `season:{uuid}:fixtures` topic. Fixture scores are public football
--    results; there is no member data in the message. There is NO write rule,
--    so no client can send on the topic.
--
-- Two new switches in `sync_settings`, both absent = ON:
--   league_fixture_broadcast_season_topic   the new send
--   league_fixture_broadcast_per_pool       the old sends
-- The existing `league_fixture_broadcast_enabled` and the master
-- `leaderboard_broadcast_enabled` still stop everything, as before.
--
-- ⚠ DURING THE CHANGEOVER EACH UPDATE GOES OUT ONE EXTRA TIME (per-pool sends
-- plus one season send). The saving arrives when the per-pool switch goes off.
-- That switch is a separate settings write, gated on: the website live 48 h,
-- most app launches on the new update on both platforms, and a full weekend
-- of both sends with matching counts.
--
-- ⚠ THE TRIGGER IS NOT TOUCHED. Only the function body changes. The trigger's
-- name decides when it fires relative to the scorer, and its transition tables
-- are what keep the sync's per-tick liveness stamp silent (see 125).
--
-- ## Checked before writing (2026-12-09)
--
--   * live md5(prosrc) = 81fe5e2e5824678e50244953facf56f5, identical to 125's
--     file, and 125 is the only definition. This replaces it from that file.
--   * realtime.messages has one policy, "pool members receive pool
--     broadcasts", scoped to `pool:%` topics. A `season:` topic matches none
--     of it, so without the new rule nobody could join.
--
-- ## Rollback
--
--   * Instant, no deploy: set `league_fixture_broadcast_season_topic` to false.
--   * Full: re-run 125's CREATE OR REPLACE of this function, then
--     DROP POLICY "signed-in users receive season fixture broadcasts"
--       ON realtime.messages;
--
-- Idempotent.
-- =============================================================

CREATE OR REPLACE FUNCTION public.broadcast_league_fixtures()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  s record;  -- one row per season touched by this statement
  p record;  -- one row per pool playing that season
  v_msg jsonb;
  v_season_topic boolean;
  v_per_pool boolean;
BEGIN
  -- ⚠ FIRST, and cheap: a statement trigger fires on an UPDATE that matched
  -- nothing, and there is no reason to read settings to send nothing.
  IF NOT EXISTS (SELECT 1 FROM new_rows) THEN
    RETURN NULL;
  END IF;

  IF COALESCE(
       (SELECT setting_value FROM sync_settings
         WHERE setting_key = 'league_fixture_broadcast_enabled'),
       to_jsonb(true)) = to_jsonb(false)
     OR COALESCE(
       (SELECT setting_value FROM sync_settings
         WHERE setting_key = 'leaderboard_broadcast_enabled'),
       to_jsonb(true)) = to_jsonb(false)
  THEN
    RETURN NULL;
  END IF;

  -- 203. Absent means ON for both, so applying this changes nothing until a
  -- switch is written.
  v_season_topic := COALESCE(
    (SELECT setting_value FROM sync_settings
      WHERE setting_key = 'league_fixture_broadcast_season_topic'),
    to_jsonb(true)) IS DISTINCT FROM to_jsonb(false);
  v_per_pool := COALESCE(
    (SELECT setting_value FROM sync_settings
      WHERE setting_key = 'league_fixture_broadcast_per_pool'),
    to_jsonb(true)) IS DISTINCT FROM to_jsonb(false);

  IF NOT v_season_topic AND NOT v_per_pool THEN
    RETURN NULL;
  END IF;

  -- ⚠ GROUPED BY SEASON rather than assuming one. The sync writes one season
  -- per statement, but an admin correction or a backfill need not, and a
  -- cross-season statement would otherwise send one season's scores to the
  -- other season's pools.
  FOR s IN
    SELECT f.season_id,
           jsonb_agg(
             jsonb_build_object(
               -- ⚠ KEYS MATCH THE CLIENT'S FIXTURE SHAPE EXACTLY, so a message
               -- can be spread over a fixture with no translation layer. The
               -- matchweek NUMBER rides along so a client watching week 2 can
               -- drop a message about week 3 without asking anything.
               'number',      f.fixture_number,
               'matchweek',   mw.matchweek_number,
               'homeScore',   f.home_goals,
               'awayScore',   f.away_goals,
               'status',      f.status,
               'isCompleted', f.is_completed,
               'liveMinute',  f.live_minute,
               'livePeriod',  f.live_period,
               'liveAdded',   f.live_added
             ) ORDER BY f.fixture_number
           ) AS fixtures
      FROM new_rows f
      -- ⚠ THE FILTER. Same eight values, compared to what they were. Arm (a)
      -- of the sync touches only last_synced_at, so every row it stamped fails
      -- this predicate and the statement sends nothing at all.
      JOIN old_rows o ON o.fixture_id = f.fixture_id
       AND (o.status, o.status_detail, o.home_goals, o.away_goals,
            o.is_completed, o.live_minute, o.live_period, o.live_added)
           IS DISTINCT FROM
           (f.status, f.status_detail, f.home_goals, f.away_goals,
            f.is_completed, f.live_minute, f.live_period, f.live_added)
      -- INNER JOIN: a fixture with no matchweek cannot be placed on any card,
      -- so there is nothing to say about it.
      JOIN league_matchweeks mw ON mw.matchweek_id = f.matchweek_id
     GROUP BY f.season_id
  LOOP
    v_msg := jsonb_build_object('season_id', s.season_id, 'fixtures', s.fixtures);

    -- 203. ONE send for the whole season. Skipped when no live pool plays the
    -- season, which is the same "nobody is watching" rule the per-pool loop
    -- applies by having nothing to loop over.
    IF v_season_topic AND EXISTS (
      SELECT 1 FROM pools
       WHERE league_season_id = s.season_id
         AND archived_at IS NULL
    ) THEN
      PERFORM realtime.send(
        v_msg,
        'fixtures_update',
        'season:' || s.season_id::text || ':fixtures',
        true                            -- private: joined under 203's read rule
      );
    END IF;

    -- The old sends, kept for app builds that listen on the pool topic. Turned
    -- off by `league_fixture_broadcast_per_pool` once those builds are gone;
    -- a later migration removes the loop.
    IF v_per_pool THEN
      FOR p IN
        SELECT pool_id FROM pools
         WHERE league_season_id = s.season_id
           AND archived_at IS NULL      -- nobody is watching an archived pool
      LOOP
        PERFORM realtime.send(
          v_msg,
          'fixtures_update',
          'pool:' || p.pool_id::text || ':leaderboard',
          true                          -- private: same topic, same policy as 060
        );
      END LOOP;
    END IF;
  END LOOP;

  RETURN NULL;
END;
$fn$;

COMMENT ON FUNCTION public.broadcast_league_fixtures() IS
  'Sends live fixture state — score, status, minute — as a `fixtures_update` '
  'event: once to the season:{id}:fixtures topic (203), and, while '
  'league_fixture_broadcast_per_pool is not false, to every live pool''s '
  'pool:{id}:leaderboard topic (125) for app builds that still listen there. '
  'Statement-level over a transition table: ten fixtures kicking off together '
  'is one message per topic, not ten. MUST be attached with BOTH transition '
  'tables — it compares the eight live columns old-to-new and sends nothing '
  'when they match, which is what keeps league_apply_fixture_sync''s per-tick '
  'last_synced_at stamp silent. Honours league_fixture_broadcast_enabled, '
  'league_fixture_broadcast_season_topic, league_fixture_broadcast_per_pool and '
  'the leaderboard_broadcast_enabled master switch; absent means on. '
  'Migrations 125, 203.';

-- ⚠ ANY SIGNED-IN USER, ANY SEASON, READ ONLY. Fixture state is public
-- football; the message carries no member, pick or pool. The topic is matched
-- exactly (a uuid between the two fixed parts), so this rule cannot be stretched
-- to cover a topic shape someone adds later.
DROP POLICY IF EXISTS "signed-in users receive season fixture broadcasts"
  ON realtime.messages;
CREATE POLICY "signed-in users receive season fixture broadcasts"
  ON realtime.messages
  FOR SELECT
  TO authenticated
  USING (
    extension = 'broadcast'
    AND realtime.topic() ~ '^season:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:fixtures$'
  );

-- =============================================================
-- VERIFY
-- =============================================================
--   select md5(prosrc) from pg_proc where proname = 'broadcast_league_fixtures';
--   -- must no longer be 81fe5e2e…
--
--   select pg_get_triggerdef(oid) from pg_trigger
--    where tgrelid = 'league_fixtures'::regclass and not tgisinternal
--      and tgname = 'broadcast_league_fixtures_upd';
--   -- unchanged: AFTER UPDATE, BOTH transition tables, FOR EACH STATEMENT
--
-- Both sends, counted over a match window (messages are kept a few days):
--
--   select case when topic like 'season:%' then 'season' else 'pool' end as kind,
--          count(*)
--     from realtime.messages
--    where event = 'fixtures_update' and inserted_at > now() - interval '1 day'
--    group by 1;
--   -- season count = the number of different updates; pool count = season
--   -- count × live pools on that season.
