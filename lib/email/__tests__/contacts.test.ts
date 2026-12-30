// syncContactToResend (lib/email/contacts.ts), N4. Pinned: a new member is created as a contact and
// THEN added to the General segment, the list a Broadcast goes to (both at once is refused live, 30 Dec
// 2026); an existing contact is only added; and nothing here throws into the request that called it.
//
// removeContactFromResend, second full review R11-02. Pinned: it deletes the WHOLE contact by
// email (no deprecated audienceId), an address Resend never saw is not an error, and a failure
// comes back as a message rather than a throw — account deletion must never be blocked by it.

import { beforeEach, describe, expect, it, vi } from 'vitest'

const resend = vi.hoisted(() => ({ get: vi.fn(), create: vi.fn(), add: vi.fn(), remove: vi.fn() }))
vi.mock('../resend', () => ({ getResendClient: () => ({ contacts: { get: resend.get, create: resend.create, remove: resend.remove, segments: { add: resend.add } } }) }))

import { removeContactFromResend, syncContactToResend } from '../contacts'

beforeEach(() => {
  resend.get.mockReset()
  resend.create.mockReset()
  resend.add.mockReset()
  resend.remove.mockReset()
  vi.stubEnv('RESEND_AUDIENCE_ID', 'seg-general')
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('syncContactToResend', () => {
  const nobody = { data: null, error: { name: 'not_found', message: 'Contact not found' } }
  const fine = { data: { id: 'c1' }, error: null }
  // As the live one answers
  const refusesLists = async (p: object) => ('segments' in p || 'topics' in p ? { data: null, error: { name: 'validation_error', message: 'The `id` must be a valid UUID.' } } : fine)

  it('a new member: created, then added to General', async () => {
    resend.get.mockResolvedValue(nobody)
    resend.create.mockImplementation(refusesLists)
    resend.add.mockResolvedValue(fine)
    await syncContactToResend({ email: 'mia@example.com', firstName: 'Mia' })
    expect(resend.create).toHaveBeenCalledWith({ email: 'mia@example.com', firstName: 'Mia', lastName: undefined })
    expect(resend.add).toHaveBeenCalledWith({ email: 'mia@example.com', segmentId: 'seg-general' })
    expect(resend.create.mock.invocationCallOrder[0]).toBeLessThan(resend.add.mock.invocationCallOrder[0])
    expect(console.error).not.toHaveBeenCalled()
  })

  it('an existing contact is only added, so an unsubscribe can’t be undone', async () => {
    resend.get.mockResolvedValue({ data: { id: 'c1', unsubscribed: true }, error: null })
    resend.add.mockResolvedValue(fine)
    await syncContactToResend({ email: 'mia@example.com' })
    expect(resend.create).not.toHaveBeenCalled()
    expect(resend.add).toHaveBeenCalledOnce()
  })

  it('made by another request a moment ago: still added', async () => {
    resend.get.mockResolvedValue(nobody)
    resend.create.mockResolvedValue({ data: null, error: { name: 'validation_error', message: 'Contact already exists' } })
    resend.add.mockResolvedValue(fine)
    await syncContactToResend({ email: 'mia@example.com' })
    expect(resend.add).toHaveBeenCalledOnce()
  })

  it('couldn’t tell whether it exists: creates nothing', async () => {
    resend.get.mockResolvedValue({ data: null, error: { name: 'rate_limit_exceeded', message: 'Too many requests' } })
    await syncContactToResend({ email: 'mia@example.com' })
    expect([resend.create.mock.calls.length, resend.add.mock.calls.length]).toEqual([0, 0])
  })

  it('never throws into its caller', async () => {
    resend.get.mockRejectedValue(new Error('network down'))
    await expect(syncContactToResend({ email: 'mia@example.com' })).resolves.toBeUndefined()
  })
})

describe('removeContactFromResend', () => {
  it('deletes the whole contact by email, with no audienceId', async () => {
    resend.remove.mockResolvedValue({ data: { object: 'contact', deleted: true, contact: 'c1' }, error: null })
    await expect(removeContactFromResend('  mia@example.com ')).resolves.toEqual({ removed: true, error: null })
    expect(resend.remove).toHaveBeenCalledWith({ email: 'mia@example.com' })
  })

  it('sends the address as stored — no lower-casing, a + kept', async () => {
    resend.remove.mockResolvedValue({ data: { object: 'contact', deleted: true, contact: 'c2' }, error: null })
    await removeContactFromResend('Mia.Lee+pools@Example.com')
    expect(resend.remove).toHaveBeenCalledWith({ email: 'Mia.Lee+pools@Example.com' })
  })

  it('an address Resend never saw is not an error', async () => {
    resend.remove.mockResolvedValue({ data: null, error: { name: 'not_found', message: 'Contact not found' } })
    await expect(removeContactFromResend('gone@example.com')).resolves.toEqual({ removed: false, error: null })
  })

  it('a Resend error comes back as a message', async () => {
    resend.remove.mockResolvedValue({ data: null, error: { name: 'rate_limit_exceeded', message: 'Too many requests' } })
    await expect(removeContactFromResend('mia@example.com')).resolves.toEqual({ removed: false, error: 'Too many requests' })
  })

  it('never throws into its caller', async () => {
    resend.remove.mockRejectedValue(new Error('network down'))
    await expect(removeContactFromResend('mia@example.com')).resolves.toEqual({ removed: false, error: 'network down' })
  })

  it('an empty address calls nothing', async () => {
    await expect(removeContactFromResend('   ')).resolves.toEqual({ removed: false, error: null })
    expect(resend.remove).not.toHaveBeenCalled()
  })
})
