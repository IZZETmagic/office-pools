// =============================================================
// Chat leaves the change feed (item 6, option (a)).
// =============================================================
// Website and app hear about chat on each pool's private `pool:{id}` channel
// instead of change-feed (postgres_changes) listeners on pool_messages,
// pool_pinned_messages and my own pool_members rows. Migration 205, which takes
// the two chat tables out of the publication, is only safe while this holds:
// a listener that comes back here would silently hear nothing after 205.
//
// The screens pull in React / React Native, which this runner cannot import,
// so this reads their source.
// =============================================================

import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = join(__dirname, '..', '..')
const read = (...p: string[]) => readFileSync(join(ROOT, ...p), 'utf8')

function sourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('node_modules') || name === '__tests__' || name.startsWith('.')) continue
    const full = join(dir, name)
    const st = statSync(full)
    if (st.isDirectory()) out.push(...sourceFiles(full))
    else if (/\.(ts|tsx)$/.test(name)) out.push(full)
  }
  return out
}

const SCANNED = ['app', 'components', 'hooks', 'lib', 'mobile/app', 'mobile/components', 'mobile/lib']
  .flatMap((d) => sourceFiles(join(ROOT, d)))

describe('no change-feed listener on chat, anywhere', () => {
  it('none on pool_messages or pool_pinned_messages', () => {
    const offenders = SCANNED.filter((f) => {
      const src = readFileSync(f, 'utf8')
      return /postgres_changes/.test(src) && /table:\s*'pool_(messages|pinned_messages)'/.test(src)
    }).map((f) => relative(ROOT, f))
    expect(offenders).toEqual([])
  })

  it('the app no longer listens to my pool_members rows for read markers', () => {
    const pending = read('mobile', 'lib', 'usePendingActions.tsx')
    expect(pending).not.toMatch(/table:\s*'pool_members'/)
    expect(read('mobile', 'lib', 'usePoolBanter.ts')).not.toMatch(/postgres_changes'/)
  })
})

describe('the website hears chat on the pool channel, through its lease', () => {
  it('the unread counter leases message_insert per pool', () => {
    expect(read('hooks', 'useUnreadBanter.ts')).toMatch(
      /leaseBroadcast\(`pool:\$\{poolId\}`, 'message_insert'/,
    )
  })

  it('the Banter tab leases its four events instead of owning the channel', () => {
    const tab = read('app', 'pools', '[pool_id]', 'community', 'CommunityTab.tsx')
    expect(tab).not.toMatch(/\.channel\(`pool:\$\{poolId\}`/)
    for (const event of ['message_insert', 'message_delete', 'reaction_insert', 'reaction_delete']) {
      expect(tab).toContain(`leaseBroadcast(topic, '${event}'`)
    }
  })

  it('the pinned card listens for pin_change and handles an unpin', () => {
    const card = read('app', 'pools', '[pool_id]', 'community', 'PinnedMessageCard.tsx')
    expect(card).toMatch(/leaseBroadcast\(`pool:\$\{poolId\}`, 'pin_change'/)
    expect(card).toMatch(/payload\.op === 'DELETE' \|\| !record\.is_active/)
  })
})

describe('the app hears chat once, at the root', () => {
  it('Home leases message_insert on each Home pool and announces it', () => {
    const home = read('mobile', 'lib', 'HomeDataProvider.tsx')
    expect(home).toMatch(/leaseBroadcast\(`pool:\$\{poolId\}`, 'message_insert'/)
    expect(home).toMatch(/announceChatMessage\(/)
    expect(home).toMatch(/if \(row\.user_id === appUserIdRef\.current\) return;/)
  })

  it('a read marker is announced where it is written', () => {
    const hook = read('mobile', 'lib', 'usePoolBanter.ts')
    const markAsRead = hook.slice(hook.indexOf('const markAsRead = useCallback'))
    expect(markAsRead.slice(0, 900)).toMatch(/\.update\(\{ last_read_at:[\s\S]*announceChatRead\(poolId\)/)
  })

  it('pending actions refetch on both kinds of news', () => {
    const pending = read('mobile', 'lib', 'usePendingActions.tsx')
    expect(pending).toMatch(/onChatMessage\(\(\) => scheduleRefetch\(\)\)/)
    expect(pending).toMatch(/onChatRead\(\(\) => scheduleRefetch\(\)\)/)
  })
})

describe('migration 204', () => {
  const SQL = read('lib', 'migrations', '204_a_pin_change_goes_out_on_the_pool_channel.sql')

  it('sends every pin change to the pool channel, privately', () => {
    expect(SQL).toMatch(/after insert or update or delete on public\.pool_pinned_messages/)
    expect(SQL).toMatch(/'pin_change',\s*'pool:' \|\| v_pool_id::text,\s*true/)
    expect(SQL).toMatch(/jsonb_build_object\('op', tg_op, 'record', v_record\)/)
  })

  it('leaves the publication alone (that is 205, after the gate)', () => {
    expect(SQL).not.toMatch(/alter publication/i)
  })
})
