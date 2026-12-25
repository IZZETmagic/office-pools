// The deadline on a pool's Settings page is in the ADMIN's own time. The server runs on UTC, so a
// time it writes is the wrong one: opened straight on Settings, the page said 6:00 PM for a moment
// before it said 2:00 PM, and React threw the server's page away over it (error #418, 2026-12-25).

import { readFileSync } from 'fs'
import { resolve } from 'path'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { useHydrated } from '@/hooks/useHydrated'

const settings = readFileSync(resolve(process.cwd(), 'app/pools/[pool_id]/admin/SettingsTab.tsx'), 'utf8')

describe('useHydrated', () => {
  it('is false in the HTML the server sends', () => {
    const Probe = () => createElement('p', null, useHydrated() ? 'browser' : 'server')
    expect(renderToString(createElement(Probe))).toBe('<p>server</p>')
  })
})

describe('the deadline card on Settings', () => {
  const card = settings.slice(settings.indexOf('Current Deadline:'), settings.indexOf('{quickPicks.map('))

  it('writes no date or time until the browser has the page', () => {
    const gate = card.indexOf('{hydrated && (')
    expect(gate).toBeGreaterThan(-1)
    for (const call of ['toLocaleDateString(', 'toLocaleTimeString(']) {
      expect(card.split(call)).toHaveLength(2)
      expect(card.indexOf(call)).toBeGreaterThan(gate)
    }
    expect(card).toContain('{hydrated && daysUntilDeadline !== null')
    expect(card).toContain('{hydrated && timeUntilDeadline !== null')
  })

  it('hides the two pickers until then, and never hands them the server’s time', () => {
    expect(card).toContain("${hydrated ? '' : 'invisible'}")
    expect(card).toContain("value={hydrated ? deadlineDate : ''}")
    expect(card).toContain("value={hydrated ? deadlineTime : '12:00'}")
  })
})
