import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { readPoolEntryFacts } from '../entryFacts'

type RpcResult = { data: unknown; error: { code?: string; message: string; details?: string; hint?: string } | null }

function fakeClient(result: RpcResult) {
  const rpc = vi.fn(async () => result)
  return { client: { rpc } as unknown as SupabaseClient, rpc }
}

describe('readPoolEntryFacts', () => {
  it('makes no call for no pools', async () => {
    const { client, rpc } = fakeClient({ data: [], error: null })
    const out = await readPoolEntryFacts(client, [])
    expect(out.size).toBe(0)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('asks once, for each pool once', async () => {
    const { client, rpc } = fakeClient({ data: [], error: null })
    await readPoolEntryFacts(client, ['a', 'b', 'a', ''])
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith('pool_entry_facts', { p_pool_ids: ['a', 'b'] })
  })

  it('maps each row to its pool', async () => {
    const { client } = fakeClient({
      data: [
        { pool_id: 'a', entry_count: 12, has_scoring: true },
        { pool_id: 'b', entry_count: 3, has_scoring: false },
      ],
      error: null,
    })
    const out = await readPoolEntryFacts(client, ['a', 'b', 'c'])
    expect(out.get('a')).toEqual({ entryCount: 12, hasScoring: true })
    expect(out.get('b')).toEqual({ entryCount: 3, hasScoring: false })
    // A pool with no entries returns no row; callers default to 0 / false.
    expect(out.has('c')).toBe(false)
  })

  it('treats nulls as zero and not scored', async () => {
    const { client } = fakeClient({ data: [{ pool_id: 'a', entry_count: null, has_scoring: null }], error: null })
    const out = await readPoolEntryFacts(client, ['a'])
    expect(out.get('a')).toEqual({ entryCount: 0, hasScoring: false })
  })

  it('logs a failure and returns nothing, so cards fall back to 0 and not scored', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { client } = fakeClient({ data: null, error: { code: 'PGRST202', message: 'not found' } })
    const out = await readPoolEntryFacts(client, ['a'], 'dashboard')
    expect(out.size).toBe(0)
    expect(log).toHaveBeenCalledWith(expect.stringContaining('[dashboard] entry facts — PGRST202: not found'))
    log.mockRestore()
  })
})
