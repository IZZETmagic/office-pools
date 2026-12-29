import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

// Every call under /staff/api goes through the gate. A route that forgets is a door left open, and
// nothing else would say so — so this reads the source of every one of them.
const ROOT = path.resolve(__dirname, '../../../app/staff/api')
// Signing in and out happen before the gate can pass. They have their own checks (lib/staff/signIn.ts).
const BEFORE_THE_GATE = ['sign-in/route.ts', 'sign-out/route.ts']

const files = (readdirSync(ROOT, { recursive: true }) as string[]).filter((f) => /(^|\/)route\.tsx?$/.test(f))
const code = (f: string) => readFileSync(path.join(ROOT, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

describe('staff routes', () => {
  it('finds them', () => {
    expect(files.length).toBeGreaterThan(8)
    for (const f of BEFORE_THE_GATE) expect(files).toContain(f)
  })

  it.each(files.filter((f) => !BEFORE_THE_GATE.includes(f)))('%s: every method is wrapped in staffRoute', (f) => {
    const src = code(f)
    expect(src).not.toMatch(/export\s+(async\s+)?function/)
    expect(src).not.toMatch(/export\s*\{|export\s*\*/)
    const methods = [...src.matchAll(/export const (GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b\s*=\s*(\w+)/g)]
    expect(methods.length).toBeGreaterThan(0)
    for (const m of methods) expect(m[2]).toBe('staffRoute')
  })

  it.each(files)("%s: never uses the player's sign-in", (f) => {
    expect(code(f)).not.toMatch(/requireAuth|requireSuperAdmin|\bcreateClient\b/)
  })
})
