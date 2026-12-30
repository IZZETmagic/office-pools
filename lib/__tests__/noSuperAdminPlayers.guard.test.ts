// A player's account can do what any player or pool admin can, and no more (staff portal, step 7,
// 2026-12-29). Staff work happens in /staff, behind its own sign-in. These hold the door shut.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { refuseWithoutJobKey } from '../jobKey'

const jobs = [
  ...readdirSync('app/api/cron').map((d) => `app/api/cron/${d}/route.ts`).filter((f) => existsSync(f)),
  'app/api/admin/advance-teams/route.ts',
  'app/api/debug/push-test/route.ts',
]

describe('no page or call asks whether a player is a super admin', () => {
  it('nowhere in the website', () => {
    let found = ''
    try {
      found = execFileSync('grep', ['-rnE', 'is_super_admin|isSuperAdmin|requireSuperAdmin', 'app', 'components', 'lib', '--include=*.ts', '--include=*.tsx', '--exclude-dir=__tests__'], { encoding: 'utf8' })
    } catch { /* grep exits 1 when it finds nothing */ }
    expect(found).toBe('')
  })
})

describe('scheduled jobs take the job key and nothing else', () => {
  afterEach(() => vi.unstubAllEnvs())
  const ask = (authorization?: string) =>
    refuseWithoutJobKey(new NextRequest('https://sportpool.io/api/cron/x', { headers: authorization ? { authorization } : {} }))?.status ?? 'in'

  it('lets the key in, and refuses no key, a wrong one, and a person’s sign-in', () => {
    vi.stubEnv('CRON_SECRET', 'the-key')
    expect(ask('Bearer the-key')).toBe('in')
    for (const bad of [undefined, '', 'the-key', 'Bearer ', 'Bearer the-key2', 'Bearer eyJhbGciOi.person.token']) expect(ask(bad)).toBe(401)
  })
  it('refuses everyone when the site has no key', () => {
    vi.stubEnv('CRON_SECRET', '')
    for (const bad of [undefined, 'Bearer ', 'Bearer undefined']) expect(ask(bad)).toBe(401)
  })
  it.each(jobs)('%s checks it', (file) => {
    const code = readFileSync(file, 'utf8')
    expect(code).not.toMatch(/requireAuth|auth\.getUser/)
    // Two older jobs check the key themselves
    if (/cron\/(analytics-sweep|auto-submit)\//.test(file)) expect(code).toContain('Bearer ${cronSecret}')
    else expect(code).toMatch(/const refused = refuseWithoutJobKey\(request\)\n\s+if \(refused\) return refused/)
  })
})
