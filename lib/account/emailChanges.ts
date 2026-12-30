import type { SupabaseClient } from '@supabase/supabase-js'
import { removeContactFromResend } from '@/lib/email/contacts'
import { emailPreferencesFrom, topicIdToKey, type PreferenceRow } from '@/lib/email/preferences'
import { getResendClient } from '@/lib/email/resend'
import { TOPICS, TOPIC_KEYS } from '@/lib/email/topics'
import { reportServerError } from '@/lib/errors/report'

// =============================================================
// Changing your email changes it everywhere (236)
// =============================================================
// The address somebody signs in with is the real one, and their profile follows it. Supabase changes it
// once the link in its email is opened; nothing tells us, so a job looks (/api/cron/league-outbox).
//
// ⚠ THE ORDER MATTERS. Resend keeps unsubscribes against the ADDRESS, and an address it doesn't know
//   gets everything. So the new address has the member's choices BEFORE any notice can go to it.
// ⚠ NEVER TURNS AN EMAIL ON. A choice is only ever carried over as "off".
// ⚠ SENDS NOTHING. Every step can run twice; one that fails is tried again next time.
// =============================================================

export type EmailChange = {
  user_id: string
  username: string
  full_name: string | null
  old_email: string
  new_email: string
  /** Another profile has the new address: left alone, and shown in System health. */
  taken: boolean
}

export async function readEmailChanges(admin: SupabaseClient): Promise<EmailChange[]> {
  const { data, error } = await admin.rpc('member_email_changes')
  if (error) throw new Error(`email changes: ${error.message}`)
  return (data ?? []) as EmailChange[]
}

type Answer<T> = { data: T | null; error: { name: string; message: string } | null }
// Resend takes ten calls a second from all of SportPool, and notices are going out at the same time
const PAUSE_MS = 200
async function ask<T>(step: string, call: () => Promise<Answer<T>>): Promise<T | null> {
  await new Promise((done) => setTimeout(done, PAUSE_MS))
  const { data, error } = await call()
  if (error?.name === 'not_found') return null
  if (error) throw new Error(`${step}: ${error.message}`)
  if (!data) throw new Error(`${step}: no answer`)
  return data
}

/** What an address has turned off, or null if it isn't on the list. */
async function readContact(email: string) {
  const { contacts } = getResendClient()
  const contact = await ask('read contact', () => contacts.get({ email }))
  if (!contact) return null
  const topics = await ask('read topics', () => contacts.topics.list({ email, limit: 100 }))
  if (!topics) throw new Error('read topics: not found')
  return { unsubscribed: contact.unsubscribed, off: topics.data.filter((t) => t.subscription === 'opt_out').map((t) => t.id) }
}

/** Puts the new address on the mailing list with everything the member has turned off, still off. */
async function carryChoices(admin: SupabaseClient, c: EmailChange): Promise<void> {
  const segmentId = process.env.RESEND_AUDIENCE_ID?.trim()
  if (!segmentId) throw new Error('RESEND_AUDIENCE_ID is not set')

  const { data: rows, error } = await admin.from('notification_preferences').select('category, channel, enabled').eq('user_id', c.user_id).eq('channel', 'email')
  if (error) throw new Error(`read preferences: ${error.message}`)
  const wants = emailPreferencesFrom((rows ?? []) as PreferenceRow[])

  const before = await readContact(c.old_email)
  const already = await readContact(c.new_email)

  const off = new Set([...(before?.off ?? []), ...(already?.off ?? [])])
  for (const key of TOPIC_KEYS) {
    if (wants[key]) continue
    if (!TOPICS[key]) throw new Error(`topic ${key} is not set`)
    off.add(TOPICS[key])
  }
  const topics = [...off].map((id) => ({ id, subscription: 'opt_out' as const }))
  const unsubscribed = !!before?.unsubscribed || !!already?.unsubscribed

  const { contacts } = getResendClient()
  const email = c.new_email
  // ⚠ One thing at a time, the list last. Live, adding a new address together with its list was refused
  //   ("The `id` must be a valid UUID", 30 Dec 2026); these calls work. A broadcast only goes to the list,
  //   and notices still go to the old address, so nothing can reach this one before its choices are on it.
  if (!already) {
    const [firstName, ...rest] = (c.full_name ?? '').trim().split(/\s+/)
    await must('add contact', () => contacts.create({ email, firstName: firstName || c.username, lastName: rest.join(' ') || undefined, unsubscribed }))
  } else if (unsubscribed && !already.unsubscribed) {
    await must('unsubscribe', () => contacts.update({ email, unsubscribed: true }))
  }
  if (topics.length) await must('set topics', () => contacts.topics.update({ email, topics }))
  await must<unknown>('add to list', async () => {
    const added = await contacts.segments.add({ email, segmentId })
    return added.error && /already/i.test(added.error.message) ? { data: true, error: null } : added
  })
  // Read back: a profile never moves to an address that would get what its owner turned off
  const now = await readContact(email)
  if (!now || (unsubscribed && !now.unsubscribed) || topics.some((t) => !now.off.includes(t.id))) throw new Error('choices were not carried over')

  // The switches on their profile say the same as Resend
  const names = topicIdToKey()
  const missing = [...off].map((id) => names.get(id)).filter((key) => key !== undefined && wants[key])
  if (missing.length) {
    const { error: wrong } = await admin.from('notification_preferences').upsert(
      missing.map((category) => ({ user_id: c.user_id, category, channel: 'email', enabled: false, updated_at: new Date().toISOString() })),
      { onConflict: 'user_id,category,channel' },
    )
    if (wrong) throw new Error(`save preferences: ${wrong.message}`)
  }
}

async function must<T>(step: string, call: () => Promise<Answer<T>>): Promise<void> {
  if (!(await ask(step, call))) throw new Error(`${step}: not found`)
}

/** Takes addresses nobody uses any more off the mailing list. */
async function dropOldAddresses(admin: SupabaseClient, until: number): Promise<void> {
  const { data, error } = await admin.from('old_member_emails').select('email').order('since').limit(50)
  if (error) throw new Error(`old addresses: ${error.message}`)
  for (const { email } of (data ?? []) as Array<{ email: string }>) {
    if (Date.now() > until) return
    try {
      // Somebody else may have signed up with it since
      const { data: owner, error: unread } = await admin.from('users').select('user_id').eq('email', email).maybeSingle()
      if (unread) throw new Error(`find owner: ${unread.message}`)
      if (!owner) {
        await new Promise((done) => setTimeout(done, PAUSE_MS))
        const removed = await removeContactFromResend(email)
        if (removed.error) throw new Error(`remove contact: ${removed.error}`)
      }
      const { error: kept } = await admin.from('old_member_emails').delete().eq('email', email)
      if (kept) throw new Error(`forget address: ${kept.message}`)
    } catch (e) {
      await failed(e)
    }
  }
}

async function failed(e: unknown): Promise<void> {
  console.error('[email-changes]', e instanceof Error ? e.message : e)
  await reportServerError('Email changes', e)
}

/** Never throws: it shares a job with the matchweek notices. What isn't reached in time waits for the next run. */
export async function followEmailChanges(admin: SupabaseClient, budgetMs = 15_000): Promise<{ moved: number }> {
  const until = Date.now() + budgetMs
  let moved = 0
  try {
    // First, so accounts that keep failing can't use up its time
    await dropOldAddresses(admin, until)
    for (const c of await readEmailChanges(admin)) {
      if (c.taken) continue
      if (Date.now() > until) break
      try {
        await carryChoices(admin, c)
        const { data, error } = await admin.rpc('follow_member_email', { p_user: c.user_id, p_old: c.old_email, p_new: c.new_email })
        if (error) throw new Error(`move profile: ${error.message}`)
        if (data === true) moved++
      } catch (e) {
        await failed(e)
      }
    }
    await dropOldAddresses(admin, until)
  } catch (e) {
    await failed(e)
  }
  return { moved }
}
