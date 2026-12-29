import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { isStaffPath } from '../path'

const read = (f: string) => readFileSync(new URL(`../../../${f}`, import.meta.url), 'utf8')

describe('isStaffPath', () => {
  it('is /staff and everything under it, and nothing that only starts the same', () => {
    expect(['/staff', '/staff/person/1', '/staff/api/me'].every(isStaffPath)).toBe(true)
    expect(['/', '/staffing', '/play/staff', '/dev-harness/staff', null, undefined].some(isStaffPath)).toBe(false)
  })
})

describe('the player site stays off the staff portal', () => {
  it("its sign-in isn't refreshed there", () => {
    const src = read('proxy.ts')
    expect(src.indexOf('isStaffPath(request.nextUrl.pathname)')).toBeGreaterThan(0)
    expect(src.indexOf('isStaffPath(request.nextUrl.pathname)')).toBeLessThan(src.indexOf('await updateSession(request)'))
  })
  it('no Google tag and no presence', () => {
    // Rendered straight from the layout they would run on /staff too
    const src = read('app/layout.tsx')
    expect(src).not.toMatch(/<GoogleTagManager|<PresenceProvider/)
    expect(read('components/ui/SiteTag.tsx')).toMatch(/isStaffPath\(usePathname\(\)\)\) return null/)
    expect(read('components/presence/PlayerPresence.tsx')).toMatch(/isStaffPath\(usePathname\(\)\)/)
  })
  it("isn't in search engines", () => {
    expect(read('app/robots.ts')).toContain('"/staff"')
    expect(read('app/staff/layout.tsx')).toContain('index: false')
  })
})
