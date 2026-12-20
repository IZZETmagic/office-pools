import { createHmac } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient, createClient } from '@/lib/supabase/server'
import { landingState } from '@/lib/pools/landing'
import { REPORTS_PER_HOUR, SAME_PAGE_WINDOW_HOURS, readReport } from '@/lib/pools/landingReports'

// POST /api/play/[slug]/report  { reason, details? } — "Report this page" (Customize Design step 9).
// No sign-in needed. Only a live page can be reported. Rate-limited per address: REPORTS_PER_HOUR
// across all pages, and a repeat of the same page within SAME_PAGE_WINDOW_HOURS is accepted and
// ignored (the reporter is never told which). The address is stored only as an HMAC.
export async function POST(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const body = await request.json().catch(() => null)
  const report = readReport(body)
  if (!report.ok) return NextResponse.json({ error: report.error }, { status: 400 })

  const admin = createAdminClient()
  const { data: pool } = await admin
    .from('pools')
    .select('pool_id, brand_slug, brand_landing_on, status, archived_at, landing_takedowns(taken_down_at)')
    .eq('brand_slug', slug)
    .maybeSingle()
  if (!pool || landingState(pool) !== 'live') return NextResponse.json({ error: 'This page isn’t available.' }, { status: 404 })

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown'
  const reporterKey = createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY ?? 'sportpool').update(`landing-report:${ip}`).digest('hex')

  const hourAgo = new Date(Date.now() - 3_600_000).toISOString()
  const dayAgo = new Date(Date.now() - SAME_PAGE_WINDOW_HOURS * 3_600_000).toISOString()
  const [recent, samePage] = await Promise.all([
    admin.from('landing_reports').select('report_id', { count: 'exact', head: true }).eq('reporter_key', reporterKey).gte('created_at', hourAgo),
    admin.from('landing_reports').select('report_id', { count: 'exact', head: true }).eq('reporter_key', reporterKey).eq('pool_id', pool.pool_id).gte('created_at', dayAgo),
  ])
  if (recent.error || samePage.error) return NextResponse.json({ error: 'That didn’t send. Try again.' }, { status: 500 })
  if ((recent.count ?? 0) >= REPORTS_PER_HOUR) return NextResponse.json({ error: 'Too many reports. Try again later.' }, { status: 429 })
  if ((samePage.count ?? 0) > 0) return NextResponse.json({ ok: true })

  // Signed in? Note who, but never require it.
  let reporterUserId: string | null = null
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (user) {
      const { data: me } = await admin.from('users').select('user_id').eq('auth_user_id', user.id).maybeSingle()
      reporterUserId = (me as { user_id: string } | null)?.user_id ?? null
    }
  } catch {
    // Not signed in.
  }

  const { error } = await admin.from('landing_reports').insert({
    pool_id: pool.pool_id,
    slug,
    reason: report.reason,
    details: report.details,
    reporter_user_id: reporterUserId,
    reporter_key: reporterKey,
  })
  if (error) return NextResponse.json({ error: 'That didn’t send. Try again.' }, { status: 500 })
  return NextResponse.json({ ok: true })
}
