// The old admin (/admin/super) was retired 2026-12-29: staff work happens in /staff, behind its own sign-in.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import nextConfig from '../../../next.config'

describe('the old admin stays gone', () => {
  it('has no pages, and one call: the one the match feed makes', () => {
    expect(existsSync('app/admin')).toBe(false)
    expect(readdirSync('app/api/admin').filter((f) => !f.startsWith('.'))).toEqual(['advance-teams'])
    expect(readFileSync('app/api/cron/sync-fixtures/route.ts', 'utf8')).toContain('/api/admin/advance-teams')
  })
  it('sends its address to the staff portal, for now rather than for ever', async () => {
    const rule = (await nextConfig.redirects!()).find((r) => r.source === '/admin/:path*')
    expect(rule).toMatchObject({ destination: '/staff', permanent: false })
  })
  it('nothing a player sees links to it', () => {
    let found = ''
    try {
      found = execFileSync('grep', ['-rlE', "['\"`]/admin(/|['\"`])", 'app', 'components', '--include=*.tsx'], { encoding: 'utf8' })
    } catch { /* grep exits 1 when it finds nothing */ }
    expect(found).toBe('')
  })
})
