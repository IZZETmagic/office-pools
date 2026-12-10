'use client'

import { EVENT_ICON } from './SystemEventCard'

import { useMemo, useState, useRef, useEffect } from 'react'
import { Icon } from '@/components/ui/Icon'
import { Card } from '@/components/ui/Card'
import type { MemberData, MatchData, MatchAccuracyData } from '../types'
import type { MemberWithLevel, SystemEvent } from './types'
import { getInitials, getLevelPillClasses, getRankTitle, formatMessageTime } from './helpers'
import { LocalTime } from '@/components/LocalTime'

// "Tomorrow" when the kickoff falls on the viewer's next local calendar day,
// otherwise a short local date. Runs client-side (via LocalTime) so it reflects
// the viewer's timezone.
function matchDayLabel(d: Date): string {
  const now = new Date()
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  const isTomorrow = d.getDate() === tomorrow.getDate() && d.getMonth() === tomorrow.getMonth()
  return isTomorrow ? 'Tomorrow' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

type OnlineUser = {
  user_id: string
  username: string
  full_name: string
  active_pool_id?: string | null
}

// Presence is app-wide: 'here' = viewing this pool right now, 'app' =
// online elsewhere in the app, 'offline' = not in the app at all.
type PresenceState = 'here' | 'app' | 'offline'

type DesktopSidebarProps = {
  members: MemberData[]
  memberLevels: Map<string, MemberWithLevel>
  currentUserId: string
  matches: MatchData[]
  matchAccuracy: MatchAccuracyData[]
  onlineUsers: OnlineUser[]
  poolId: string
  systemEvents: SystemEvent[]
  computedScoreMap: Map<string, number>
  /** False in a game with no standings (Last Man Standing): the leaderboard snapshot is left out. */
  showStandings?: boolean
}

// =====================
// SECTION 1: ONLINE MEMBERS
// =====================
function MemberRow({
  member,
  level,
  presence,
  animation,
}: {
  member: MemberData
  level: MemberWithLevel | undefined
  presence: PresenceState
  animation: 'came-online' | 'went-offline' | null
}) {
  const animStyle = animation === 'came-online'
    ? { animation: 'slideInUp 500ms ease-out, glowGreen 1s ease-out' }
    : animation === 'went-offline'
    ? { animation: 'slideInDown 500ms ease-out, glowGrey 1s ease-out' }
    : undefined

  const dotClass =
    presence === 'here' ? 'bg-success-500'
    : presence === 'app' ? 'bg-warning-400'
    : 'bg-silver'

  return (
    <div
      className={`flex items-center gap-2 rounded-chip px-1 -mx-1 ${presence === 'offline' ? 'opacity-45' : ''}`}
      style={animStyle}
    >
      <div className="relative shrink-0">
        <div className="w-7 h-7 rounded-pill flex items-center justify-center text-[9px] font-bold bg-mist text-muted">
          {getInitials(member.users.full_name, member.users.username)}
        </div>
        <div
          className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-pill ring-1 ring-surface ${dotClass}`}
          title={presence === 'here' ? 'In this pool' : presence === 'app' ? 'Online in the app' : undefined}
        />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-medium text-ink truncate">{member.users.full_name || member.users.username}</p>
        <p className="text-[9px] text-muted truncate">{level ? getRankTitle(level.level) : 'Rookie'}</p>
      </div>
      {level && (
        <span className={`text-[8px] font-bold px-1.5 py-1 rounded leading-none ${getLevelPillClasses(level.level)}`}>
          Lvl {level.level}
        </span>
      )}
    </div>
  )
}

function OnlineMembersSection({
  members,
  memberLevels,
  onlineUsers,
  currentUserId,
  poolId,
}: {
  members: MemberData[]
  memberLevels: Map<string, MemberWithLevel>
  onlineUsers: OnlineUser[]
  currentUserId: string
  poolId: string
}) {
  // Include current user — presence excludes yourself from onlineUsers
  const onlineIds = new Set([...onlineUsers.map(u => u.user_id), currentUserId])

  // Green = viewing this pool right now; amber = online elsewhere in the
  // app. The current user is always "here" (they're looking at this pool).
  const inPoolIds = new Set([
    ...onlineUsers.filter(u => u.active_pool_id === poolId).map(u => u.user_id),
    currentUserId,
  ])

  // Track presence transitions
  const prevOnlineIdsRef = useRef<Set<string>>(onlineIds)
  const isFirstRenderRef = useRef(true)
  const [recentlyCameOnline, setRecentlyCameOnline] = useState<Set<string>>(new Set())
  const [recentlyWentOffline, setRecentlyWentOffline] = useState<Set<string>>(new Set())

  useEffect(() => {
    // Skip animation on first render
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false
      prevOnlineIdsRef.current = new Set(onlineIds)
      return
    }

    const prev = prevOnlineIdsRef.current
    const cameOnline = new Set<string>()
    const wentOffline = new Set<string>()

    // Who just came online?
    for (const id of onlineIds) {
      if (!prev.has(id) && id !== currentUserId) cameOnline.add(id)
    }
    // Who just went offline?
    for (const id of prev) {
      if (!onlineIds.has(id) && id !== currentUserId) wentOffline.add(id)
    }

    prevOnlineIdsRef.current = new Set(onlineIds)

    if (cameOnline.size > 0) {
      setRecentlyCameOnline(cameOnline)
      setTimeout(() => setRecentlyCameOnline(new Set()), 1000)
    }
    if (wentOffline.size > 0) {
      setRecentlyWentOffline(wentOffline)
      setTimeout(() => setRecentlyWentOffline(new Set()), 1000)
    }
  }, [onlineIds, currentUserId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Sort: online first, then by level desc
  const sortedMembers = useMemo(() => {
    return [...members].sort((a, b) => {
      const aOnline = onlineIds.has(a.user_id) ? 1 : 0
      const bOnline = onlineIds.has(b.user_id) ? 1 : 0
      if (aOnline !== bOnline) return bOnline - aOnline
      const aLevel = memberLevels.get(a.user_id)?.level ?? 0
      const bLevel = memberLevels.get(b.user_id)?.level ?? 0
      return bLevel - aLevel
    })
  }, [members, memberLevels, onlineIds])

  const offlineMembers = sortedMembers.filter(m => !onlineIds.has(m.user_id))
  const onlineMembers = sortedMembers.filter(m => onlineIds.has(m.user_id))
  const [offlineExpanded, setOfflineExpanded] = useState(false)

  const getAnimation = (userId: string): 'came-online' | 'went-offline' | null => {
    if (recentlyCameOnline.has(userId)) return 'came-online'
    if (recentlyWentOffline.has(userId)) return 'went-offline'
    return null
  }

  return (
    <Card className="!p-3">
      {/* Keyframe animations */}
      <style>{`
        @keyframes slideInDown {
          from { opacity: 0; transform: translateY(-24px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes slideInUp {
          from { opacity: 0; transform: translateY(24px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes glowGreen {
          0% { background: rgb(34 197 94 / 0.25); }
          100% { background: transparent; }
        }
        @keyframes glowGrey {
          0% { background: rgb(163 163 163 / 0.2); }
          100% { background: transparent; }
        }
      `}</style>

      <div className="flex items-center justify-between mb-2">
        <h4 className="text-xs font-bold text-ink">Members</h4>
        <span className="text-[10px] text-muted">{members.length}</span>
      </div>

      {/* Online */}
      {onlineMembers.length > 0 && (
        <>
          <div className="flex items-center gap-1.5 mb-1.5">
            <div className="w-1.5 h-1.5 rounded-pill bg-success-500" />
            <span className="text-[10px] font-medium text-success-900">Online — {onlineMembers.length}</span>
          </div>
          <div className="space-y-1 mb-3">
            {onlineMembers.map(m => (
              <MemberRow
                key={m.user_id}
                member={m}
                level={memberLevels.get(m.user_id)}
                presence={inPoolIds.has(m.user_id) ? 'here' : 'app'}
                animation={getAnimation(m.user_id)}
              />
            ))}
          </div>
        </>
      )}

      {/* Offline — collapsible */}
      {offlineMembers.length > 0 && (
        <>
          <button
            onClick={() => setOfflineExpanded(prev => !prev)}
            className="flex items-center justify-between w-full mb-1.5 group"
          >
            <span className="text-[10px] font-medium text-muted">Offline — {offlineMembers.length}</span>
            <Icon name="chevron.down" size={12} className={`text-muted transition-transform duration-200 ${offlineExpanded ? 'rotate-180' : ''}`} />
          </button>
          <div className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out ${offlineExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
            <div className="overflow-hidden">
              <div className="space-y-1 pt-0.5 max-h-[280px] overflow-y-auto overflow-x-hidden no-scrollbar">
                {offlineMembers.map(m => (
                  <MemberRow
                    key={m.user_id}
                    member={m}
                    level={memberLevels.get(m.user_id)}
                    presence="offline"
                    animation={getAnimation(m.user_id)}
                  />
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </Card>
  )
}

// =====================
// SECTION 2: MATCHDAY PULSE
// =====================
function MatchdayPulseSection({
  matches,
  matchAccuracy,
}: {
  matches: MatchData[]
  matchAccuracy: MatchAccuracyData[]
}) {
  // Counted in the database (migration 038). This used to filter the pool-wide
  // predictions array — 13,385 rows in the browser to produce three percentages.
  const accuracyByMatch = useMemo(
    () => new Map(matchAccuracy.map(a => [a.match_id, a])),
    [matchAccuracy],
  )

  const completedMatches = useMemo(() =>
    matches
      .filter(m => m.is_completed && m.home_score_ft !== null)
      .sort((a, b) => new Date(b.completed_at || b.match_date).getTime() - new Date(a.completed_at || a.match_date).getTime())
      .slice(0, 3),
    [matches]
  )

  const upcomingMatches = useMemo(() =>
    matches
      .filter(m => !m.is_completed && new Date(m.match_date) > new Date())
      .sort((a, b) => new Date(a.match_date).getTime() - new Date(b.match_date).getTime())
      .slice(0, 2),
    [matches]
  )

  return (
    <Card className="!p-3">
      <h4 className="text-[10px] font-bold uppercase tracking-wider text-muted mb-2">Matchday Pulse</h4>

      {/* Recent results */}
      {completedMatches.map(match => {
        const homeName = match.home_team?.country_code ?? '???'
        const awayName = match.away_team?.country_code ?? '???'

        // Precomputed: same winner-vs-winner rule, evaluated in SQL.
        const acc = accuracyByMatch.get(match.match_id)
        const pickedCount = acc?.total ?? 0
        const correctCount = acc?.correct ?? 0
        const pct = pickedCount > 0 ? Math.round((correctCount / pickedCount) * 100) : 0

        return (
          <div key={match.match_id} className="mb-2 last:mb-0">
            <div className="flex items-center justify-between mb-0.5">
              <span className="text-[11px] font-medium text-ink">
                {homeName} vs {awayName}
              </span>
              <span className="text-[11px] font-bold text-ink tabular-nums">
                {match.home_score_ft}-{match.away_score_ft}
              </span>
            </div>
            {/* Accuracy bar */}
            <div className="flex items-center gap-1.5">
              <div className="flex-1 h-1 rounded-pill bg-mist overflow-hidden">
                <div
                  className="h-full rounded-pill bg-success-500 transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className="text-[9px] text-muted tabular-nums w-16 text-right">
                {correctCount}/{pickedCount} · {pct}%
              </span>
            </div>
          </div>
        )
      })}

      {completedMatches.length === 0 && (
        <p className="text-[10px] text-muted italic">No completed matches yet</p>
      )}

      {/* Upcoming */}
      {upcomingMatches.length > 0 && (
        <div className="mt-2 pt-2 border-t border-border-subtle/50">
          {upcomingMatches.map(match => {
            const homeName = match.home_team?.country_code ?? match.home_team_placeholder ?? '???'
            const awayName = match.away_team?.country_code ?? match.away_team_placeholder ?? '???'

            return (
              <div key={match.match_id} className="flex items-center justify-between py-1">
                <span className="text-[11px] font-medium text-ink">
                  {homeName} vs {awayName}
                </span>
                <span className="text-[10px] font-medium text-primary-800">
                  <LocalTime iso={match.match_date} format={matchDayLabel} />
                </span>
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}

// =====================
// SECTION 3: LEADERBOARD SNAPSHOT
// =====================
function LeaderboardSnapshotSection({
  members,
  currentUserId,
  computedScoreMap,
}: {
  members: MemberData[]
  currentUserId: string
  computedScoreMap: Map<string, number>
}) {
  const RANK_MEDALS: Record<number, string> = { 1: '🥇', 2: '🥈', 3: '🥉' }

  const ranked = useMemo(() =>
    members
      .flatMap(m => (m.entries ?? []).map(e => ({
        user_id: m.user_id,
        full_name: m.users.full_name || m.users.username,
        rank: e.current_rank ?? 999,
        points: computedScoreMap.get(e.entry_id) ?? e.total_points,
        delta: e.previous_rank !== null && e.current_rank !== null ? e.previous_rank - e.current_rank : 0,
      })))
      .filter(e => e.rank < 999)
      .sort((a, b) => a.rank - b.rank)
      .slice(0, 5),
    [members, computedScoreMap]
  )

  return (
    <Card className="!p-3">
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-[10px] font-bold uppercase tracking-wider text-muted">Leaderboard</h4>
      </div>

      {ranked.length === 0 ? (
        <p className="text-[10px] text-muted italic">No rankings yet</p>
      ) : (
        <div className="space-y-0.5">
          {ranked.map((entry) => {
            const isCurrentUser = entry.user_id === currentUserId
            return (
              <div
                key={`${entry.user_id}-${entry.rank}`}
                className={`flex items-center gap-1.5 px-1.5 py-1 rounded-chip ${
                  isCurrentUser ? 'bg-primary-50 dark:bg-primary-900/15' : ''
                }`}
              >
                <span className="w-5 text-center shrink-0">
                  {RANK_MEDALS[entry.rank] ?? (
                    <span className="text-[10px] text-muted font-medium">{entry.rank}</span>
                  )}
                </span>
                <span className={`text-[11px] flex-1 truncate ${
                  isCurrentUser ? 'font-semibold text-primary-800' : 'font-medium text-ink'
                }`}>
                  {entry.full_name}
                </span>
                <span className="text-[11px] font-bold text-ink tabular-nums" suppressHydrationWarning>
                  {entry.points.toLocaleString()}
                </span>
                {entry.delta !== 0 && (
                  <span className={`text-[9px] font-medium ${
                    entry.delta > 0 ? 'text-success-900' : 'text-danger-800'
                  }`}>
                    {entry.delta > 0 ? '▲' : '▼'}{Math.abs(entry.delta)}
                  </span>
                )}
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}

// =====================
// SECTION 4: RECENT ACTIVITY
// =====================
function RecentActivitySection({ events }: { events: SystemEvent[] }) {
  // Filter to gamification events only (no match results — those are in Matchday Pulse)
  const activityEvents = events
    .filter(e => e.event_type !== 'match_result')
    .slice(0, 5)

  return (
    <Card className="!p-3">
      <h4 className="text-[10px] font-bold uppercase tracking-wider text-muted mb-2">Recent Activity</h4>

      {activityEvents.length === 0 ? (
        <p className="text-[10px] text-muted italic">No recent activity</p>
      ) : (
        <div className="space-y-1.5">
          {activityEvents.map((event) => (
            <div key={event.id} className="flex items-start gap-1.5">
              {/* Same map the feed card uses, so an event type cannot be a
                  trophy in one place and something else in the other. Emoji
                  took no tint and rendered at the OS's whim; these follow the
                  event's own colour — green for a climb, gold for a badge. */}
              <span className={`shrink-0 mt-0.5 ${EVENT_ICON[event.event_type].tint}`}>
                <Icon name={EVENT_ICON[event.event_type].name} size={14} weight="semibold" />
              </span>
              <p className="text-[10px] text-muted flex-1 leading-relaxed">
                {event.content}
              </p>
              <span className="text-[9px] text-muted shrink-0 mt-0.5" suppressHydrationWarning>
                {formatMessageTime(event.timestamp)}
              </span>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}

// =====================
// MAIN EXPORT
// =====================
export function DesktopSidebar({
  members,
  memberLevels,
  currentUserId,
  matches,
  matchAccuracy,
  onlineUsers,
  poolId,
  systemEvents,
  computedScoreMap,
  showStandings = true,
}: DesktopSidebarProps) {
  return (
    <div
      // overflow-y-auto, not hidden: the four cards together run past
      // max-h once the offline list is expanded or the pool has a long
      // activity feed, and clipping made Recent Activity unreachable.
      // overscroll-contain stops the page scrolling on when this hits its end.
      className="fixed top-[9rem] w-[260px] flex flex-col gap-3 overflow-y-auto overscroll-contain max-h-[calc(100vh-12rem)] pb-4 pr-0.5"
      style={{ right: 'max(calc((100vw - 72rem) / 2 + 1.5rem), 1.5rem)' }}
    >
      <OnlineMembersSection
        members={members}
        memberLevels={memberLevels}
        onlineUsers={onlineUsers}
        currentUserId={currentUserId}
        poolId={poolId}
      />
      <MatchdayPulseSection
        matches={matches}
        matchAccuracy={matchAccuracy}
      />
      {showStandings && (
        <LeaderboardSnapshotSection
          members={members}
          currentUserId={currentUserId}
          computedScoreMap={computedScoreMap}
        />
      )}
      <RecentActivitySection events={systemEvents} />
    </div>
  )
}
