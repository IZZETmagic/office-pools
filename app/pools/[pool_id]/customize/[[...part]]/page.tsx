import { notFound, redirect } from 'next/navigation'
import { AppHeader } from '@/components/ui/AppHeader'
import { CustomizeDesign } from '@/components/pools/customize/CustomizeDesign'
import { CUSTOMIZE_PARTS, savedFromRow, type CustomizePart } from '@/components/pools/customize/types'
import { readAppPoolCards } from '@/lib/pools/appCards'
import { canCustomize, canEditLanding } from '@/lib/pools/design'
import { DESIGN_SELECT } from '@/lib/pools/designAccess'
import { toWebPoolCard, type WebPoolCard } from '@/lib/pools/webCard'
import { createAdminClient, createClient } from '@/lib/supabase/server'

// =============================================================
// Customize Design — the pages (build plan step 4, option B)
// =============================================================
// /pools/[id]/customize            the menu (phones); Logo and name opened beside it (desktop)
// /pools/[id]/customize/look       Logo and name
// /pools/[id]/customize/colours    Colours
// /pools/[id]/customize/landing    Landing page (`canEditLanding`: pool admins and super admins)
//
// Reached from the Customize Design card in the pool's Settings tab. Pool admins and super admins
// (`canCustomize` — free for now; a plan check drops in there). Saves go through
// PATCH /api/pools/[id]/design, which checks everything again.
// =============================================================

export const metadata = { title: 'Customize Design · SportPool' }
export const dynamic = 'force-dynamic'

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ pool_id: string; part?: string[] }>
  searchParams: Promise<{ from?: string }>
}) {
  const [{ pool_id, part }, { from }] = await Promise.all([params, searchParams])
  const key = part?.[0] ?? null
  if ((part && part.length > 1) || (key !== null && !CUSTOMIZE_PARTS.includes(key as CustomizePart))) notFound()

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(`/login?redirectTo=${encodeURIComponent(`/pools/${pool_id}/customize`)}`)
  const { data: userData } = await supabase.from('users').select('user_id, is_super_admin').eq('auth_user_id', user.id).single()
  if (!userData) redirect('/login')
  const isSuperAdmin = !!userData.is_super_admin

  const admin = createAdminClient()
  const [{ data: membership }, { data: pool }, { count: memberCount }] = await Promise.all([
    admin.from('pool_members').select('role').eq('pool_id', pool_id).eq('user_id', userData.user_id).maybeSingle(),
    admin
      .from('pools')
      .select(`${DESIGN_SELECT}, description, prediction_mode, league_mode, tournaments(external_league_id)`)
      .eq('pool_id', pool_id)
      .maybeSingle(),
    admin.from('pool_members').select('member_id', { count: 'exact', head: true }).eq('pool_id', pool_id),
  ])
  if (!pool) notFound()
  const row = pool as unknown as Record<string, unknown>
  if (!canCustomize({ role: membership?.role, isSuperAdmin }) || row.archived_at) redirect(`/pools/${pool_id}`)

  const landingAllowed = canEditLanding({ isSuperAdmin })
  if (key === 'landing' && !landingAllowed) redirect(`/pools/${pool_id}/customize`)

  return (
    <div className="min-h-screen bg-snow">
      <AppHeader isSuperAdmin={isSuperAdmin} />
      <CustomizeDesign
        key={key ?? 'menu'}
        poolId={pool_id}
        poolName={row.pool_name as string}
        poolDescription={(row.description as string | null) ?? null}
        memberCount={memberCount ?? 0}
        part={key as CustomizePart | null}
        saved={savedFromRow(row)}
        previewCard={await previewCard(supabase, admin, userData.user_id, row)}
        landingAllowed={landingAllowed}
        fromAdmin={isSuperAdmin && from === 'admin'}
      />
    </div>
  )
}

/**
 * The viewer's own card for this pool, so the preview shows real numbers. A super admin who isn't a
 * member has no card; they get one with the pool's name, game and competition (so the league logo and
 * colour still stand in for an unset logo or colour) and no numbers.
 */
async function previewCard(
  supabase: Awaited<ReturnType<typeof createClient>>,
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
  pool: Record<string, unknown>,
): Promise<WebPoolCard> {
  try {
    const { cards } = await readAppPoolCards(supabase, admin, userId)
    const mine = cards.find((c) => c.poolId === pool.pool_id)
    if (mine) return toWebPoolCard(mine)
  } catch {
    // Fall through to the plain card: the preview is a picture, not something to fail the page over.
  }
  return {
    poolId: pool.pool_id as string,
    poolName: pool.pool_name as string,
    externalLeagueId: leagueOf(pool.tournaments),
    predictionMode: (pool.prediction_mode as string) ?? 'full_tournament',
    leagueMode: (pool.league_mode as string | null) ?? null,
    isAdmin: false,
    memberCount: 0,
    brand: null,
    finishedLabel: null,
    cells: [
      { kind: 'value', value: '—', caption: 'Rank', muted: true },
      { kind: 'value', value: '0', caption: 'Points', muted: true },
      { kind: 'ring', caption: 'Picks' },
    ],
    status: { kind: 'open' },
    ring: { completed: 0, total: 0, singleDecision: false },
    home: { rank: '—', of: null, rankMuted: true, faces: [], more: 0, points: '0 pts', lms: null },
    // A preview is never sorted; the facts are only there to complete the card.
    order: {
      name: pool.pool_name as string, status: 'open', joinedAt: new Date(0).toISOString(), totalPoints: 0,
      askingForPicks: false, picksStarted: false, nextLock: null, pinnedAt: null,
    },
  }
}

/** `tournaments(external_league_id)` comes back as an object, or an array from some embeds. */
function leagueOf(t: unknown): number | null {
  const row = (Array.isArray(t) ? t[0] : t) as { external_league_id?: number | null } | null | undefined
  return row?.external_league_id ?? null
}
