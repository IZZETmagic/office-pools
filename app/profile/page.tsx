import { redirect } from 'next/navigation'

import { AvatarCard } from '@/components/avatar/AvatarCard'
import { HubRow, HubTile } from '@/components/profile/HubTile'
import { AppHeader } from '@/components/ui/AppHeader'
import { DOORS, archivedTeaser, crewsTeaser, hubStats, legacyTabTarget, trophyTeaser, type Door } from '@/lib/profile/doors'
import { readHubFacts } from '@/lib/profile/hubRead'
import { readProfile } from '@/lib/profile/profileRead'
import { groupSeasons, seasonsTeaser } from '@/lib/profile/seasons'
import { podiumFinishes } from '@/lib/profile/trophies'
import { createAdminClient } from '@/lib/supabase/server'
import { readMe } from './_doors/readMe'

// =============================================================
// THE PROFILE HUB — the app's Profile tab, on the website
// =============================================================
// Ryan, 2026-12-19: "align the web app to the mobile app Profile page … make it look better for
// desktop … make the mobile web view the same as what's on the mobile app". He chose option D
// (https://claude.ai/artifact/S3rTdizA4FD6gkXNoULEHj): the wide avatar card on top, the four
// feature doors big, the four settings doors as compact rows. On a phone it is the app's hub
// exactly — eight tiles, two to a row. Every door opens its own page (lib/profile/doors.ts).
//
// ⚠ Statistics and Prediction History are GONE (Ryan, 2026-12-19: "Remove both, like the app") —
// the app retired its Statistics on 2026-09-28 because it summed points across games that do not
// add up. Old `?tab=` links are redirected below, on the server, before anything is read.
//
// ⚠ THE STATISTICS ARE THE CARDS' FACTS (item 9, step 8): the pools come from readProfile, which
// shares lib/pools/cardRead.ts with website Home, the Pools list and the app.
// =============================================================

function getInitials(fullName: string | null, username: string): string {
  if (fullName) {
    return fullName
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2)
  }
  return username.slice(0, 2).toUpperCase()
}

function formatMemberSince(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
}

export default async function ProfileServerPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { tab } = await searchParams
  const legacy = legacyTabTarget(typeof tab === 'string' ? tab : null)
  if (legacy) redirect(legacy)

  const { supabase, me } = await readMe()
  const admin = createAdminClient()
  const [{ pools }, facts] = await Promise.all([
    readProfile(supabase, admin, me.user_id),
    readHubFacts(supabase, admin, me.user_id),
  ])

  // Scored predictions, the app Profile's number: stored World Cup scores.
  const predictions = pools.reduce((sum, p) => sum + (p.accuracy?.completed ?? 0), 0)

  // The app's hub counts its Seasons the same way: its pools grouped by competition, with no names
  // read — a count needs none (mobile/app/(tabs)/profile.tsx). Archived pools are not in `pools`.
  const seasons = groupSeasons(
    pools.map((p) => ({ poolId: p.pool_id, poolName: p.pool_name, status: p.status, tournamentId: p.tournament_id })),
    [],
    new Set(),
  )

  // Titles, as the app's tile counts them (`usePodium` → `podiumFinishes`): 1st places in finished
  // pools, Last Man Standing never, 1st of 1 never. `field_size` is the card's entries-or-members.
  const podium = podiumFinishes(
    pools.map((p) => ({
      poolId: p.pool_id,
      poolName: p.pool_name,
      status: p.status,
      leagueMode: p.is_last_man_standing ? 'last_man_standing' : null,
      currentRank: p.current_rank,
      totalEntries: p.field_size,
      memberCount: p.field_size,
    })),
    new Set(),
  )

  const teaserFor = (d: Door): string => {
    switch (d.id) {
      case 'seasons':
        return seasonsTeaser(seasons) ?? d.teaser
      case 'trophies':
        return trophyTeaser(facts.trophies, podium.first) ?? d.teaser
      case 'crews':
        return crewsTeaser(facts.crewNames)
      case 'archived':
        return archivedTeaser(facts.archived)
      default:
        return d.teaser
    }
  }
  const features = DOORS.filter((d) => d.kind === 'feature')
  const settings = DOORS.filter((d) => d.kind === 'setting')

  return (
    <div className="min-h-screen bg-surface-secondary">
      <AppHeader isSuperAdmin={me.is_super_admin} />

      <AvatarCard
        userId={me.user_id}
        avatarColour={me.avatar_colour}
        avatarBuild={me.avatar_build}
        fullName={me.full_name}
        username={me.username}
        memberSince={formatMemberSince(me.created_at)}
        initials={getInitials(me.full_name, me.username)}
        stats={hubStats({ pools: pools.length, predictions, trophies: facts.trophies })}
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <nav aria-label="Profile" className="flex flex-col gap-2 sm:gap-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4">
            {features.map((d) => (
              <HubTile key={d.id} door={d} teaser={teaserFor(d)} />
            ))}
          </div>
          {/* Phone: the same tile as the features, two to a row, as the app draws all eight.
              From `sm` up: compact rows, so the settings read as settings. */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
            {settings.map((d) => (
              <div key={d.id} className="contents">
                <HubTile door={d} teaser={teaserFor(d)} className="sm:hidden" />
                <HubRow door={d} teaser={teaserFor(d)} className="hidden sm:flex" />
              </div>
            ))}
          </div>
        </nav>
      </main>
    </div>
  )
}
