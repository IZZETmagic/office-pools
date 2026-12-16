// Every door that reads a destination from the address bar goes through safeRedirectPath
// (second full review, R2-11). A text scan: a new form that copies the old one-liner fails here.

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// Code only: the files explain the old bug in comments, and an anchor must be a thing only code can be.
const read = (p: string) =>
  readFileSync(join(process.cwd(), p), 'utf8').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n')

describe('redirect destinations are checked', () => {
  it.each(['app/login/LoginForm.tsx', 'app/signup/SignupForm.tsx'])('%s', (file) => {
    const src = read(file)
    expect(src).toContain("safeRedirectPath(searchParams.get('redirectTo'))")
    expect(src).not.toMatch(/searchParams\.get\('redirectTo'\)\s*\|\|/)
  })

  it('app/auth/callback/route.ts', () => {
    const src = read('app/auth/callback/route.ts')
    expect(src).toContain("safeRedirectPath(searchParams.get('next'))")
    expect(src).not.toMatch(/\$\{origin\}\$\{next\}/)
  })
})
