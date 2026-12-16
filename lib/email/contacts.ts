import { getResendClient } from './resend'

/**
 * Make sure a member is a Resend contact in the "General" segment — the list a Broadcast goes
 * to (RESEND_AUDIENCE_ID; Resend turned audiences into segments, keeping the ids).
 *
 * Contacts are global in Resend now, and the audience calls this used are deprecated (N4,
 * 2026-10-07). So: create the contact already in the segment; if it exists, add it to the
 * segment instead. Idempotent — a member already there makes both a harmless no-op.
 */
export async function syncContactToResend(params: {
  email: string
  firstName?: string
  lastName?: string
}) {
  const resend = getResendClient()
  const segmentId = process.env.RESEND_AUDIENCE_ID
  if (!segmentId) {
    console.error('[Resend] Missing RESEND_AUDIENCE_ID (the General segment)')
    return
  }

  try {
    const { error } = await resend.contacts.create({
      email: params.email,
      firstName: params.firstName || undefined,
      lastName: params.lastName || undefined,
      segments: [{ id: segmentId }],
    })
    if (!error) return
    // Most often the contact already exists — then it is the segment membership that matters.
    const added = await resend.contacts.segments.add({ email: params.email, segmentId })
    if (added.error && !/already/i.test(added.error.message)) {
      console.error('[Resend] Contact not added to General:', added.error.message)
    }
  } catch (err) {
    console.error('[Resend] Failed to sync contact:', err)
  }
}

/**
 * Delete a member's contact from Resend, for a deleted account.
 *
 * ⚠ THE WHOLE CONTACT, NOT ONE SEGMENT. Contacts are global in Resend now (see the note on
 * `syncContactToResend`), so `contacts.remove({ email })` with no `audienceId` is
 * `DELETE /contacts/{email}`: the address leaves General and every topic at once, and the
 * next Broadcast cannot reach it. The old version passed the deprecated `audienceId`, and
 * nothing called it — so every deleted account stayed on the broadcast list (second full
 * review, R11-02).
 *
 * The address is sent exactly as given: Resend keys a contact by the address it was created
 * with, and every sync here creates it from `users.email` as stored.
 *
 * Never throws. Returns the error message instead, so the caller decides; an address Resend
 * has never seen is not an error — there is nothing to remove.
 */
export async function removeContactFromResend(email: string): Promise<{ removed: boolean; error: string | null }> {
  const address = email.trim()
  if (!address) return { removed: false, error: null }

  try {
    const resend = getResendClient()
    const { data, error } = await resend.contacts.remove({ email: address })
    if (error) {
      if (error.name === 'not_found' || /not\s*found/i.test(error.message)) return { removed: false, error: null }
      return { removed: false, error: error.message }
    }
    return { removed: data?.deleted ?? true, error: null }
  } catch (err) {
    return { removed: false, error: err instanceof Error ? err.message : String(err) }
  }
}
