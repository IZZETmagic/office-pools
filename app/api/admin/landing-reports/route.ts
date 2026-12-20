import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/server'
import { reasonLabel } from '@/lib/pools/landingReports'

// Super Admin → Customize Design → Reports (Customize Design step 9 — migration 220).
//   GET   one row per pool that has open reports or is taken down
//   POST  { poolId, action }  take_down · restore · dismiss
// Super admins only; both tables are service-role only, so this route is the only way in.

type ReportRow = { report_id: string; pool_id: string; slug: string; reason: string; details: string | null; created_at: string }

async function superAdmin() {
  const auth = await requireAuth()
  if (auth.error) return { error: auth.error }
  if (!auth.data.userData.is_super_admin) return { error: NextResponse.json({ error: 'Super admins only.' }, { status: 403 }) }
  return { userId: auth.data.userData.user_id as string }
}

export async function GET() {
  const me = await superAdmin()
  if ('error' in me) return me.error
  const admin = createAdminClient()
  const [reports, takedowns] = await Promise.all([
    admin.from('landing_reports').select('report_id, pool_id, slug, reason, details, created_at').eq('status', 'open').order('created_at', { ascending: true }),
    admin.from('landing_takedowns').select('pool_id, taken_down_at'),
  ])
  if (reports.error || takedowns.error) return NextResponse.json({ error: 'Could not read reports.' }, { status: 500 })

  const open = (reports.data ?? []) as ReportRow[]
  const downAt = new Map(((takedowns.data ?? []) as { pool_id: string; taken_down_at: string }[]).map((t) => [t.pool_id, t.taken_down_at]))
  const poolIds = [...new Set([...open.map((r) => r.pool_id), ...downAt.keys()])]
  if (!poolIds.length) return NextResponse.json({ rows: [] })
  const { data: pools, error } = await admin.from('pools').select('pool_id, pool_name, brand_slug').in('pool_id', poolIds)
  if (error) return NextResponse.json({ error: 'Could not read reports.' }, { status: 500 })
  const poolById = new Map(((pools ?? []) as { pool_id: string; pool_name: string; brand_slug: string | null }[]).map((p) => [p.pool_id, p]))

  const rows = poolIds.map((id) => {
    const mine = open.filter((r) => r.pool_id === id)
    // The reason most reporters gave; ties go to the earliest.
    const counts = new Map<string, number>()
    for (const r of mine) counts.set(r.reason, (counts.get(r.reason) ?? 0) + 1)
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
    return {
      poolId: id,
      poolName: poolById.get(id)?.pool_name ?? 'Deleted pool',
      slug: poolById.get(id)?.brand_slug ?? mine[0]?.slug ?? null,
      open: mine.length,
      reason: top ? reasonLabel(top) : null,
      details: mine.map((r) => r.details).filter((d): d is string => !!d).slice(-3),
      firstAt: mine[0]?.created_at ?? null,
      takenDownAt: downAt.get(id) ?? null,
    }
  })
  // Open reports first, most reported first; then pages already taken down.
  rows.sort((a, b) => b.open - a.open || (a.firstAt ?? '').localeCompare(b.firstAt ?? ''))
  return NextResponse.json({ rows })
}

export async function POST(request: NextRequest) {
  const me = await superAdmin()
  if ('error' in me) return me.error
  const body = (await request.json().catch(() => null)) as { poolId?: unknown; action?: unknown } | null
  const poolId = typeof body?.poolId === 'string' ? body.poolId : null
  const action = body?.action
  if (!poolId || (action !== 'take_down' && action !== 'restore' && action !== 'dismiss')) {
    return NextResponse.json({ error: 'Say which pool and what to do.' }, { status: 400 })
  }
  const admin = createAdminClient()
  const now = new Date().toISOString()
  const resolve = (status: 'actioned' | 'dismissed') =>
    admin.from('landing_reports').update({ status, resolved_by: me.userId, resolved_at: now }).eq('pool_id', poolId).eq('status', 'open')

  if (action === 'take_down') {
    const { error } = await admin.from('landing_takedowns').upsert({ pool_id: poolId, taken_down_at: now, taken_down_by: me.userId })
    if (error) return NextResponse.json({ error: 'Could not take the page down.' }, { status: 500 })
    await resolve('actioned')
  } else if (action === 'restore') {
    const { error } = await admin.from('landing_takedowns').delete().eq('pool_id', poolId)
    if (error) return NextResponse.json({ error: 'Could not turn the page back on.' }, { status: 500 })
  } else {
    const { error } = await resolve('dismissed')
    if (error) return NextResponse.json({ error: 'Could not dismiss.' }, { status: 500 })
  }

  await admin.from('admin_audit_log').insert({
    action: action === 'take_down' ? 'landing_take_down' : action === 'restore' ? 'landing_restore' : 'landing_reports_dismissed',
    performed_by: me.userId,
    pool_id: poolId,
    summary: action === 'take_down' ? 'Took a landing page down' : action === 'restore' ? 'Turned a landing page back on' : 'Dismissed landing page reports',
    details: { action },
  })
  return NextResponse.json({ ok: true })
}
