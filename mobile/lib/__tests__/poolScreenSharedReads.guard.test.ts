// =============================================================
// The pool screen reads my entries once and my user id once (item 8, step 1).
// =============================================================
// The hooks pull in React Native, so this reads their source.
// =============================================================

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const read = (...p: string[]) => readFileSync(join(__dirname, '..', ...p), 'utf8')
const ENTRIES = read('usePoolEntries.ts')
const DETAIL = read('usePoolDetail.ts')

describe('usePoolEntries', () => {
  it('is one react-query entry per pool and member, not per copy', () => {
    expect(ENTRIES).toMatch(/useQuery\(\{\s+queryKey,/)
    expect(ENTRIES).toMatch(/\['pool-entries', poolId, authUserId\]/)
    expect(ENTRIES).not.toMatch(/useState/)
  })

  it('takes the user id from the shared cache', () => {
    expect(ENTRIES).toMatch(/getAppUser\(queryClient, authUserId as string\)/)
    expect(ENTRIES).not.toMatch(/eq\('auth_user_id'/)
  })

  it('refetches once per leaderboard push, whichever copy fires first', () => {
    expect(ENTRIES).toMatch(/if \(state && state\.dataUpdatedAt >= heardAt\) return;/)
    expect(ENTRIES).toMatch(/\{ cancelRefetch: false \}/)
  })
})

describe('usePoolDetail', () => {
  it('takes the user id from the shared cache', () => {
    expect(DETAIL).toMatch(/getAppUser\(queryClient, authUserId\)/)
    expect(DETAIL).not.toMatch(/eq\('auth_user_id'/)
  })
})

describe('a token refresh does not reload the pool screen', () => {
  it('both hooks depend on the auth user id, not the user object', () => {
    expect(ENTRIES).toMatch(/const authUserId = user\?\.id \?\? null;/)
    expect(DETAIL).toMatch(/\[poolId, authUserId, queryClient\]/)
    expect(DETAIL).not.toMatch(/\[poolId, user\]/)
    expect(DETAIL).not.toMatch(/\[poolId, user, load\]/)
  })
})
