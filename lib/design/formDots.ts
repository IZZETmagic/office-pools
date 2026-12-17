/**
 * The five-dot form strip that appears on pool cards and leaderboard rows.
 *
 * Colours are the mode-invariant `--sp-tier-*` tokens, mirroring FORM_COLOR in
 * mobile/components/pool-detail/leaderboard-shared.tsx. Note `miss` is red rather
 * than palette.tierMiss — that is what the app actually renders, and the token is
 * unused on both platforms.
 *
 * This lived as three separate private copies (LeaderboardTab, PoolsClient,
 * DashboardClient) which had already drifted apart: two of them coloured `exact`
 * with the gold accent ramp and `winner` with primary, so the same result showed a
 * different colour depending on which screen you looked at.
 */

export type FormResult = 'exact' | 'winner_gd' | 'winner' | 'miss' | 'no_pick'

const FORM_DOT_CLASS: Record<FormResult, string> = {
  exact: 'bg-tier-exact',
  winner_gd: 'bg-tier-winner-gd',
  winner: 'bg-tier-winner',
  miss: 'bg-danger-600',
  // tier-none, not silver: silver is a border colour, 1.4:1 on white (v2 step 2).
  no_pick: 'bg-tier-none',
}

export function getFormDotClass(type: string): string {
  return FORM_DOT_CLASS[type as FormResult] ?? FORM_DOT_CLASS.no_pick
}

/**
 * CSS colour per tier — for SVG, gradients, borders and inline styles, where a
 * background-utility class cannot reach. Mirrors `useTierColor` in the app's
 * FormTab. `submitted` is the tournament-run's name for a miss.
 */
const TIER_CSS: Record<string, string> = {
  exact: 'var(--sp-tier-exact)',
  winner_gd: 'var(--sp-tier-winner-gd)',
  winner: 'var(--sp-tier-winner)',
  miss: 'var(--danger-600)',
  submitted: 'var(--sp-tier-none)',
  no_pick: 'var(--sp-tier-none)',
}

export function tierColor(type: string): string {
  return TIER_CSS[type] ?? TIER_CSS.no_pick
}

/** The tier composited at low alpha — the app's fill for run nodes and chips. */
export function tierTint(type: string, percent = 20): string {
  return `color-mix(in srgb, ${tierColor(type)} ${percent}%, transparent)`
}

/**
 * The tier pill: the tier colour as the label, the same colour at 12% as the
 * fill. Mirrors MatchRow in mobile/app/pool/[id]/breakdown.tsx, which builds it
 * with `withOpacity(typeColor, 0.12)`.
 *
 * Written out as whole class strings because Tailwind scans source text — a
 * composed `text-tier-${type}` never reaches the stylesheet.
 */
const TIER_CHIP_CLASS: Record<string, string> = {
  // The words take the *-text shade (4.5:1 on the tint); the tint stays the tier colour (v2 step 2).
  exact: 'text-tier-exact-text bg-tier-exact/12',
  winner_gd: 'text-tier-winner-gd-text bg-tier-winner-gd/12',
  winner: 'text-tier-winner-text bg-tier-winner/12',
  // slate, not palette.tierMiss — matchTypeColor in the RN breakdown screen
  // falls through to slate, and tierMiss is unused on both platforms.
  miss: 'text-muted bg-muted/12',
  submitted: 'text-muted bg-muted/12',
  no_pick: 'text-muted bg-muted/12',
}

export function tierChipClass(type: string): string {
  return TIER_CHIP_CLASS[type] ?? TIER_CHIP_CLASS.no_pick
}

/** Label for each tier, used by the leaderboard legend. */
export const FORM_LEGEND: readonly (readonly [FormResult, string])[] = [
  ['exact', 'Exact'],
  ['winner_gd', 'W+GD'],
  ['winner', 'Winner'],
  ['miss', 'Miss'],
  ['no_pick', 'No Pick'],
] as const
