import Link from 'next/link'
import { createAdminClient } from '@/lib/supabase/server'
import { LANDING_POOL_SELECT, readLandingView, readTvBoard, tvColours } from '@/lib/pools/landingData'
import { TVLeaderboardClient } from '@/app/tv/[slug]/TVLeaderboardClient'
import { LandingPage } from '@/app/play/[slug]/landing/LandingPage'

// Dev harness (not served on the public site — see ../layout.tsx): any pool's landing page from
// its real data, whether or not its page is on. Read-only. /dev-harness/landing?pool=<pool_id>, and
// &tv=1 for its TV board. &color=FFD100&accent=0F2A44 draws it in another design (in memory only,
// nothing saved), &color=none with no main colour (so the league's is used), and &plain=1 drops its
// logo and emoji to show the league mark.
export const dynamic = 'force-dynamic'

export default async function Page({ searchParams }: { searchParams: Promise<{ pool?: string; tv?: string; color?: string; accent?: string; plain?: string }> }) {
  const { pool: poolId, tv, color, accent, plain } = await searchParams
  const admin = createAdminClient()

  if (!poolId) {
    const { data } = await admin
      .from('pools')
      .select('pool_id, pool_name, league_mode, prediction_mode')
      .not('league_mode', 'is', null)
      .is('archived_at', null)
      .order('league_mode')
    return (
      <main className="mx-auto max-w-2xl p-6">
        <h1 className="mb-4 text-2xl font-black text-ink">Landing pages</h1>
        <ul className="flex flex-col gap-2">
          {(data ?? []).map((p) => (
            <li key={p.pool_id}>
              <Link className="font-bold text-primary-text" href={`/dev-harness/landing?pool=${p.pool_id}`}>
                {p.pool_name}
              </Link>{' '}
              <span className="text-sm text-muted">{p.league_mode}</span>
            </li>
          ))}
        </ul>
      </main>
    )
  }

  const { data: pool } = await admin.from('pools').select(LANDING_POOL_SELECT).eq('pool_id', poolId).maybeSingle()
  if (!pool) return <main className="p-6">No such pool.</main>
  const row = {
    ...pool,
    brand_slug: pool.brand_slug ?? 'preview',
    ...(color ? { brand_color: color === 'none' ? null : `#${color}` } : {}),
    ...(accent ? { brand_accent: `#${accent}` } : {}),
    ...(plain ? { brand_logo_url: null, brand_emoji: null } : {}),
  } as Parameters<typeof readLandingView>[1]
  if (tv) {
    const board = await readTvBoard(admin, row)
    if (!board) return <main className="p-6">No TV board for Last Man Standing.</main>
    const { main, accent } = tvColours(row)
    return (
      <TVLeaderboardClient
        players={board.players}
        columns={board.columns}
        memberCount={board.players.length}
        isMock={board.isMock}
        poolConfig={{ name: row.pool_name, brandName: row.brand_name || row.pool_name, logoUrl: row.brand_logo_url || '', primaryColor: main, accentColor: accent, memberCount: board.players.length, mode: board.mode, slug: row.brand_slug }}
      />
    )
  }
  return <LandingPage view={await readLandingView(admin, row)} />
}
