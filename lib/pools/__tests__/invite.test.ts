// The invite page (/join/CODE), shown before sign-in since 2026-12-24: what the link carries through
// sign-up, what a chat preview says, and what someone signed out is never sent.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { safeRedirectPath } from '../../safeRedirect'
import { formatSince } from '../discoverCard'
import type { DiscoverPool } from '../discoverPool'
import { inviteCodeIn, isFreshPress, JOIN_PRESSED_FOR_MS, rememberJoinPress, signInHref, signUpHref, takeJoinPress } from '../inviteLink'
import { inviteWords } from '../inviteWords'

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
/** Code only: the files explain themselves in comments, and an anchor must be a thing only code can be. */
const code = (p: string) => read(p).split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*|--)/.test(l)).join('\n')

describe('the invite link through sign-up', () => {
  it('sign-up and sign-in come back to the invite, past the same-site check', () => {
    for (const href of [signUpHref('W58UGD64'), signInHref('W58UGD64')]) {
      const next = new URL(href, 'https://sportpool.io').searchParams.get('redirectTo')
      expect(safeRedirectPath(next)).toBe('/join/W58UGD64')
      expect(inviteCodeIn(next)).toBe('W58UGD64')
    }
  })

  it.each([
    ['/join/w58ugd64', 'W58UGD64'],
    ['/join/ABC123/', 'ABC123'],
    ['/join/ABC123?utm_source=x', 'ABC123'],
    ['/dashboard', null],
    ['/join/', null],
    ['/join/ABC123/settings', null],
    ['https://evil.com/join/ABC123', null],
    ["/join/A'--", null],
    [undefined, null],
  ])('the code in %s is %s', (path, expected) => {
    expect(inviteCodeIn(path)).toBe(expected)
  })
})

describe('pressing Join is remembered once, for one pool, for an hour', () => {
  const NOW = 1_800_000_000_000
  const press = (over = {}) => JSON.stringify({ code: 'ABC123', at: NOW, ...over })

  it('fresh for its own pool only', () => {
    expect(isFreshPress(press(), 'ABC123', NOW + 60_000)).toBe(true)
    expect(isFreshPress(press(), 'OTHER1', NOW + 60_000)).toBe(false)
    expect(isFreshPress(press(), 'ABC123', NOW + JOIN_PRESSED_FOR_MS)).toBe(false)
    expect(isFreshPress(press(), 'ABC123', NOW - 1)).toBe(false)
  })

  it.each([null, '', 'ABC123', '{', 'null', '[]', '{"code":"ABC123"}', '{"code":"ABC123","at":"now"}'])('%j is not a press', (raw) => {
    expect(isFreshPress(raw, 'ABC123', NOW)).toBe(false)
  })

  describe('in the tab', () => {
    const store = new Map<string, string>()
    beforeEach(() => {
      store.clear()
      vi.stubGlobal('window', {
        sessionStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => void store.set(k, v),
          removeItem: (k: string) => void store.delete(k),
        },
      })
    })
    afterEach(() => vi.unstubAllGlobals())

    it('is taken once', () => {
      rememberJoinPress('ABC123')
      expect(takeJoinPress('ABC123')).toBe(true)
      expect(takeJoinPress('ABC123')).toBe(false)
    })

    it("another pool's invite does not use it, and it is gone after", () => {
      rememberJoinPress('ABC123')
      expect(takeJoinPress('OTHER1')).toBe(false)
      expect(takeJoinPress('ABC123')).toBe(false)
    })

    it('blocked storage means pressing Join again, not an error', () => {
      vi.stubGlobal('window', { get sessionStorage() { throw new Error('blocked') } })
      expect(() => rememberJoinPress('ABC123')).not.toThrow()
      expect(takeJoinPress('ABC123')).toBe(false)
    })
  })

  it('⚠ nothing in the address bar joins anyone', () => {
    const page = code('app/join/[pool_code]/page.tsx') + code('app/join/[pool_code]/JoinPoolClient.tsx')
    expect(page).not.toMatch(/searchParams|useSearchParams|location\.(search|hash)/)
    expect(page).toContain('takeJoinPress(pool.poolCode)')
  })
})

describe('what someone signed out is sent', () => {
  const page = code('app/join/[pool_code]/page.tsx')

  it("never the pool's description, which can hold anything", () => {
    expect(page).toContain('pool={user ? invite.pool : { ...invite.pool, description: null }}')
    expect(code('lib/pools/inviteWords.ts')).not.toMatch(/\.description|adminName/)
  })

  it('stays out of search', () => {
    expect(page).toContain('{ index: false, follow: false }')
    expect(code('app/robots.ts')).not.toMatch(/['"]\/join/)
  })

  it('a failed read is an error, never "Pool Not Found"', () => {
    expect(code('lib/pools/invite.ts')).toMatch(/if \(error\) throw/)
  })
})

describe('the chat preview', () => {
  const pool = {
    poolName: 'The Friday Five', poolCode: 'ABC123', predictionMode: 'league_pickem', leagueMode: 'pickem',
    externalLeagueId: 39, memberCount: 24, adminName: 'tomwest', description: 'Call 555-0100',
  } as unknown as DiscoverPool

  it('names the pool, its league and its game', () => {
    const w = inviteWords(pool)
    expect(w.title).toBe('The Friday Five')
    expect(w.invitation).toBe('You’re invited to The Friday Five')
    expect(w.description).toMatch(/^Join this Premier League .+ pool on SportPool\.$/)
    expect(w.picture.heading).toEqual(['The Friday Five', ''])
    expect(w.picture.meta).toBe('Premier League · Pick’em · 24 players')
  })

  it('says nothing of who runs it or what they wrote', () => {
    expect(JSON.stringify(inviteWords(pool))).not.toMatch(/tomwest|555-0100/)
  })

  it('one player, and a league nobody has named', () => {
    const w = inviteWords({ ...pool, memberCount: 1, externalLeagueId: null })
    expect(w.picture.meta).toBe('Pick’em · 1 player')
    expect(w.description).not.toMatch(/undefined|null|  /)
  })
})

describe('"since", drawn by the server first', () => {
  it("is the day in the visitor's zone", () => {
    expect(formatSince('2026-10-04T02:30:00Z', 'America/Halifax')).toBe('3 Oct')
    expect(formatSince('2026-10-04T02:30:00Z', 'Europe/London')).toBe('4 Oct')
  })
})

describe('migration 223: one copy of the rules', () => {
  const sql = (f: string) => read(`lib/migrations/${f}`)
  const body = (s: string) => s.slice(s.indexOf('returns table (pool_id uuid, facts jsonb)'), s.indexOf('$$;'))
  const s222 = sql('222_a_public_pool_says_where_its_game_is.sql')
  const s223 = sql('223_an_invite_says_where_its_game_is.sql')

  it("pool_game_facts is 222's body without the public-only line", () => {
    expect(body(s223).trim()).toBe(body(s222).replace('\n    and p.is_private = false', '').trim())
    expect(body(s222)).toContain('and p.is_private = false')
  })

  it('only the service role may ask about a private pool; the public function still leaves them out', () => {
    expect(s223).toContain('revoke all on function public.pool_game_facts(uuid[]) from public, anon, authenticated;')
    expect(s223).toMatch(/create or replace function public\.public_pool_game_facts[\s\S]+is_private = false/)
    expect(s223).toContain('revoke all on function public.public_pool_game_facts(uuid[]) from public, anon;')
  })
})
