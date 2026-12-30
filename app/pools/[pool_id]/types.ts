// Shared types for pool detail page and all tab components

export type PoolData = {
  pool_id: string
  pool_name: string
  pool_code: string
  description: string | null
  status: string
  /** Join-ability, independent of `status` (migration 025). Null on pre-migration rows. */
  accepting_members: boolean | null
  /**
   * When an admin archived this pool; NULL = active (migration 040). Deliberately
   * NOT a `status` value: `status` is the competition lifecycle, this is visibility,
   * and a pool can be both completed and archived. Restore sets it back to NULL.
   */
  archived_at: string | null
  /** Who archived it, so members can be told who and when. Kept on restore. */
  archived_by: string | null
  is_private: boolean
  max_participants: number | null
  max_entries_per_user: number
  tournament_id: string
  /**
   * The league season this pool plays, for prediction_mode = league_pickem.
   * Carried ALONGSIDE tournament_id in the vertical slice rather than instead
   * of it — see drafts/2026-08-22_league_vertical_slice.md §1.
   */
  league_season_id: string | null
  /**
   * Level 1 of the league mode structure (plan §0.1): what kind of pool this
   * is. NULL for the 623 World Cup pools. Immutable after creation.
   */
  league_mode: 'pickem' | 'showdown' | 'last_man_standing' | 'table' | null
  /**
   * Level 2: how deep the picks go, for the two modes that have picks.
   * NULL for Table and Last Man Standing, and for every World Cup pool.
   *
   * It was missing from this type even though `poolData` selects `*` and the
   * column has existed since migration 064, so page.tsx read it through
   * `(pool as { league_depth?: … })` — the cast-a-league-into-a-shape-it-is-not
   * pattern that lib/predictionMode.ts was written to stamp out. Declared here
   * so callers can just read it.
   */
  league_depth: 'results' | 'scores' | null
  /** Table mode only: what the pool pays for. */
  league_table_profile: 'full_table' | 'headline_only' | null
  /**
   * Table mode only: when the finishing-order prediction closes.
   *
   * ONE switch, not two — migration 110. At this instant writes stop AND every
   * member's table becomes visible to every other member. 104 briefly split
   * those into a separate `league_table_revealed_at` stamp, to support an admin
   * reopening a passed deadline for somebody who forgot; 109 removed the reopen
   * and 110 removed the stamp, which by then only recorded when we got round to
   * writing it down (it lagged the deadline by 15 minutes in production).
   */
  league_table_lock_at: string | null
  /**
   * ⬅ 143. `pools.league_start_matchweek` — the matchweek this pool plays from,
   * chosen by its admin at creation and immutable after it.
   *
   * Read as a FLOOR, never an equality: `openMatchweekId` skips anything below
   * it and takes the earliest week left. NULL means no floor, which is what
   * every World Cup pool, every table pool and every league pool created before
   * 143 has.
   */
  league_start_matchweek: number | null
  /** `pools.league_chips_from` (238): the first matchweek with Showdown chips. Null is a pool without them. */
  league_chips_from?: number | null
  prediction_deadline: string | null
  prediction_mode: 'full_tournament' | 'progressive' | 'bracket_picker'
  created_at: string
  updated_at: string
  // Entry fee configuration (NULL = free pool)
  entry_fee: number | null
  entry_fee_currency: string
  // Optional bar/partner branding (NULL for standard pools)
  brand_name: string | null
  brand_emoji: string | null
  brand_color: string | null
  brand_accent: string | null
  brand_landing_url: string | null
  brand_logo_url: string | null
  brand_slug: string | null
  /** Customize Design (migration 217): the landing page's switch, and whether it shows the description. */
  brand_landing_on?: boolean
  brand_show_description?: boolean
}

export type MemberData = {
  member_id: string
  pool_id: string
  user_id: string
  role: string
  joined_at: string
  entry_fee_paid: boolean
  users: {
    user_id: string
    username: string
    full_name: string
    /**
     * The colour this member PICKED — `users.avatar_colour`, migration 146.
     *
     * ⚠ Nullable because most members have not chosen: null means "fall back to the hash of
     * their user id", not "no colour". Every query filling a MemberData must select it, or a
     * member who has chosen renders in two different colours depending on the screen.
     */
    avatar_colour: string | null
    /**
     * Their stored avatar, raw — `users.avatar_build`, migration 147. `unknown` until
     * `readStoredAvatarBuild` has checked it against this deploy's asset bundle.
     *
     * Optional because only the pool page's gathering query (lib/poolData.ts) selects it, for
     * Banter; absent and null both mean initials.
     */
    avatar_build?: unknown
  }
  entries?: EntryData[]
}

export type EntryData = {
  entry_id: string
  member_id: string
  entry_name: string
  entry_number: number
  has_submitted_predictions: boolean
  predictions_submitted_at: string | null
  predictions_locked: boolean
  auto_submitted: boolean
  predictions_last_saved_at: string | null
  total_points: number
  point_adjustment: number
  adjustment_reason: string | null
  current_rank: number | null
  previous_rank: number | null
  last_rank_update: string | null
  created_at: string
  /**
   * When this entry last dismissed a duel recap (migration 122).
   *
   * ⚠ A TIMESTAMP, compared against the duel's `settled_at` — never a
   * matchweek number. Rounds are played out of numerical order (101 measured a
   * minimum gap of minus 121 days), so a high-water mark on the number would
   * silently stop a member ever seeing another recap.
   */
  last_recap_seen_at: string | null
  /**
   * The duel whose WALKOUT this entry last watched (migration 136).
   *
   * ⚠ A DUEL ID, NOT A TIMESTAMP, and this is the one marker that must not copy
   * 122's shape. A redraw is `DELETE ... WHERE settled_at IS NULL` then
   * `INSERT`, so it mints a NEW duel_id for the same matchweek while
   * `league_duel_reveals_at` is unchanged — a clock comparison would hand
   * somebody a different opponent with no ceremony at all.
   *
   * ⚠ OPTIONAL BECAUSE THE COLUMN MAY NOT BE DEPLOYED. `pool_entries(*)` means
   * an absent column arrives as `undefined` rather than failing the select, and
   * `undefined` is NOT `null`: null means "never watched one" and opens the
   * walkout, absent means we cannot record that they watched it, which must
   * close it. See `revealColumnMissing` on `ShowdownData`.
   */
  last_reveal_seen_duel?: string | null
  // Stored scoring engine values
  match_points: number | null
  bonus_points: number | null
  /** ⚠ PICKS ONLY in a Showdown pool — add `duel_points`, or call
   *  `seasonTotalPoints()`, before printing this beside a rank. */
  scored_total_points: number | null
  /**
   * Showdown's second currency (migration 121), 0 or null in every other mode.
   *
   * The engine sums it with `total_points` only inside its ORDER BY, so a row's
   * headline number is the two added together. Rendering `scored_total_points`
   * alone put `#1 Alice 800` above `#2 Bob 900`.
   */
  duel_points: number | null
  // Per-entry fee tracking
  fee_paid: boolean
  fee_paid_at: string | null
}

// Flattened entry with user info for leaderboard display
export type LeaderboardEntry = EntryData & {
  /**
   * The member, as `MemberData` carries them — colour and stored avatar included, so a row can
   * draw their face (design review Decision 21). The two are optional there; null/absent means
   * initials.
   */
  users: MemberData['users']
  role: string
}

export type MatchData = {
  match_id: string
  tournament_id: string
  match_number: number
  stage: string
  group_letter: string | null
  /** League matchweek. NULL for cup fixtures, which use `stage` instead. */
  round_number: number | null
  home_team_id: string | null
  away_team_id: string | null
  home_team_placeholder: string | null
  away_team_placeholder: string | null
  match_date: string
  venue: string | null
  status: string
  home_score_ft: number | null
  away_score_ft: number | null
  home_score_pso: number | null
  away_score_pso: number | null
  winner_team_id: string | null
  is_completed: boolean
  completed_at: string | null
  // Live-state columns (populated by the api-football sync; selected via `*` in poolData).
  status_detail: string | null
  original_match_date: string | null
  live_minute: number | null
  live_period: string | null
  /** Stoppage minutes on top of `live_minute` — the "+8" in "90+8'". */
  live_added: number | null
  /**
   * When the minute in `live_minute` began, as the sync saw it (migration 216).
   *
   * ⚠ OPTIONAL BECAUSE ONLY THE LEAGUE ADAPTER FILLS IT. The World Cup's
   * `matches` table has no such column, so a World Cup row carries
   * `undefined`, and a clock reading it must fall back as it does for null.
   */
  live_clock_at?: string | null
  /**
   * The embedded team, as the UI reads it positionally.
   *
   * ⚠ `short_name` IS OPTIONAL BECAUSE THE SOURCE DECIDES. The league adapter
   * fills it (`clubToTeam` → `shortClubName`); the World Cup's PostgREST embed
   * of `teams` has no such column and never will. A consumer must fall back to
   * `country_name`, never assume.
   *
   * ⚠ AND IT MUST BE DECLARED HERE TO BE READABLE. `asEmbedded` builds this
   * object by naming fields, so a field present at runtime but missing from
   * this type is invisible to every typed caller — which is how it read as
   * absent to the season test while being right there in the JSON.
   */
  home_team: {
    country_name: string
    country_code: string
    flag_url: string | null
    short_name?: string | null
  } | null
  away_team: {
    country_name: string
    country_code: string
    flag_url: string | null
    short_name?: string | null
  } | null
}

export type SettingsData = {
  setting_id: string
  pool_id: string
  group_exact_score: number
  group_correct_difference: number
  group_correct_result: number
  knockout_exact_score: number
  knockout_correct_difference: number
  knockout_correct_result: number
  round_32_multiplier: number
  round_16_multiplier: number
  quarter_final_multiplier: number
  semi_final_multiplier: number
  third_place_multiplier: number
  final_multiplier: number
  pso_enabled: boolean
  pso_exact_score: number | null
  pso_correct_difference: number | null
  pso_correct_result: number | null
  // Bonus: Group Standings
  bonus_group_winner_and_runnerup: number | null
  bonus_group_winner_only: number | null
  bonus_group_runnerup_only: number | null
  bonus_both_qualify_swapped: number | null
  bonus_one_qualifies_wrong_position: number | null
  // Bonus: Overall Qualification
  bonus_all_16_qualified: number | null
  bonus_12_15_qualified: number | null
  bonus_8_11_qualified: number | null
  // Bonus: Bracket & Tournament
  bonus_correct_bracket_pairing: number | null
  bonus_match_winner_correct: number | null
  bonus_champion_correct: number | null
  bonus_second_place_correct: number | null
  bonus_third_place_correct: number | null
  bonus_best_player_correct: number | null
  bonus_top_scorer_correct: number | null
  // Bracket pairing mode
  bracket_pairing_mode: string | null
  // Bracket Picker scoring
  bp_group_correct_1st: number | null
  bp_group_correct_2nd: number | null
  bp_group_correct_3rd: number | null
  bp_group_correct_4th: number | null
  bp_third_correct_qualifier: number | null
  bp_third_correct_eliminated: number | null
  bp_third_all_correct_bonus: number | null
  bp_r32_correct: number | null
  bp_r16_correct: number | null
  bp_qf_correct: number | null
  bp_sf_correct: number | null
  bp_third_place_match_correct: number | null
  bp_final_correct: number | null
  bp_champion_bonus: number | null
  bp_penalty_correct: number | null
  created_at: string
  updated_at: string
}

export type PredictionData = {
  prediction_id: string
  entry_id: string
  match_id: string
  predicted_home_score: number
  predicted_away_score: number
  predicted_home_pso: number | null
  predicted_away_pso: number | null
  predicted_winner_team_id: string | null
}

export type TeamData = {
  team_id: string
  country_name: string
  country_code: string
  group_letter: string
  fifa_ranking_points: number
  flag_url: string | null
  /**
   * A shorter label for narrow rows, when one is worth having.
   *
   * ⚠ PRESENTATIONAL ONLY — never match, group or key on it. `team_id` is the
   * identity, and `lib/league/clubName.ts` says the same thing at the source.
   *
   * Optional and normally absent: a national team has no short form worth
   * computing, and every existing consumer reads `country_name`. Only the
   * league adapter fills it.
   */
  short_name?: string | null
}

export type PlayerScoreData = {
  entry_id: string
  match_points: number
  bonus_points: number
  /**
   * ⚠ THE PICKING TOTAL — match + bonus + adjustment, and it stays that way.
   *
   * The leaderboard prints this directly above a "{match} + {bonus} bonus"
   * sub-line, so folding Showdown's duel points in here would render 1,800
   * above "800 + 0 bonus". The headline number is `total_points + duel_points`
   * and is computed at the display site.
   */
  total_points: number
  /** Showdown only (migration 121); 0 in every other mode. */
  duel_points: number
}

// A single podium finisher (actual result OR an entry's prediction), trimmed to
// what the points-breakdown UI needs to render a flag + name.
export type PodiumTeam = {
  team_id: string
  country_name: string
  flag_url: string | null
}

// Champion / runner-up / third place. Used for both the ACTUAL tournament result
// (from tournament_awards) and an entry's PREDICTED podium (from the bracket).
export type PodiumResult = {
  champion: PodiumTeam | null
  runnerUp: PodiumTeam | null
  thirdPlace: PodiumTeam | null
}

export type BonusScoreData = {
  bonus_id: string
  entry_id: string
  bonus_type: string
  bonus_category: string
  related_group_letter: string | null
  related_match_id: string | null
  points_earned: number
  description: string
}

export type ExistingPrediction = {
  match_id: string
  predicted_home_score: number
  predicted_away_score: number
  predicted_home_pso: number | null
  predicted_away_pso: number | null
  predicted_winner_team_id: string | null
  prediction_id: string
}

// =====================
// PROGRESSIVE MODE TYPES
// =====================

// A round key is whatever the competition's format defines: the seven World Cup
// bracket keys, or `mw_1`..`mw_38` for a league. It is `text` in the database
// and must be `string` here — a closed union silently excluded every matchweek.
// lib/competitionRounds.ts is the source of truth for what a key means.
export type RoundKey = string

export type RoundStateValue = 'locked' | 'open' | 'in_progress' | 'completed'

export type PoolRoundState = {
  id: string
  pool_id: string
  round_key: RoundKey
  state: RoundStateValue
  deadline: string | null
  opened_at: string | null
  closed_at: string | null
  completed_at: string | null
  opened_by: string | null
  created_at: string
  updated_at: string
}

export type EntryRoundSubmission = {
  id: string
  entry_id: string
  round_key: RoundKey
  has_submitted: boolean
  submitted_at: string | null
  auto_submitted: boolean
  prediction_count: number
  created_at: string
  updated_at: string
}

// ========================
// BRACKET PICKER MODE TYPES
// ========================

export type BPGroupRanking = {
  id: string
  entry_id: string
  team_id: string
  group_letter: string
  predicted_position: number
}

export type BPThirdPlaceRanking = {
  id: string
  entry_id: string
  team_id: string
  group_letter: string
  rank: number
}

export type BPKnockoutPick = {
  id: string
  entry_id: string
  match_id: string
  match_number: number
  winner_team_id: string
  predicted_penalty: boolean
}

// ========================
// STORED MATCH SCORES (from scoring engine)
// ========================

/**
 * The subset of match_scores the POOL-WIDE payload carries.
 *
 * The wide MatchScoreData below has 22 columns and is 8,477 kB for a 192-entry
 * pool; these 8 are 3,698 kB. Only per-entry detail views (PointsBreakdownModal,
 * results/MatchCard) read the other 14, and they only ever look at ONE entry —
 * so those fetch on demand instead of every pool open paying for all of them.
 */
export type MatchScoreNarrow = {
  id: string
  entry_id: string
  match_id: string
  pool_id: string
  match_number: number
  stage: string
  score_type: 'exact' | 'winner_gd' | 'winner' | 'miss'
  total_points: number
}

/**
 * One entry's precomputed leaderboard stats, straight from `entry_xp_state`.
 *
 * These used to be derived in the BROWSER from every prediction and every match
 * score in the pool — 26,770 rows on the largest pool to produce these ~10
 * numbers per entry. The scoring path already computes and stores them
 * (lib/analytics/entryAnalytics.ts, called on every recalc), so the leaderboard
 * reads them instead. See drafts/2026-07-29_leaderboard_precomputed_handoff.md.
 *
 * `current_level` is the RATCHETED level (never below the entry's high-water
 * mark) — the raw level is deliberately not stored. See migration 026.
 */
export type EntryStatsData = {
  entry_id: string
  hit_rate: number
  exact_count: number
  total_completed: number
  contrarian_wins: number
  crowd_agreement_pct: number
  total_xp: number
  current_level: number
  /** High-water mark that floors the displayed level, so a corrected formula can
   *  raise someone's level but never demote them (migration 026). Surfaces that
   *  recompute XP live must pass this as `everReachedLevel` or they will show an
   *  unfloored level while the leaderboard and mobile show the floored one. */
  highest_level_reached: number
  /** Oldest → newest. Padded to 5 with 'no_pick' by the writer; the leaderboard
   *  strips the padding so an entry with 2 results still shows 2 dots. */
  last_five: ('exact' | 'winner_gd' | 'winner' | 'miss' | 'no_pick')[]
  current_streak: { type: 'hot' | 'cold' | 'none'; length: number }
  /** Badge ids this entry holds now, as the scoring path stored them. Banter's
   *  pills read these for a World Cup pool (2026-12-08). */
  earned_badge_ids?: string[]
}

/**
 * Per-match "how much of the pool called this right", counted in the database.
 *
 * Banter's desktop Matchday Pulse panel needs three of these. It used to derive
 * them by filtering the pool-wide predictions array — 13,385 rows to produce
 * three percentages. Migration 038 does the counting in SQL instead.
 */
export type MatchAccuracyData = {
  match_id: string
  total: number
  correct: number
}

/** Best single-match haul on the most recently completed match. Computed
 *  server-side (one match's score rows) rather than by scanning the pool-wide
 *  array in the browser. */
export type MatchdayMVPData = {
  entry_id: string
  match_points: number
  match_number: number
}

export type MatchScoreData = {
  id: string
  entry_id: string
  match_id: string
  pool_id: string
  match_number: number
  stage: string
  score_type: 'exact' | 'winner_gd' | 'winner' | 'miss'
  base_points: number
  multiplier: number
  pso_points: number
  total_points: number
  teams_match: boolean
  predicted_home_score: number
  predicted_away_score: number
  actual_home_score: number
  actual_away_score: number
  predicted_home_pso: number | null
  predicted_away_pso: number | null
  actual_home_pso: number | null
  actual_away_pso: number | null
  predicted_home_team_id: string | null
  predicted_away_team_id: string | null
  calculated_at: string
}
