// =============================================================
// Banter on the app: the chat loads once, when its sheet first opens.
// =============================================================
// The pool screen, the Banter sheet and the chat hook all pull in React Native,
// which a Node test cannot import, so this guards their source. What it pins:
//
// - the pool screen's Banter button reads Home's per-pool count and does NOT
//   mount the chat hook (that was about eleven requests per pool open);
// - the sheet hands the hook `enabled` only after gorhom's onChange (the END of
//   the open animation), never on the tap;
// - the sheet's first open does not refresh on top of the hook's own first load;
// - the hook holds `pool:{id}` through the lease, so one holder leaving cannot
//   end the topic for the others.
//
// Item 5 of drafts/2026-12-09_finishing_the_open_recommendations_plan.md.
// =============================================================

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const MOBILE = join(__dirname, '..', '..')
const read = (...p: string[]) => readFileSync(join(MOBILE, ...p), 'utf8')

const SCREEN = read('app', 'pool', '[id].tsx')
const SHEET = read('components', 'pool-detail', 'BanterSheet.tsx')
const HOOK = read('lib', 'usePoolBanter.ts')

describe('the pool screen does not load the chat', () => {
  it('does not use the chat hook at all', () => {
    expect(SCREEN).not.toMatch(/usePoolBanter/)
  })

  it("shows Home's count for this pool on the Banter button", () => {
    expect(SCREEN).toMatch(
      /homeData\?\.pools\.find\(\(p\) => p\.poolId === id\)\?\.unreadBanterCount \?\? 0/,
    )
    expect(SCREEN).toMatch(/<BanterFab\s+unreadCount=\{banterUnread\}/)
  })
})

describe('the sheet loads its chat when it first finishes opening', () => {
  it('hands the hook a switch, starting off', () => {
    expect(SHEET).toMatch(/const \[chatStarted, setChatStarted\] = useState\(false\)/)
    expect(SHEET).toMatch(/usePoolBanter\(poolId, \{ enabled: chatStarted \}\)/)
  })

  it('turns it on only in onChange, the end of the snap', () => {
    const sets = SHEET.match(/setChatStarted\(true\)/g) ?? []
    expect(sets).toHaveLength(1)
    const onChange = SHEET.slice(SHEET.indexOf('onChange={(idx) => {'))
    expect(onChange.slice(0, 400)).toMatch(/if \(idx >= 0\) setChatStarted\(true\)/)
  })

  it('does not open with a second load on top of the first', () => {
    expect(SHEET).toMatch(/if \(firstOpenRef\.current\) \{\s+firstOpenRef\.current = false;/)
  })

  it("clears Home's count on open even when its own count is 0", () => {
    expect(SHEET).toMatch(/banter\.unreadCount > 0 \|\| homeUnread > 0/)
  })
})

describe('the chat hook', () => {
  it('does nothing while disabled, by withholding the pool id', () => {
    expect(HOOK).toMatch(/const poolId = enabled \? poolIdArg : undefined;/)
    expect(HOOK).toMatch(/if \(!authUser \|\| !poolId\) \{/)
  })

  it('holds pool:{id} through the lease, for all four events', () => {
    expect(HOOK).not.toMatch(/\.channel\(`pool:\$\{poolId\}`/)
    for (const event of ['message_insert', 'message_delete', 'reaction_insert', 'reaction_delete']) {
      expect(HOOK).toContain(`leaseBroadcast(topic, '${event}'`)
    }
    expect(HOOK).toMatch(/for \(const release of releases\) release\(\);/)
  })
})
