import { describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { REPORT_DETAILS_MAX, REPORT_REASONS, reasonLabel, readReport } from '../landingReports'

// "Report this page" and the take-down (Customize Design step 9 — migration 220).
const src = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8')

describe('what a report may say', () => {
  it('offers the mockup’s four reasons', () => {
    expect(REPORT_REASONS.map((r) => r.label)).toEqual([
      'Pretending to be someone else',
      'An offensive name or picture',
      'A scam, or asking for money',
      'Something else',
    ])
    expect(reasonLabel('scam')).toBe('A scam, or asking for money')
  })

  it('needs a reason; details are optional, trimmed and capped', () => {
    expect(readReport({})).toEqual({ ok: false, error: 'Choose what’s wrong.' })
    expect(readReport({ reason: 'nonsense' }).ok).toBe(false)
    expect(readReport({ reason: 'offensive', details: '   ' })).toEqual({ ok: true, reason: 'offensive', details: null })
    expect(readReport({ reason: 'other', details: ' A fake bar ' })).toEqual({ ok: true, reason: 'other', details: 'A fake bar' })
    expect(readReport({ reason: 'other', details: 'x'.repeat(REPORT_DETAILS_MAX + 1) }).ok).toBe(false)
    expect(readReport({ reason: 'other', details: 42 }).ok).toBe(false)
  })
})

describe('the routes (source guards)', () => {
  it('the report route needs no sign-in, keeps no address, and is rate-limited', () => {
    const r = src('app/api/play/[slug]/report/route.ts')
    expect(r).not.toMatch(/requireAuth/)
    expect(r).toMatch(/createHmac\('sha256'/)
    expect(r).not.toMatch(/ip_address|reporter_ip/)
    expect(r).toMatch(/REPORTS_PER_HOUR/)
    expect(r).toMatch(/landingState\(pool\) !== 'live'/)
  })

  it('Super Admin’s route is for super admins only', () => {
    expect(src('app/api/admin/landing-reports/route.ts')).toMatch(/if \(!auth\.data\.userData\.is_super_admin\)/)
  })

  it('a taken-down page can’t be switched back on by its admin', () => {
    expect(src('app/api/pools/[pool_id]/design/route.ts')).toMatch(/from\('landing_takedowns'\)[\s\S]{0,200}taken down by SportPool/)
  })

  it('every reader of a page brings its take-down along', () => {
    expect(src('lib/pools/landingData.ts')).toMatch(/LANDING_POOL_SELECT = '[^']*landing_takedowns\(taken_down_at\)'/)
    expect(src('app/play/[slug]/join/page.tsx')).toMatch(/landing_takedowns\(taken_down_at\)/)
    expect(src('lib/pools/publicPage.ts').match(/landing_takedowns\(taken_down_at\)/g)?.length).toBe(2)
  })

  it('both tables are closed to clients', () => {
    const m = src('lib/migrations/220_a_landing_page_can_be_reported_and_taken_down.sql')
    expect(m).toMatch(/revoke all on public\.landing_reports from anon, authenticated/)
    expect(m).toMatch(/revoke all on public\.landing_takedowns from anon, authenticated/)
    expect(m).not.toMatch(/create policy/)
  })
})
