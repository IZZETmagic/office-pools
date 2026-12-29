import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { PersonLite, PoolLite, SearchResult } from '../types'
import { readPeople, readPools } from './shared'

export async function readSearch(admin: SupabaseClient, typed: unknown): Promise<SearchResult> {
  const q = typeof typed === 'string' ? typed.trim().slice(0, 100) : ''
  const none: SearchResult = { pools: [], poolTotal: 0, people: [], peopleTotal: 0 }
  if (q.length < 2) return none

  const { data, error } = await admin.rpc('staff_search', { p_q: q, p_limit: 25 })
  if (error) throw new Error(`staff_search: ${error.message}`)
  const found = (data ?? []) as Array<{ kind: 'person' | 'pool'; id: string; total: number }>
  const of = (kind: string) => found.filter((f) => f.kind === kind)
  const [people, pools] = await Promise.all([
    readPeople(admin, of('person').map((f) => f.id)),
    readPools(admin, of('pool').map((f) => f.id)),
  ])
  // In the order the search ranked them
  return {
    pools: of('pool').map((f) => pools.get(f.id)).filter((p): p is PoolLite => !!p),
    poolTotal: Number(of('pool')[0]?.total ?? 0),
    people: of('person').map((f) => people.get(f.id)).filter((p): p is PersonLite => !!p),
    peopleTotal: Number(of('person')[0]?.total ?? 0),
  }
}
