-- =============================================================
-- 213 — THE CATCH-UP SCORER IS NOT PUBLIC EITHER
-- =============================================================
-- Fix 1 of drafts/2026-12-15_four_orange_fixes_plan.md (the second full review,
-- finding R11-03 in drafts/2026-12-13_full_code_review.md).
--
-- `league_score_missed_fixtures(p_season_id)` (096) is the August catch-up: it
-- re-scores every completed fixture of a season that has no score rows and, to
-- stop a flood of stale "results are in" notices, MUTES the notice for the
-- fixtures it scores. It is SECURITY DEFINER, and like every function it was
-- created with PostgreSQL's default EXECUTE TO PUBLIC — so `anon` (the public
-- key in the website bundle) and every signed-in member could call it for any
-- season.
--
-- 102 ("the engines are not public") closed exactly this for the scoring
-- engines, but from a hand-written list, and this one was not on it.
--
-- Checked 2026-12-15 on production: no code, script or cron calls it, and
-- pg_stat_statements (since 2026-04-10) has 0 calls. It stays — it is the
-- documented tool for re-scoring a missed fixture — and runs only by hand, as
-- `postgres` or `service_role`.
--
-- Not in this migration: six more `league_*` SECURITY DEFINER functions are
-- still executable by `anon`, all READ-only (league_default_bands,
-- league_duel_is_revealed, league_duel_reveals_at, league_first_sealed_matchweek,
-- league_matchweek_series, league_table_filing_status). Some are called with the
-- user's client on purpose; which of them should be closed is a separate review.
-- =============================================================

REVOKE EXECUTE ON FUNCTION public.league_score_missed_fixtures(uuid) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.league_score_missed_fixtures(uuid) TO service_role;

-- DOWN (not run): GRANT EXECUTE ON FUNCTION public.league_score_missed_fixtures(uuid) TO PUBLIC;
-- — which would reopen the hole. There is no reason to.
