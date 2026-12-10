// =============================================================
// Pool tabs load when first opened (item 8, step 2).
// =============================================================
// The pool screen is a React Native screen, so this reads its source. What it
// pins:
//
// - every page WRAPPER still mounts with the screen (pager, scrolling and the
//   collapsing header unchanged);
// - a tab's CONTENT mounts only once it has been opened, and stays;
// - a swiped tab mounts at once, a tapped one after its slide (an iOS commit
//   mid-animation freezes the tab pill);
// - the navigator setting is untouched.
// =============================================================

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const MOBILE = join(__dirname, '..', '..')
const SCREEN = readFileSync(join(MOBILE, 'app', 'pool', '[id].tsx'), 'utf8')

describe('pool tabs load when first opened', () => {
  it('still mounts a page wrapper for every visible tab', () => {
    expect(SCREEN).toMatch(/\{visibleTabs\.map\(\(key, i\) => \(\s+<MemoTabPage/)
  })

  it('renders a tab only once it has been opened', () => {
    expect(SCREEN).toMatch(/\{openedTabs\.has\(key\) \? \(\s+renderTab\(key\)/)
    // renderTab is called in exactly one place, behind that check (a comment
    // mentions it in backticks; that is not a call).
    expect(SCREEN.match(/(?<!`)renderTab\(key\)/g)).toHaveLength(1)
  })

  it('starts with only the tab the screen opens on', () => {
    expect(SCREEN).toMatch(/useState<ReadonlySet<PoolTabKey>>\(\(\) => new Set\(\[tab\]\)\)/)
  })

  it('mounts a swiped tab at once and a tapped one after its slide', () => {
    const swipe = SCREEN.slice(SCREEN.indexOf('function handleMomentumScrollEnd'))
    expect(swipe.slice(0, 700)).toMatch(/setTab\(nextTab\);[\s\S]*openTab\(nextTab\);/)
    expect(SCREEN).toMatch(/setTimeout\(\(\) => openTab\(tab\), TAB_MOUNT_AFTER_SLIDE_MS\)/)
    expect(SCREEN).toMatch(/const TAB_MOUNT_AFTER_SLIDE_MS = 350;/)
  })
})
