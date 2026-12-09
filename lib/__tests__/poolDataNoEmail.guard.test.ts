// =============================================================
// The pool page never carries members' email addresses
// =============================================================
// Until 2026-12-09 `getPoolData` selected `users.email` for every member with
// the admin client. Its result is handed to PoolDetail, a CLIENT component, so
// every viewer's browser received every co-member's address — and the 45 s
// server cache held them. Nothing on the page used it.
//
// Source-level, because the failure mode is one word slipping back into a
// select string during an unrelated edit, and the types would not object if
// someone re-added the field to them at the same time.
// =============================================================

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8')

/** The column list inside every `users!inner(...)` / `users(...)` embed in a file. */
function userEmbeds(src: string): string[] {
  return [...src.matchAll(/users(?:!inner)?\(([^)]*)\)/g)].map((m) => m[1])
}

describe('getPoolData', () => {
  const src = read('lib/poolData.ts')

  it('selects members without their email address', () => {
    const embeds = userEmbeds(src)
    expect(embeds.length).toBeGreaterThan(0)
    for (const cols of embeds) expect(cols).not.toMatch(/\bemail\b/)
  })
})

describe('the pool page member types', () => {
  it('have no email field for the browser to expect', () => {
    const types = read('app/pools/[pool_id]/types.ts')
    expect(types).not.toMatch(/^\s*email\s*:/m)
  })
})
