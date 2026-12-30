-- What a Showdown duel touches, shaped like production on 2026-12-30: columns, types, defaults and checks.
-- The functions are not here: run.sh takes them from the newest migration that defines each one.

CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role BYPASSRLS;
-- As in production: whatever a migration makes is open to everybody until the migration closes it.
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;

-- Who is asking. A test sets it with: SET test.uid = '…'
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated;

-- Broadcasts are written down instead of sent.
CREATE SCHEMA realtime;
CREATE TABLE realtime.sent (payload jsonb, event text, topic text, private boolean);
CREATE FUNCTION realtime.send(payload jsonb, event text, topic text, private boolean DEFAULT true) RETURNS void
  LANGUAGE sql AS $$ INSERT INTO realtime.sent VALUES (payload, event, topic, private) $$;

-- Jobs are listed, never run.
CREATE SCHEMA cron;
CREATE TABLE cron.job (jobname text PRIMARY KEY, schedule text, command text);
CREATE FUNCTION cron.schedule(n text, s text, c text) RETURNS void LANGUAGE sql AS $$ INSERT INTO cron.job VALUES (n, s, c) $$;
CREATE FUNCTION cron.unschedule(n text) RETURNS void LANGUAGE sql AS $$ DELETE FROM cron.job WHERE jobname = n $$;

CREATE TABLE users (
  user_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid,
  username varchar(50) NOT NULL
);
CREATE TABLE league_seasons (
  season_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_count integer NOT NULL CHECK (club_count BETWEEN 4 AND 30),
  matchweek_count integer NOT NULL CHECK (matchweek_count BETWEEN 1 AND 60)
);
CREATE TABLE pools (
  pool_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz DEFAULT now(),
  league_season_id uuid REFERENCES league_seasons,
  league_depth text,
  league_mode text,
  league_start_matchweek integer,
  archived_at timestamptz
);
-- With production's checks: a notice cannot exist without a sentence that says how it works.
CREATE TABLE notification_types (
  type_key text PRIMARY KEY CHECK (type_key ~ '^[a-z][a-z0-9_]{2,47}$'),
  category text NOT NULL CHECK (category IN ('POOL_ACTIVITY', 'PREDICTIONS', 'MATCH_RESULTS', 'LEADERBOARD', 'ADMIN', 'COMMUNITY', 'GAMIFICATION', 'NEWS')),
  modes text[] CHECK (modes IS NULL OR (cardinality(modes) > 0 AND modes <@ ARRAY['full_tournament', 'progressive', 'bracket_picker', 'pickem', 'showdown', 'last_man_standing', 'table'])),
  channels text[] NOT NULL CHECK (cardinality(channels) > 0 AND channels <@ ARRAY['email', 'push', 'inapp']),
  is_transactional boolean NOT NULL DEFAULT false,
  expires text NOT NULL CHECK (expires IN ('at_deadline', 'after_window', 'never')),
  expiry_window interval,
  status text NOT NULL DEFAULT 'live' CHECK (status IN ('live', 'planned', 'retired')),
  disclosure_sentence text NOT NULL CHECK (char_length(btrim(disclosure_sentence)) BETWEEN 20 AND 200),
  CHECK ((expires = 'after_window') = (expiry_window IS NOT NULL))
);
CREATE TABLE pool_members (
  member_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pool_id uuid NOT NULL REFERENCES pools ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users
);
CREATE TABLE pool_entries (
  entry_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid REFERENCES pool_members ON DELETE SET NULL,
  entry_name text NOT NULL DEFAULT 'Entry 1',
  created_at timestamptz NOT NULL DEFAULT now(),
  pool_id uuid REFERENCES pools ON DELETE CASCADE,
  user_id uuid REFERENCES users,
  retired_at timestamptz
);
CREATE TABLE league_clubs (
  club_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id uuid NOT NULL REFERENCES league_seasons,
  name text NOT NULL,
  crest_url text,
  external_club_id integer NOT NULL
);
CREATE TABLE league_matchweeks (
  matchweek_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id uuid NOT NULL REFERENCES league_seasons,
  matchweek_number integer NOT NULL CHECK (matchweek_number BETWEEN 1 AND 60),
  first_kickoff_at timestamptz,
  lock_at timestamptz,
  ranks_snapshot_at timestamptz,
  UNIQUE (season_id, matchweek_number)
);
CREATE TABLE league_fixtures (
  fixture_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id uuid NOT NULL REFERENCES league_seasons,
  matchweek_id uuid NOT NULL REFERENCES league_matchweeks,
  fixture_number integer NOT NULL,
  home_club_id uuid NOT NULL REFERENCES league_clubs,
  away_club_id uuid NOT NULL REFERENCES league_clubs,
  kickoff_at timestamptz NOT NULL,
  home_goals integer,
  away_goals integer,
  status text NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled', 'live', 'completed', 'postponed', 'cancelled')),
  is_completed boolean NOT NULL DEFAULT false,
  UNIQUE (season_id, fixture_number),
  CHECK (NOT is_completed OR home_goals IS NOT NULL)
);
CREATE TABLE league_predictions (
  prediction_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id uuid NOT NULL REFERENCES pool_entries ON DELETE CASCADE,
  fixture_id uuid NOT NULL REFERENCES league_fixtures,
  predicted_home_score integer,
  predicted_away_score integer,
  predicted_outcome text CHECK (predicted_outcome IN ('home', 'draw', 'away')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (entry_id, fixture_id)
);
CREATE TABLE league_match_scores (
  entry_id uuid NOT NULL REFERENCES pool_entries ON DELETE CASCADE,
  fixture_id uuid NOT NULL REFERENCES league_fixtures,
  pool_id uuid NOT NULL REFERENCES pools ON DELETE CASCADE,
  matchweek_number integer NOT NULL,
  score_type text NOT NULL CHECK (score_type IN ('exact', 'winner_gd', 'winner', 'miss')),
  total_points integer NOT NULL,
  predicted_home_score integer,
  predicted_away_score integer,
  predicted_outcome text CHECK (predicted_outcome IN ('home', 'draw', 'away')),
  PRIMARY KEY (entry_id, fixture_id)
);
CREATE TABLE league_duels (
  duel_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pool_id uuid NOT NULL REFERENCES pools ON DELETE CASCADE,
  matchweek_number integer NOT NULL,
  entry_a uuid NOT NULL REFERENCES pool_entries ON DELETE CASCADE,
  entry_b uuid REFERENCES pool_entries ON DELETE CASCADE,
  accuracy_a integer,
  accuracy_b integer,
  points_a integer,
  points_b integer,
  settled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  drawn_at timestamptz,
  CONSTRAINT duel_distinct_ck CHECK (entry_b IS NULL OR entry_a <> entry_b),
  CONSTRAINT duel_mw_ck CHECK (matchweek_number BETWEEN 1 AND 60)
);
CREATE UNIQUE INDEX ON league_duels (pool_id, matchweek_number, entry_a);
CREATE UNIQUE INDEX ON league_duels (pool_id, matchweek_number, entry_b) WHERE entry_b IS NOT NULL;
CREATE TABLE league_entry_totals (
  entry_id uuid PRIMARY KEY REFERENCES pool_entries ON DELETE CASCADE,
  pool_id uuid NOT NULL REFERENCES pools ON DELETE CASCADE,
  match_points integer NOT NULL DEFAULT 0,
  bonus_points integer NOT NULL DEFAULT 0,
  point_adjustment integer NOT NULL DEFAULT 0,
  total_points integer NOT NULL DEFAULT 0,
  final_rank integer,
  previous_final_rank integer,
  exact_count integer NOT NULL DEFAULT 0,
  correct_count integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  duel_points integer NOT NULL DEFAULT 0,
  rounds_won integer NOT NULL DEFAULT 0
);
CREATE TABLE league_entry_rank_history (
  entry_id uuid NOT NULL REFERENCES pool_entries ON DELETE CASCADE,
  pool_id uuid NOT NULL REFERENCES pools ON DELETE CASCADE,
  matchweek_number integer NOT NULL,
  rank integer NOT NULL,
  PRIMARY KEY (entry_id, matchweek_number)
);
CREATE TABLE league_trophies (
  entry_id uuid NOT NULL REFERENCES pool_entries ON DELETE CASCADE,
  pool_id uuid NOT NULL REFERENCES pools ON DELETE CASCADE,
  trophy text NOT NULL,
  occasion text NOT NULL,
  matchweek_number integer NOT NULL,
  fixture_id uuid,
  PRIMARY KEY (entry_id, trophy, occasion)
);

-- ---------------------------------------------------------------- the test's own tools
CREATE SCHEMA t;
CREATE TABLE t.checks (n serial, name text, ok boolean);
CREATE FUNCTION t.eq(name text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO t.checks (name, ok) VALUES (name, got IS NOT DISTINCT FROM want);
  IF got IS NOT DISTINCT FROM want THEN RAISE NOTICE 'ok   %', name;
  ELSE RAISE WARNING 'FAIL %: expected %, got %', name, coalesce(want, 'null'), coalesce(got, 'null'); END IF;
END $$;
CREATE FUNCTION t.done() RETURNS void LANGUAGE plpgsql AS $$
DECLARE bad int; total int;
BEGIN
  SELECT count(*) FILTER (WHERE NOT ok), count(*) INTO bad, total FROM t.checks;
  IF bad > 0 OR total = 0 THEN RAISE EXCEPTION '% of % checks failed', bad, total; END IF;
  RAISE NOTICE '% checks passed', total;
END $$;
