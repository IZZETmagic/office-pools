import { createClient } from '@supabase/supabase-js'
import type { NextRequest } from 'next/server'

// =============================================================
// Errors for staff to see (232), and when each scheduled job last finished
// =============================================================
// ⚠ ONLY THE LIVE SITE WRITES. A computer running the site here uses the live database, and its mistakes
//   aren't the site's.
// ⚠ NEVER THROWS, and never waits more than two seconds: a job mustn't fail because its report did.
// ⚠ What's kept has no emails, ids or keys in it. Staff see it, and an error can quote anything.
// =============================================================

const live = () => process.env.VERCEL_ENV === 'production'

export function cleanWords(raw: string): string {
  return raw
    .split('\n')[0]
    .replace(/[^\s@"'<>()]+@[^\s@"'<>()]+/g, '[email]')
    .replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/gi, '[id]')
    .replace(/(https?:\/\/[^\s?"']+)\?[^\s"']*/g, '$1')
    .replace(/[A-Za-z0-9_+/=.-]{32,}/g, (long) => (/^[A-Za-z_./-]+$/.test(long) ? long : '[…]'))
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300)
}

export function errorWords(e: unknown): string {
  const said = e instanceof Error ? e.message : typeof e === 'string' ? e : (e as { message?: unknown } | null)?.message
  return cleanWords(typeof said === 'string' ? said : '') || 'No message'
}

async function tell(fn: 'record_server_error' | 'record_job', args: Record<string, unknown>): Promise<void> {
  try {
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } })
    const { error } = await db.rpc(fn, args).abortSignal(AbortSignal.timeout(2000))
    if (error) console.error(`[errors] ${fn}:`, error.message)
  } catch (e) {
    console.error(`[errors] ${fn}:`, e)
  }
}

// If everything is failing, one write a minute for each kind is enough to say so
const said = new Map<string, number>()
const MINUTE = 60_000

export async function reportServerError(place: string, e: unknown): Promise<void> {
  if (!live()) return
  // Somebody closed the page before it finished
  if (e instanceof Error && ['AbortError', 'ResponseAborted'].includes(e.name)) return
  const where = cleanWords(place)
  const what = errorWords(e)
  const key = `${where} ${what.replace(/\d+/g, '#')}`
  const now = Date.now()
  if (now - (said.get(key) ?? 0) < MINUTE) return
  if (said.size > 200) said.clear()
  said.set(key, now)
  await tell('record_server_error', { p_place: where, p_what: what })
}

type Body = Record<string, unknown>
const isBody = (v: unknown): v is Body => !!v && typeof v === 'object' && !Array.isArray(v)

/** What a job's answer says went wrong, or null. They don't all say it the same way. */
export function problemIn(status: number, body: unknown): string | null {
  const b = isBody(body) ? body : {}
  const part = Object.entries(b).find(([k, v]) => k.endsWith('_error') && typeof v === 'string')
  if (status < 400 && b.ok !== false && !part) return null
  if (typeof b.error === 'string') return cleanWords(b.error)
  if (part) return cleanWords(`${part[0].slice(0, -6).replace(/_/g, ' ')}: ${part[1]}`)
  const results = Array.isArray(b.results) ? b.results.filter(isBody) : []
  const first = [b.errors, ...results.flatMap((r) => [r.errors, r.error])].flat().find(Boolean)
  if (typeof first === 'string') return cleanWords(first)
  if (isBody(first)) return cleanWords([first.stage, first.message].filter((x) => typeof x === 'string').join(': ')) || 'No message'
  if (typeof b.failed === 'number' && b.failed > 0) return `${b.failed} failed`
  return `Answered ${status}`
}

/** A scheduled job. `job` is its name in `cron.job`, which is how System health finds it. */
export function cronJob(job: string, handle: (request: NextRequest) => Promise<Response>) {
  return async (request: NextRequest): Promise<Response> => {
    const secret = process.env.CRON_SECRET
    const scheduled = !!secret && request.headers.get('authorization') === `Bearer ${secret}`
    if (!scheduled || !live()) return handle(request)

    const start = Date.now()
    let answer: Response
    let problem: string | null
    try {
      answer = await handle(request)
      problem = problemIn(answer.status, await answer.clone().json().catch(() => null))
    } catch (e) {
      console.error(`[${job}]`, e)
      problem = errorWords(e)
      answer = Response.json({ ok: false, error: 'failed' }, { status: 500 })
    }
    await tell('record_job', { p_job: job, p_ok: problem === null, p_ms: Date.now() - start, p_what: problem })
    return answer
  }
}
