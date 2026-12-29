import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ rpc: (fn: string, args: unknown) => ({ abortSignal: () => rpc(fn, args) }) }) }))
import { cleanWords, cronJob, errorWords, problemIn, reportServerError } from '../report'

const ask = (auth?: string) => new Request('https://sportpool.io/api/cron/x', { headers: auth ? { authorization: auth } : {} }) as never
const CRON = 'Bearer s3cret'

beforeEach(() => {
  vi.stubEnv('VERCEL_ENV', 'production')
  vi.stubEnv('CRON_SECRET', 's3cret')
  rpc.mockReset().mockResolvedValue({ error: null })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks() })

describe('what is kept', () => {
  it('has no emails, ids, keys or addresses’ questions in it', () => {
    expect(cleanWords('No row for mia.lowe+x@example.com (0f0e0d0c-0000-4000-8000-000000000001)\n  at x')).toBe('No row for [email] ([id])')
    expect(cleanWords('GET https://a.io/v1/thing?token=abc failed')).toBe('GET https://a.io/v1/thing failed')
    expect(cleanWords('key eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIn0 refused')).toBe('key […] refused')
    expect(cleanWords('/api/pools/[pool_id]/entries/[entry_id]/predictions')).toBe('/api/pools/[pool_id]/entries/[entry_id]/predictions')
    expect(cleanWords('x '.repeat(400)).length).toBeLessThanOrEqual(300)
  })
  it('always says something', () => {
    expect([errorWords(new Error('Broke')), errorWords({ message: 'Broke' }), errorWords(null), errorWords(new Error(''))]).toEqual(['Broke', 'Broke', 'No message', 'No message'])
  })
})

describe('reporting an error', () => {
  it('writes once a minute for the same thing, whatever the numbers in it', async () => {
    await reportServerError('/a', new Error('Row 1 broke'))
    await reportServerError('/a', new Error('Row 2 broke'))
    await reportServerError('/b', new Error('Row 2 broke'))
    expect(rpc.mock.calls.map((c) => c[1])).toEqual([{ p_place: '/a', p_what: 'Row 1 broke' }, { p_place: '/b', p_what: 'Row 2 broke' }])
  })
  it('writes nothing away from the live site, or when somebody just left', async () => {
    await reportServerError('/c', Object.assign(new Error('gone'), { name: 'AbortError' }))
    vi.stubEnv('VERCEL_ENV', 'preview')
    await reportServerError('/c', new Error('Broke'))
    expect(rpc).not.toHaveBeenCalled()
  })
  it('never throws', async () => {
    rpc.mockRejectedValueOnce(new Error('offline'))
    await expect(reportServerError('/d', new Error('Broke'))).resolves.toBeUndefined()
    rpc.mockResolvedValueOnce({ error: { message: 'no such function' } })
    await expect(reportServerError('/e', new Error('Broke'))).resolves.toBeUndefined()
  })
})

describe('what a job’s answer says went wrong', () => {
  it.each<[string, number, unknown, string | null]>([
    ['fine', 200, { ok: true, claimed: 0 }, null],
    ['switched off', 200, { ok: true, skipped: true, reason: 'x=false' }, null],
    ['no ok in it', 200, { removed: 1, failed: 0 }, null],
    ['an error', 500, { ok: false, error: 'claim failed' }, 'claim failed'],
    ['match data’s list', 200, { ok: false, errors: [{ stage: 'fetch', message: 'refused' }] }, 'fetch: refused'],
    ['one league of several', 200, { ok: false, results: [{ errors: [] }, { errors: ['no feed'] }] }, 'no feed'],
    ['tables', 200, { ok: false, results: [{ error: null }, { error: 'no table' }] }, 'no table'],
    ['a part that failed while the rest was fine', 200, { ok: true, reminders_error: 'timeout' }, 'reminders: timeout'],
    ['only a count', 200, { ok: false, failed: 3 }, '3 failed'],
    ['not even an answer', 504, null, 'Answered 504'],
  ])('%s', (_n, status, body, said) => expect(problemIn(status, body)).toBe(said))
})

describe('a scheduled job', () => {
  it('says it finished, and hands back the same answer', async () => {
    const answer = await cronJob('x', async () => Response.json({ ok: true, n: 1 }))(ask(CRON))
    expect(await answer.json()).toEqual({ ok: true, n: 1 })
    expect(rpc).toHaveBeenCalledWith('record_job', { p_job: 'x', p_ok: true, p_ms: expect.any(Number), p_what: null })
  })
  it('says when it broke, and answers 500', async () => {
    const answer = await cronJob('x', async () => { throw new Error('Broke') })(ask(CRON))
    expect(answer.status).toBe(500)
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_ok: false, p_what: 'Broke' })
  })
  it('keeps going when it can’t be written down', async () => {
    rpc.mockRejectedValueOnce(new Error('offline'))
    expect((await cronJob('x', async () => Response.json({ ok: true }))(ask(CRON))).status).toBe(200)
  })
  it.each([undefined, 'Bearer wrong'])('says nothing when it wasn’t the schedule that asked (%s)', async (auth) => {
    await cronJob('x', async () => Response.json({ error: 'no' }, { status: 401 }))(ask(auth))
    expect(rpc).not.toHaveBeenCalled()
  })
})
