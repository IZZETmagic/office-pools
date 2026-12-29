import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/server', () => ({ createAdminClient: () => ({}) }))
vi.mock('../session', () => ({ createStaffClient: async () => ({}) }))

import { takeStep, type SignInDeps } from '../signIn'
import type { Staff } from '../gate'

const staff: Staff = { account_id: 'a1', name: 'Sam Field', email: 'sam@sportpool.io', role: 'support', active: true }
const account = { id: 'a1', email: 'sam@sportpool.io' }

function deps(over: Partial<SignInDeps> = {}): SignInDeps {
  return {
    isStaffEmail: vi.fn(async (e: string) => e === 'sam@sportpool.io'),
    sendCode: vi.fn(),
    checkEmailCode: vi.fn(async () => true),
    whoIsIt: vi.fn(async () => ({ account, staff })),
    authenticators: vi.fn(async () => [{ id: 'f1', verified: true }]),
    removeAuthenticator: vi.fn(async () => {}),
    addAuthenticator: vi.fn(async () => ({ id: 'new', qr: 'data:image/svg+xml;x', secret: 'KEY' })),
    checkAuthenticator: vi.fn(async () => true),
    signOut: vi.fn(async () => {}),
    record: vi.fn(async () => {}),
    ...over,
  }
}

describe('the email step', () => {
  it('sends a code to a member of staff', async () => {
    const d = deps()
    expect(await takeStep(d, { step: 'email', email: ' Sam@SportPool.io ' })).toEqual({ step: 'code' })
    expect(d.sendCode).toHaveBeenCalledWith('sam@sportpool.io')
  })

  it("answers the same for an address that isn't staff, and sends nothing", async () => {
    const d = deps()
    expect(await takeStep(d, { step: 'email', email: 'nobody@sportpool.io' })).toEqual({ step: 'code' })
    expect(d.sendCode).not.toHaveBeenCalled()
  })

  it('turns away any other kind of address without looking it up', async () => {
    const d = deps()
    for (const email of ['sam@gmail.com', 'sam@sportpool.io.example.com', '', undefined, 7]) {
      expect(await takeStep(d, { step: 'email', email })).toEqual({ step: 'email', error: 'work_email' })
    }
    expect(d.isStaffEmail).not.toHaveBeenCalled()
  })
})

describe('the email code', () => {
  const body = { step: 'code', email: 'sam@sportpool.io', code: '123456' }

  it('goes on to the authenticator', async () => {
    expect(await takeStep(deps(), body)).toEqual({ step: 'authenticator' })
  })

  it('a wrong code stays put', async () => {
    const d = deps({ checkEmailCode: vi.fn(async () => false) })
    expect(await takeStep(d, body)).toEqual({ step: 'code', error: 'wrong_code' })
    expect(d.whoIsIt).not.toHaveBeenCalled()
  })

  it("a code that isn't six digits is never tried", async () => {
    const d = deps()
    expect(await takeStep(d, { ...body, code: '12345' })).toEqual({ step: 'code', error: 'wrong_code' })
    expect(d.checkEmailCode).not.toHaveBeenCalled()
  })

  it("signs out an account that isn't on the staff list", async () => {
    for (const found of [{ account, staff: null }, { account, staff: { ...staff, active: false } }]) {
      const d = deps({ whoIsIt: vi.fn(async () => found) })
      expect(await takeStep(d, body)).toEqual({ step: 'email', error: 'not_staff' })
      expect(d.signOut).toHaveBeenCalled()
      expect(d.addAuthenticator).not.toHaveBeenCalled()
    }
  })

  it('sets up an authenticator the first time, clearing an abandoned one', async () => {
    const d = deps({ authenticators: vi.fn(async () => [{ id: 'old', verified: false }]) })
    expect(await takeStep(d, body)).toEqual({ step: 'enrol', qr: 'data:image/svg+xml;x', secret: 'KEY' })
    expect(d.removeAuthenticator).toHaveBeenCalledWith('old')
  })

  it('never offers a second authenticator to somebody who has one', async () => {
    const d = deps({ authenticators: vi.fn(async () => [{ id: 'x', verified: false }, { id: 'f1', verified: true }]) })
    expect(await takeStep(d, body)).toEqual({ step: 'authenticator' })
    expect(d.addAuthenticator).not.toHaveBeenCalled()
  })
})

describe('the authenticator code', () => {
  const body = { step: 'authenticator', code: '654321' }

  it('signs them in and records it', async () => {
    const d = deps()
    expect(await takeStep(d, body)).toEqual({ step: 'in' })
    expect(d.checkAuthenticator).toHaveBeenCalledWith('f1', '654321')
    expect(d.record).toHaveBeenCalledWith(staff)
  })

  it('a wrong one keeps them on the screen they were on', async () => {
    const wrong = { checkAuthenticator: vi.fn(async () => false) }
    expect(await takeStep(deps(wrong), body)).toEqual({ step: 'authenticator', error: 'wrong_code' })
    // Setting up: the page keeps the QR code it already has
    const first = deps({ ...wrong, authenticators: vi.fn(async () => [{ id: 'new', verified: false }]) })
    expect(await takeStep(first, body)).toEqual({ step: 'enrol', error: 'wrong_code' })
    expect(first.addAuthenticator).not.toHaveBeenCalled()
  })

  it('checks the verified one, not a leftover', async () => {
    const d = deps({ authenticators: vi.fn(async () => [{ id: 'left', verified: false }, { id: 'f1', verified: true }]) })
    await takeStep(d, body)
    expect(d.checkAuthenticator).toHaveBeenCalledWith('f1', '654321')
  })

  it('is refused once taken off the list', async () => {
    const d = deps({ whoIsIt: vi.fn(async () => ({ account, staff: { ...staff, active: false } })) })
    expect(await takeStep(d, body)).toEqual({ step: 'email', error: 'not_staff' })
    expect(d.checkAuthenticator).not.toHaveBeenCalled()
  })

  it("starts again when there's no sign-in to finish", async () => {
    const d = deps({ whoIsIt: vi.fn(async () => ({ account: null, staff: null })) })
    expect(await takeStep(d, body)).toEqual({ step: 'email' })
  })
})

describe('coming back', () => {
  it('asks a staff member for their authenticator, and a stranger for their email', async () => {
    expect(await takeStep(deps(), { step: 'start' })).toEqual({ step: 'authenticator' })
    expect(await takeStep(deps({ whoIsIt: vi.fn(async () => ({ account: null, staff: null })) }), { step: 'start' })).toEqual({ step: 'email' })
  })
  it('anything else starts at the beginning', async () => {
    for (const body of [null, {}, { step: 'in' }, 'x']) expect(await takeStep(deps(), body)).toEqual({ step: 'email' })
  })
})
