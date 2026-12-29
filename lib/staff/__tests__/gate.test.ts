import { describe, expect, it } from 'vitest'
import { checkStaff, STAFF_HOURS, type GateInput } from '../gate'

// Made-up people. Every refusal in the plan's step 1 "done when".
const NOW = Date.parse('2026-12-28T12:00:00Z')
const hoursAgo = (h: number) => Math.floor((NOW - h * 3600_000) / 1000)

const ok: GateInput = {
  account: { id: 'acc-1', email: 'alex@sportpool.io' },
  claims: { sub: 'acc-1', aal: 'aal2', amr: [{ method: 'totp', timestamp: hoursAgo(1) }, { method: 'otp', timestamp: hoursAgo(1) }] },
  staff: { account_id: 'acc-1', name: 'Alex Reed', email: 'alex@sportpool.io', role: 'support', active: true },
  now: NOW,
}

describe('checkStaff', () => {
  it('lets an active staff member in', () => {
    expect(checkStaff(ok)).toBeNull()
  })

  it('refuses someone signed out', () => {
    expect(checkStaff({ ...ok, account: null, claims: null, staff: null })).toBe('signed_out')
  })

  it('refuses a player', () => {
    expect(checkStaff({ ...ok, account: { id: 'p', email: 'dana@example.com' }, claims: { ...ok.claims!, sub: 'p' }, staff: null })).toBe('not_staff')
  })

  it('refuses someone switched off', () => {
    expect(checkStaff({ ...ok, staff: { ...ok.staff!, active: false } })).toBe('not_staff')
  })

  it('refuses a sign-in without the authenticator code', () => {
    expect(checkStaff({ ...ok, claims: { ...ok.claims!, aal: 'aal1', amr: [{ method: 'otp', timestamp: hoursAgo(0) }] } })).toBe('needs_code')
    // aal2 with no authenticator time on it isn't enough either
    expect(checkStaff({ ...ok, claims: { ...ok.claims!, amr: [] } })).toBe('needs_code')
    expect(checkStaff({ ...ok, claims: { ...ok.claims!, amr: undefined } })).toBe('needs_code')
  })

  it('lasts 12 hours from the authenticator code, however recent the email code', () => {
    expect(STAFF_HOURS).toBe(12)
    const at = (h: number) => checkStaff({ ...ok, claims: { ...ok.claims!, amr: [{ method: 'otp', timestamp: hoursAgo(0) }, { method: 'totp', timestamp: hoursAgo(h) }] } })
    expect(at(11.9)).toBeNull()
    expect(at(12.1)).toBe('needs_code')
  })

  it('counts the newest authenticator code when there are two', () => {
    expect(checkStaff({ ...ok, claims: { ...ok.claims!, amr: [{ method: 'totp', timestamp: hoursAgo(20) }, { method: 'totp', timestamp: hoursAgo(1) }] } })).toBeNull()
  })

  it('refuses a changed address, and any address that is not @sportpool.io', () => {
    expect(checkStaff({ ...ok, account: { id: 'acc-1', email: 'alex.new@sportpool.io' } })).toBe('not_staff')
    expect(checkStaff({ ...ok, account: { id: 'acc-1', email: null } })).toBe('not_staff')
    const outside = 'alex@sportpool.io.example.com'
    expect(checkStaff({ ...ok, account: { id: 'acc-1', email: outside }, staff: { ...ok.staff!, email: outside } })).toBe('not_staff')
  })

  it('reads the address whatever its capitals', () => {
    expect(checkStaff({ ...ok, account: { id: 'acc-1', email: 'Alex@SportPool.io' } })).toBeNull()
  })

  it("refuses a staff row or a token that is somebody else's", () => {
    expect(checkStaff({ ...ok, staff: { ...ok.staff!, account_id: 'acc-2' } })).toBe('not_staff')
    expect(checkStaff({ ...ok, claims: { ...ok.claims!, sub: 'acc-2' } })).toBe('signed_out')
  })

  it('refuses Support on a super admin call, and only there', () => {
    expect(checkStaff({ ...ok, role: 'super_admin' })).toBe('role')
    expect(checkStaff({ ...ok, role: 'support' })).toBeNull()
    expect(checkStaff({ ...ok, role: 'super_admin', staff: { ...ok.staff!, role: 'super_admin' } })).toBeNull()
  })
})
