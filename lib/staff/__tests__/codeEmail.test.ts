import { describe, expect, it, vi } from 'vitest'
import { codeEmail, emailCode } from '../codeEmail'

const NOW = Date.parse('2026-12-28T12:00:00Z')

function fake({ last = null as string | null, code = '482039', listed = true } = {}) {
  const query: Record<string, unknown> = {}
  Object.assign(query, {
    select: () => query, eq: () => query,
    single: async () => (listed ? { data: { account_id: 'a1' }, error: null } : { data: null, error: { message: 'none' } }),
  })
  const generateLink = vi.fn(async () => ({ data: { properties: { email_otp: code } }, error: null }))
  const admin = { from: () => query, auth: { admin: { getUserById: async () => ({ data: { user: { recovery_sent_at: last } }, error: null }), generateLink } } }
  return { admin: admin as never, generateLink, send: vi.fn(async () => ({ success: true })) }
}

describe('the code email', () => {
  it('shows the code split in two, with nothing to click and no code in the subject', () => {
    const e = codeEmail('sam@sportpool.io', '482039')
    expect(e.html).toContain('482-039')
    expect(e.text).toContain('482-039')
    expect(e.subject).not.toMatch(/\d/)
    expect(e.html).not.toMatch(/token|verify\?|Unsubscribe/)
  })
})

describe('sending it', () => {
  it('sends one code to the address asked for', async () => {
    const f = fake()
    expect(await emailCode(f.admin, f.send, 'sam@sportpool.io', NOW)).toBe('sent')
    expect(f.send).toHaveBeenCalledTimes(1)
    expect(f.send).toHaveBeenCalledWith(expect.objectContaining({ to: 'sam@sportpool.io' }))
  })
  it("a second ask within a minute makes no new code, so the first one still works", async () => {
    const f = fake({ last: '2026-12-28T11:59:30Z' })
    expect(await emailCode(f.admin, f.send, 'sam@sportpool.io', NOW)).toBe('too_soon')
    expect(f.generateLink).not.toHaveBeenCalled()
    expect(f.send).not.toHaveBeenCalled()
  })
  it('a minute later it does', async () => {
    const f = fake({ last: '2026-12-28T11:59:00Z' })
    expect(await emailCode(f.admin, f.send, 'sam@sportpool.io', NOW)).toBe('sent')
  })
  it('sends nothing for somebody off the list, or a code the page would refuse', async () => {
    for (const f of [fake({ listed: false }), fake({ code: '12345678' })]) {
      await expect(emailCode(f.admin, f.send, 'sam@sportpool.io', NOW)).rejects.toThrow()
      expect(f.send).not.toHaveBeenCalled()
    }
  })
  it('a refused email is an error, not a success', async () => {
    const f = fake()
    await expect(emailCode(f.admin, async () => ({ success: false }), 'sam@sportpool.io', NOW)).rejects.toThrow(/Resend/)
  })
})
