import { QueryClient } from '@tanstack/query-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// The users lookup is mocked and counted: what is under test is that the pool
// screen asks once, however many hooks want the answer.
let lookups = 0
vi.mock('../supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: (_col: string, authId: string) => ({
          maybeSingle: async () => {
            lookups += 1
            return { data: { user_id: `app-${authId}`, username: 'ryan' }, error: null }
          },
        }),
      }),
    }),
  },
}))

const { getAppUser, appUserQueryKey } = await import('../appUser')

beforeEach(() => {
  lookups = 0
})

describe('getAppUser', () => {
  it('turns concurrent asks into one lookup', async () => {
    const qc = new QueryClient()
    const [a, b, c] = await Promise.all([
      getAppUser(qc, 'auth-1'),
      getAppUser(qc, 'auth-1'),
      getAppUser(qc, 'auth-1'),
    ])
    expect(lookups).toBe(1)
    expect(a).toEqual({ userId: 'app-auth-1', username: 'ryan' })
    expect(b).toBe(a)
    expect(c).toBe(a)
  })

  it('answers later asks from the cache', async () => {
    const qc = new QueryClient()
    await getAppUser(qc, 'auth-1')
    await getAppUser(qc, 'auth-1')
    expect(lookups).toBe(1)
    expect(qc.getQueryData(appUserQueryKey('auth-1'))).toEqual({ userId: 'app-auth-1', username: 'ryan' })
  })

  it('keeps members apart', async () => {
    const qc = new QueryClient()
    await getAppUser(qc, 'auth-1')
    const other = await getAppUser(qc, 'auth-2')
    expect(other.userId).toBe('app-auth-2')
    expect(lookups).toBe(2)
  })

  it('is gone after sign-out empties the cache', async () => {
    const qc = new QueryClient()
    await getAppUser(qc, 'auth-1')
    qc.clear()
    await getAppUser(qc, 'auth-1')
    expect(lookups).toBe(2)
  })
})
