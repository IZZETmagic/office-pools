import { QueryClient } from '@tanstack/query-core'
import { describe, expect, it, vi } from 'vitest'

import { refetchUnlessNewer } from '../screenQuery'

const KEY = ['pool-detail', 'p1', 'auth-1'] as const

describe('refetchUnlessNewer', () => {
  it('re-reads when the cache is older than the message', () => {
    const qc = new QueryClient()
    qc.setQueryData(KEY, { n: 1 }, { updatedAt: 1000 })
    const spy = vi.spyOn(qc, 'invalidateQueries')
    refetchUnlessNewer(qc, KEY, 2000)
    expect(spy).toHaveBeenCalledWith({ queryKey: KEY, exact: true }, { cancelRefetch: false })
  })

  it('stands down when another copy already re-read after the message', () => {
    const qc = new QueryClient()
    qc.setQueryData(KEY, { n: 2 }, { updatedAt: 3000 })
    const spy = vi.spyOn(qc, 'invalidateQueries')
    refetchUnlessNewer(qc, KEY, 2000)
    expect(spy).not.toHaveBeenCalled()
  })

  it('a patch that keeps the read time does not count as a re-read', () => {
    // usePoolDetail patches live numbers with `updatedAt` held at the last read,
    // so the stats re-read after a push still happens.
    const qc = new QueryClient()
    qc.setQueryData(KEY, { n: 1 }, { updatedAt: 1000 })
    qc.setQueryData(KEY, { n: 1, patched: true }, { updatedAt: qc.getQueryState(KEY)?.dataUpdatedAt })
    const spy = vi.spyOn(qc, 'invalidateQueries')
    refetchUnlessNewer(qc, KEY, 2000)
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('re-reads a query that has never loaded', () => {
    const qc = new QueryClient()
    const spy = vi.spyOn(qc, 'invalidateQueries')
    refetchUnlessNewer(qc, KEY, 2000)
    expect(spy).toHaveBeenCalledTimes(1)
  })
})
