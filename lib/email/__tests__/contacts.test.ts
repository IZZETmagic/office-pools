// syncContactToResend (lib/email/contacts.ts), N4. Pinned: a new member is created as a contact
// already in the General segment — the list a Broadcast goes to; an existing contact is added to
// that segment instead; and nothing here throws into the request that called it.
//
// removeContactFromResend, second full review R11-02. Pinned: it deletes the WHOLE contact by
// email (no deprecated audienceId), an address Resend never saw is not an error, and a failure
// comes back as a message rather than a throw — account deletion must never be blocked by it.

import { beforeEach, describe, expect, it, vi } from 'vitest'

const resend = vi.hoisted(() => ({ create: vi.fn(), add: vi.fn(), remove: vi.fn() }))
vi.mock('../resend', () => ({ getResendClient: () => ({ contacts: { create: resend.create, remove: resend.remove, segments: { add: resend.add } } }) }))

import { removeContactFromResend, syncContactToResend } from '../contacts'

beforeEach(() => {
  resend.create.mockReset()
  resend.add.mockReset()
  resend.remove.mockReset()
  vi.stubEnv('RESEND_AUDIENCE_ID', 'seg-general')
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('syncContactToResend', () => {
  it('creates a new contact already in General', async () => {
    resend.create.mockResolvedValue({ data: { id: 'c1' }, error: null })
    await syncContactToResend({ email: 'mia@example.com', firstName: 'Mia' })
    expect(resend.create).toHaveBeenCalledWith(expect.objectContaining({ email: 'mia@example.com', segments: [{ id: 'seg-general' }] }))
    expect(resend.add).not.toHaveBeenCalled()
  })

  it('an existing contact is added to General instead', async () => {
    resend.create.mockResolvedValue({ data: null, error: { name: 'validation_error', message: 'Contact already exists' } })
    resend.add.mockResolvedValue({ data: { id: 'seg-general' }, error: null })
    await syncContactToResend({ email: 'mia@example.com' })
    expect(resend.add).toHaveBeenCalledWith({ email: 'mia@example.com', segmentId: 'seg-general' })
  })

  it('never throws into its caller', async () => {
    resend.create.mockRejectedValue(new Error('network down'))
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
