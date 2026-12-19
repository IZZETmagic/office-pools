/**
 * Decision 24: the website's light/dark choice lives ONLY under Profile →
 * Account → Appearance, the same place as the app's. The header buttons that
 * cycled system → light → dark were removed on 2026-12-15; this fails if a
 * second way to change it comes back unnoticed.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const root = path.resolve(__dirname, '../../..')
const files: string[] = []
function walk(dir: string) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '__tests__' || name.startsWith('.')) continue
    const p = path.join(dir, name)
    if (statSync(p).isDirectory()) walk(p)
    else if (/\.(ts|tsx)$/.test(name)) files.push(p)
  }
}
for (const d of ['app', 'components', 'lib']) walk(path.join(root, d))

describe('the website has one place to choose light or dark', () => {
  it('only the Profile page (and the provider itself) calls setColorMode', () => {
    const callers = files
      .filter((f) => /\bsetColorMode\b/.test(readFileSync(f, 'utf8')))
      .map((f) => path.relative(root, f))
      .sort()
    expect(callers).toEqual(['app/profile/_doors/AccountSettings.tsx', 'components/ThemeProvider.tsx'])
  })

  it('offers Automatic, Light and Dark, in that order', () => {
    const src = readFileSync(path.join(root, 'app/profile/_doors/AccountSettings.tsx'), 'utf8')
    const at = ['Automatic', 'Light', 'Dark'].map((l) => src.indexOf(`label: '${l}'`))
    expect(at.every((i) => i > -1)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
  })
})
