/**
 * Accessibility A1 (2026-12-16): the website's form labels name their fields, every icon-only
 * button has a name, and a leaderboard member can be opened by keyboard.
 *
 * Source-text guards, like the rest of this folder (the test runner renders nothing). What they
 * hold is the wiring; it was checked working in the browser's accessibility tree when it landed.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = new URL('../../../', import.meta.url).pathname
const read = (rel: string) => readFileSync(ROOT + rel, 'utf8')

describe('FormField connects its label to its field', () => {
  it('the label points at an id the field takes', () => {
    const field = read('components/ui/FormField.tsx')
    expect(field).toMatch(/const id = useId\(\)/)
    expect(field).toMatch(/<label htmlFor=\{connected \? id : undefined\}/)
    expect(field).toMatch(/<FormFieldContext\.Provider value=\{a11y\}>/)
    // The helper or error line is what aria-describedby points at.
    expect(field).toMatch(/<p id=\{noteId\} className="t-detail text-danger-600/)
    expect(field).toMatch(/<p id=\{noteId\} className="t-detail text-muted/)
  })

  it('the kit Input and Select read it', () => {
    for (const file of ['components/ui/Input.tsx', 'components/ui/Select.tsx']) {
      const source = read(file)
      expect(source, file).toMatch(/const field = useFormField\(\)/)
      expect(source, file).toMatch(/id=\{props\.id \?\? field\?\.id\}/)
      expect(source, file).toMatch(/aria-describedby=\{props\['aria-describedby'\] \?\? field\?\.describedBy\}/)
    }
  })

  // A FormField connects only when it holds exactly one field; two would share one id. The forms
  // members sign in and sign up with must stay connectable.
  const FORMS = [
    'app/login/LoginForm.tsx',
    'app/signup/SignupForm.tsx',
    'app/forgot-password/ForgotPasswordForm.tsx',
    'app/reset-password/page.tsx',
    'app/contact/ContactForm.tsx',
  ]
  const CONTROL = /<(Input|Select|textarea|select)\b|<input\b(?![^>]*type="(checkbox|radio)")/g

  it.each(FORMS)('%s: every field holds exactly one control', (file) => {
    const source = read(file)
    const blocks = [...source.matchAll(/<FormField\b[\s\S]*?<\/FormField>/g)].map((m) => m[0])
    expect(blocks.length, file).toBeGreaterThan(0)
    for (const block of blocks) {
      const label = block.match(/label="([^"]+)"/)?.[1] ?? '?'
      expect(block.match(CONTROL)?.length ?? 0, `${file} · ${label}`).toBe(1)
    }
  })

  it('sign-in, sign-up and reset tell the browser what each field is', () => {
    const login = read('app/login/LoginForm.tsx')
    expect(login).toMatch(/autoComplete="email"/)
    expect(login).toMatch(/autoComplete="current-password"/)
    const signup = read('app/signup/SignupForm.tsx')
    for (const value of ['name', 'username', 'email', 'new-password']) {
      expect(signup).toMatch(new RegExp(`autoComplete="${value}"`))
    }
    expect(read('app/reset-password/page.tsx').match(/autoComplete="new-password"/g)?.length).toBe(2)
  })
})

describe('every icon-only button has a name', () => {
  const SKIP = new Set(['__tests__', 'node_modules', 'dev-harness'])
  function files(dir: string): string[] {
    const out: string[] = []
    for (const entry of readdirSync(ROOT + dir, { withFileTypes: true })) {
      if (SKIP.has(entry.name)) continue
      const rel = join(dir, entry.name)
      if (entry.isDirectory()) out.push(...files(rel))
      // iCloud leaves "page 2.tsx" copies beside real files; they aren't built.
      else if (entry.name.endsWith('.tsx') && !/ \d\.tsx$/.test(entry.name)) out.push(rel)
    }
    return out
  }

  /** The opening tag of the element starting at `start`, skipping `>` inside `{…}`. */
  function openingTag(source: string, start: number): string {
    let depth = 0
    for (let i = start; i < source.length; i++) {
      const c = source[i]
      if (c === '{') depth++
      else if (c === '}') depth--
      else if (c === '>' && depth === 0) return source.slice(start, i + 1)
    }
    return source.slice(start)
  }

  it('a <button> holding only an <Icon> carries aria-label', () => {
    const offenders: string[] = []
    for (const file of [...files('app'), ...files('components')]) {
      const source = read(file)
      for (const m of source.matchAll(/<button\b/g)) {
        const tag = openingTag(source, m.index)
        if (tag.endsWith('/>')) continue
        const end = source.indexOf('</button>', m.index + tag.length)
        const body = source
          .slice(m.index + tag.length, end)
          .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
          .trim()
        if (/^<Icon\b[^<]*?\/>$/.test(body) && !/aria-label|aria-labelledby|\btitle=/.test(tag)) {
          offenders.push(`${file}:${source.slice(0, m.index).split('\n').length}`)
        }
      }
    }
    expect(offenders).toEqual([])
  })
})

describe('the leaderboard opens by keyboard', () => {
  it('the podium, desktop rows and phone cards each name the member with a button', () => {
    const board = read('app/pools/[pool_id]/LeaderboardTab.tsx')
    expect(board).toMatch(/function NameButton\(/)
    expect(board.match(/<NameButton\b/g)?.length).toBe(3)
  })
})
