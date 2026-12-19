-- =============================================================
-- 216 — THE CLOCK STARTS WHEN THE MINUTE DOES
-- =============================================================
-- Phase 1 of drafts/2026-12-19_live_match_realtime_plan.md. Ryan, 2026-12-19:
-- "Yes, go real-time."
--
-- ## What was wrong
--
-- The feed gives a whole minute (`elapsed`) and nothing finer. The app's match
-- header made up the seconds itself, counting 00→59 from the moment ITS OWN
-- SCREEN OPENED (mobile/lib/useMatchClock.ts). So leaving the match and coming
-- back restarted the seconds at :00, two phones on the same match showed two
-- different times, and opening the page at a real 67:40 showed 67:00.
--
-- The provider cannot fix that for us: `fixture.periods.first/second` (the
-- half kick-off times) came back NULL for both live league games probed on
-- 2026-12-19, and the stored kickoff is often minutes out (La Liga 1570495 was
-- stored 20:00Z and read 22' at 20:26Z). The only honest anchor is OUR OWN
-- OBSERVATION: when the sync first saw the minute that is now on the row.
--
-- ## What this does
--
-- 1. `league_fixtures.live_clock_at` — when the current minute began, as the
--    sync saw it. NULL whenever the fixture is not live.
-- 2. `league_apply_fixture_sync` stamps it in the same UPDATE that writes the
--    clock, from `p_now`, whenever the minute, stoppage or period moves (or the
--    fixture has just gone live). A goal inside the same minute keeps it.
-- 3. `broadcast_league_fixtures` carries it as `liveClockAt` on every fixture,
--    and the message gains `sent_at` (the server's clock when sending), so a
--    device can correct for its own clock being wrong.
--
-- ⚠ ACCURACY IS THE SYNC'S, NOT THE CLOCK'S. Until Phase 2's faster tick, the
-- anchor is the moment of the minute sync that saw the change — measured
-- 2026-12-19 that ran about 10 s behind the provider's own change, and it
-- varies by game. What this guarantees now is that the clock is the SAME for
-- everyone and survives a screen being reopened.
--
-- ## Checked before writing (2026-12-19)
--
--   * live md5(prosrc) of league_apply_fixture_sync = d3c9db2a8fe74006f0e42fa1c6b02125,
--     identical to 105's file body. 105 is its latest definition.
--   * live md5(prosrc) of broadcast_league_fixtures = 6aff98b5423b2a730305c8d915d9a0b3,
--     identical to 203's file body. 203 is its latest definition.
--   * Both bodies below are 105's and 203's verbatim, plus only the lines
--     marked "216".
--   * league_fixtures has no column-level ACLs (pg_attribute.attacl all NULL),
--     so the table grants cover the new column; no GRANT is needed.
--   * Neither trigger is touched. The broadcast still fires only when one of
--     its eight live columns moved, and live_clock_at only moves with them, so
--     the per-tick last_synced_at stamp stays silent exactly as before.
--
-- ## Deploy order — the column BEFORE any code that selects it
--
-- The web's season read (lib/league/seasonRead.ts) selects `live_clock_at`
-- after this ships. A deploy that lands before this migration would have
-- PostgREST reject the whole select and blank every league page. Apply this
-- first, confirm with `scripts/verify-select-columns.ts`, then deploy.
-- Older app builds ignore the new keys; nothing they read changes.
--
-- ## Rollback
--
--   * Re-run 105's CREATE OR REPLACE of league_apply_fixture_sync and 203's of
--     broadcast_league_fixtures. The column can stay; nothing requires it.
--
-- Idempotent.
-- =============================================================

ALTER TABLE public.league_fixtures
  ADD COLUMN IF NOT EXISTS live_clock_at timestamptz;

COMMENT ON COLUMN public.league_fixtures.live_clock_at IS
  'When the minute now in live_minute began, as the fixture sync first saw it '
  '(its p_now). NULL whenever the fixture is not live. Clients count the '
  'seconds of a live clock from this, so every device agrees and reopening a '
  'screen does not restart the count. Written only by '
  'league_apply_fixture_sync. Migration 216.';


CREATE OR REPLACE FUNCTION public.league_apply_fixture_sync(
  p_season_id uuid,
  p_seen      text[],
  p_rows      jsonb,
  p_now       timestamptz
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $fn$
DECLARE
  v_seen    int   := 0;
  v_changed jsonb := '[]'::jsonb;
BEGIN
  -- Serialise ingest per season. Nothing else does: the route's sweep lock covers
  -- the recalc sweep, not the target loop, and two overlapping runs leave
  -- completed_fixture_count permanently undercounted (the statement trigger's
  -- snapshot aggregate vs its EvalPlanQual re-check). Transaction-scoped, free
  -- when uncontended.
  PERFORM pg_advisory_xact_lock(hashtextextended(p_season_id::text, 0));

  -- (a) Liveness stamp for EVERY row the arm compared, changed or not. Assigns
  --     ONLY last_synced_at, which is absent from
  --     trg_refresh_league_matchweek_window_upd's UPDATE OF list, so this costs no
  --     matchweek recompute. Without it, "the arm looked and found nothing to do"
  --     is indistinguishable in the durable store from "the arm never ran".
  --     manual_override rows are excluded here too: we did not look at them.
  IF p_seen IS NOT NULL AND array_length(p_seen, 1) > 0 THEN
    UPDATE league_fixtures f
       SET last_synced_at = p_now
     WHERE f.season_id = p_season_id
       AND f.external_fixture_id = ANY (p_seen)
       AND NOT f.manual_override;
    GET DIAGNOSTICS v_seen = ROW_COUNT;
  END IF;

  -- (b) The value write. Skipped entirely when there is nothing to write, so a
  --     quiet tick fires the window trigger zero times (a statement trigger fires
  --     even when the UPDATE matches no rows).
  IF p_rows IS NOT NULL AND jsonb_array_length(p_rows) > 0 THEN
    WITH r AS (
      -- Every optional field is paired with an explicit set_* flag. jsonb_to_recordset
      -- renders an ABSENT key and an explicit JSON null identically as SQL NULL, so
      -- without the flags "clear the score" and "do not touch the score" would be the
      -- same payload — and `status` is NOT NULL, `is_completed` is NOT NULL DEFAULT
      -- false, so getting it wrong either errors loudly or silently un-completes a
      -- finished fixture.
      SELECT * FROM jsonb_to_recordset(p_rows) AS x(
        external_fixture_id  text,
        set_status           boolean,
        status               text,
        set_status_detail    boolean,
        status_detail        text,
        set_goals            boolean,
        home_goals           integer,
        away_goals           integer,
        set_completed        boolean,
        is_completed         boolean,
        set_live             boolean,
        live_minute          integer,
        live_period          text,
        live_added           integer,
        -- L11. Both nullable timestamps, both behind their own flag for the same
        -- reason as the score.
        set_kickoff          boolean,
        kickoff_at           timestamptz,
        set_original_kickoff boolean,
        original_kickoff_at  timestamptz
      )
    ),
    resolved AS (
      SELECT
        f.fixture_id,
        CASE WHEN COALESCE(r.set_status,        false) THEN r.status                        ELSE f.status        END AS n_status,
        CASE WHEN COALESCE(r.set_status_detail, false) THEN r.status_detail                 ELSE f.status_detail END AS n_status_detail,
        CASE WHEN COALESCE(r.set_goals,         false) THEN r.home_goals                    ELSE f.home_goals    END AS n_home_goals,
        CASE WHEN COALESCE(r.set_goals,         false) THEN r.away_goals                    ELSE f.away_goals    END AS n_away_goals,
        CASE WHEN COALESCE(r.set_completed,     false) THEN COALESCE(r.is_completed, false) ELSE f.is_completed  END AS n_is_completed,
        CASE WHEN COALESCE(r.set_live,          false) THEN r.live_minute                   ELSE f.live_minute   END AS n_live_minute,
        CASE WHEN COALESCE(r.set_live,          false) THEN r.live_period                   ELSE f.live_period   END AS n_live_period,
        CASE WHEN COALESCE(r.set_live,          false) THEN r.live_added                    ELSE f.live_added    END AS n_live_added,
        -- ⚠ `AND NOT f.is_completed` is the guard, and it reads the CURRENT row
        -- rather than the incoming one on purpose: what matters is whether this
        -- fixture had already been played before the feed spoke.
        CASE WHEN COALESCE(r.set_kickoff, false) AND NOT f.is_completed
             THEN r.kickoff_at ELSE f.kickoff_at END AS n_kickoff_at,
        -- COALESCE, not CASE: the first original recorded is the one that stands.
        CASE WHEN COALESCE(r.set_original_kickoff, false) AND NOT f.is_completed
             THEN COALESCE(f.original_kickoff_at, r.original_kickoff_at)
             ELSE f.original_kickoff_at END AS n_original_kickoff_at
      FROM r
      JOIN league_fixtures f
        ON f.season_id           = p_season_id
       AND f.external_fixture_id = r.external_fixture_id
      -- manual_override enforced in SQL as well as in TypeScript. An unknown
      -- external_fixture_id simply fails to join: never inserted, never an error.
      WHERE NOT f.manual_override
    ),
    upd AS (
      UPDATE league_fixtures f
         SET status              = v.n_status,
             status_detail       = v.n_status_detail,
             home_goals          = v.n_home_goals,
             away_goals          = v.n_away_goals,
             is_completed        = v.n_is_completed,
             -- rising edge only; cleared when a completion is withdrawn (see
             -- league_fixtures_completed_at_ck).
             completed_at        = CASE WHEN v.n_is_completed THEN COALESCE(f.completed_at, p_now) ELSE NULL END,
             live_minute         = v.n_live_minute,
             live_period         = v.n_live_period,
             live_added          = v.n_live_added,
             -- 216. When the minute now on the row began, as far as we can
             -- tell: the moment this sweep first saw it. Restamped only when
             -- the clock itself moves (minute, stoppage or period) or the
             -- fixture has just gone live; a goal in the same minute keeps the
             -- anchor. Cleared the moment the fixture is not live, so a stale
             -- anchor can never outlive its match.
             --
             -- ⚠ `f.` IS THE ROW BEFORE THIS UPDATE — that is Postgres's rule
             -- for the right-hand side of SET — so the comparison is old clock
             -- against new clock, the same pair the WHERE below compares.
             live_clock_at       = CASE
               WHEN v.n_status IS DISTINCT FROM 'live' THEN NULL
               WHEN f.live_clock_at IS NULL
                 OR f.status IS DISTINCT FROM 'live'
                 OR (f.live_minute, f.live_period, f.live_added)
                    IS DISTINCT FROM
                    (v.n_live_minute, v.n_live_period, v.n_live_added)
               THEN p_now
               ELSE f.live_clock_at
             END,
             kickoff_at          = v.n_kickoff_at,
             original_kickoff_at = v.n_original_kickoff_at,
             last_synced_at      = p_now
        FROM resolved v
       WHERE f.fixture_id = v.fixture_id
         -- RETURNING must count values APPLIED, not rows MATCHED. Without this
         -- predicate a cast bug that writes NULL to six fixtures still returns six
         -- rows and reports changed=6.
         AND (f.status, f.status_detail, f.home_goals, f.away_goals,
              f.is_completed, f.live_minute, f.live_period, f.live_added,
              f.kickoff_at, f.original_kickoff_at)
             IS DISTINCT FROM
             (v.n_status, v.n_status_detail, v.n_home_goals, v.n_away_goals,
              v.n_is_completed, v.n_live_minute, v.n_live_period, v.n_live_added,
              v.n_kickoff_at, v.n_original_kickoff_at)
      RETURNING f.fixture_id, f.external_fixture_id, f.status,
                f.home_goals, f.away_goals, f.is_completed,
                -- The caller scores off home_goals/away_goals and re-reads the
                -- standings off is_completed; a move carries neither, so it rides
                -- along in `changed` costing nothing and can be logged.
                f.kickoff_at, f.original_kickoff_at
    )
    SELECT COALESCE(jsonb_agg(to_jsonb(u)), '[]'::jsonb) INTO v_changed FROM upd u;
  END IF;

  RETURN jsonb_build_object('seen', v_seen, 'changed', v_changed);
END;
$fn$;

COMMENT ON FUNCTION public.league_apply_fixture_sync(uuid, text[], jsonb, timestamptz) IS
  'Applies one api-football sweep for a season, in one statement. Serialised per '
  'season by an advisory lock. Stamps last_synced_at on every row seen; writes '
  'values only where a set_* flag says to and the value actually differs. '
  'Never writes: matchweek_id (L6 owns re-homing), and nothing at all to a '
  'manual_override row. 105 ADDED kickoff_at + original_kickoff_at (L11): a '
  'reschedule is written unless the fixture is already completed, and the '
  'original is COALESCEd so the first one recorded survives. Moving a kickoff '
  'fires trg_refresh_league_matchweek_window_upd, which re-derives lock_at for '
  'every matchweek that is not already locked. 216 ADDED live_clock_at: '
  'stamped p_now when the live clock (minute, period, stoppage) moves or the '
  'fixture goes live, cleared when it is not live.';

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
               'liveAdded',   f.live_added,
               -- 216. When the minute above began (league_apply_fixture_sync
               -- stamps it). A client counts its seconds from this instead of
               -- from when its own screen opened.
               'liveClockAt', f.live_clock_at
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
    -- 216. `sent_at` is the server's clock at the moment of sending, so a
    -- device whose own clock is wrong can measure the gap and still count the
    -- seconds from `liveClockAt` correctly. clock_timestamp(), not now():
    -- now() is the start of the sync's transaction, seconds earlier.
    v_msg := jsonb_build_object('season_id', s.season_id, 'fixtures', s.fixtures,
                                'sent_at', clock_timestamp());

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
  'Sends live fixture state — score, status, minute, and since 216 the minute''s '
  'start (liveClockAt) plus the server''s send time (sent_at) — as a '
  '`fixtures_update` event: once to the season:{id}:fixtures topic (203), and, '
  'while league_fixture_broadcast_per_pool is not false, to every live pool''s '
  'pool:{id}:leaderboard topic (125) for app builds that still listen there. '
  'Statement-level over a transition table: ten fixtures kicking off together '
  'is one message per topic, not ten. MUST be attached with BOTH transition '
  'tables — it compares the eight live columns old-to-new and sends nothing '
  'when they match, which is what keeps league_apply_fixture_sync''s per-tick '
  'last_synced_at stamp silent. Honours league_fixture_broadcast_enabled, '
  'league_fixture_broadcast_season_topic, league_fixture_broadcast_per_pool and '
  'the leaderboard_broadcast_enabled master switch; absent means on. '
  'Migrations 125, 203, 216.';

-- =============================================================
-- VERIFY
-- =============================================================
--   select column_name, data_type from information_schema.columns
--    where table_name = 'league_fixtures' and column_name = 'live_clock_at';
--
--   select proname, md5(prosrc) from pg_proc
--    where proname in ('league_apply_fixture_sync', 'broadcast_league_fixtures');
--   -- both must differ from the hashes above, and match this file's bodies
--
-- During a live match, within a minute of applying:
--
--   select external_fixture_id, live_minute, live_period, live_clock_at, last_synced_at
--     from league_fixtures where status = 'live';
--   -- live_clock_at set, and equal to a last_synced_at of a sync tick
--
--   select inserted_at, payload->'sent_at', payload->'fixtures'->0->'liveClockAt'
--     from realtime.messages where topic like 'season:%'
--    order by inserted_at desc limit 3;
--
--   select count(*) from league_fixtures
--    where live_clock_at is not null and status <> 'live';
--   -- must be 0 once every finished match has had its final tick
