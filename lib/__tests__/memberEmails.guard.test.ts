// Emails, last sign-ins and preferences are read by the server's own client, never through a member's
// connection. One rule, held here for the website and the app.
import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const HIDDEN = /\b(email|last_login|preferences|is_active|updated_at)\b|\*/
/** What the service-role client is called where it's used. */
const SERVER = /^(admin|adminClient|adminSupabase|createAdminClient\(\))$/
/** Handed a client under another name, which is always the server's. */
const GIVEN_THE_SERVERS = new Set(['lib/email/segments.ts'])

const files = ['app', 'components', 'lib', 'mobile/app', 'mobile/components', 'mobile/lib'].flatMap((root) =>
  readdirSync(root, { recursive: true, encoding: 'utf8' })
    .map((f) => `${root}/${f}`)
    .filter((f) => /\.tsx?$/.test(f) && !/__tests__|\.test\.|node_modules| \d+\./.test(f)),
)
/** The server's own client by its name, or because this file made it and holds no member's. */
const isServers = (client: string, src: string) =>
  SERVER.test(client) ||
  (new RegExp(`const ${client.replace(/\W/g, '')}(: \\w+)? = createAdminClient\\(\\)`).test(src) && !/\bcreateClient\(|requireAuth\(|auth\.data/.test(src))
const code = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|\s)\/\/.*$/gm, '$1')

/** Each read of hidden columns of `users` in some code, by the client that makes it. */
export function hiddenReads(src: string): string[] {
  const found: string[] = []
  const reads = /([\w$]+(?:\(\))?)\s*\.from\(\s*['"`](\w+)['"`]\s*\)\s*\.select\(\s*(['"`])([\s\S]*?)\3/g
  for (const [, client, table, , columns] of src.matchAll(reads)) {
    const own = table === 'users' ? [columns.replace(/\w+(!\w+)*\s*\([^()]*\)/g, '')] : []
    const nested = [...columns.matchAll(/\busers(?:!\w+)*\s*\(([^()]*)/g)].map((m) => m[1])
    if ([...own, ...nested].some((c) => HIDDEN.test(c))) found.push(client)
  }
  return found
}

describe('member emails', () => {
  it('finds a read however it is written', () => {
    expect(hiddenReads("await supabase\n  .from('users')\n  .select('user_id, email')")).toEqual(['supabase'])
    expect(hiddenReads("supabase.from('users').select('*')")).toEqual(['supabase'])
    expect(hiddenReads('supabase.from("pool_members").select(`*, users!inner(user_id,\n email), pool_entries(*)`)')).toEqual(['supabase'])
    expect(hiddenReads("createAdminClient()\n.from('users').select('last_login')")).toEqual(['createAdminClient()'])
    expect(hiddenReads("supabase.from('pool_members').select('*, users(username, avatar_colour)')")).toEqual([])
  })
  it('are only ever read by the server', () => {
    const reads = files.flatMap((f) => hiddenReads(code(f)).map((client) => ({ f, client, ok: isServers(client, code(f)) })))
    expect(reads.length).toBeGreaterThan(10)
    expect(reads.filter(({ f, ok }) => !ok && !GIVEN_THE_SERVERS.has(f))).toEqual([])
  })
  it('the server’s client never reaches the browser or the app', () => {
    const inBrowser = files.filter((f) => f.startsWith('mobile/') || /^\s*['"]use client['"]/.test(readFileSync(f, 'utf8')))
    expect(inBrowser.filter((f) => /createAdminClient|SERVICE_ROLE/.test(code(f)))).toEqual([])
  })
})
