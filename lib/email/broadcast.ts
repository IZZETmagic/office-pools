import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/server'
import { fetchAllRows } from '@/lib/supabase/paginate'
import { getResendClient } from './resend'
import { querySegment } from './segments'
import { TOPICS } from './topics'

// =============================================================
// One email to everyone, through Resend Broadcasts
// =============================================================
// Used by /staff's Broadcast.
//
// ⚠ EVERYONE ONLY (Ryan, 2026-10-07). It goes to Resend's fixed General segment (RESEND_AUDIENCE_ID).
// The old way cleared and refilled one shared list per send, so two sends at once could overwrite each
// other's recipients; a list each isn't possible, as Resend adds contacts at about two a second.
//
// ⚠ NEWS CARRIES THE NEWS TOPIC (179), so Resend skips whoever switched it off, and it is refused while
// that topic isn't set up. AN IMPORTANT NOTICE (180: Terms, privacy, accounts) carries none and leaves
// nobody out for that switch. Either way, unsubscribing from all our email stops it.
//
// ⚠ Neither function checks for a repeat. The caller spends a one-time key BEFORE sendToEveryone.
// =============================================================

/** Why it can't go, or null. Asked before a key is spent. */
export function cantSend(isNews: boolean): string | null {
  if (!process.env.RESEND_AUDIENCE_ID) return 'RESEND_AUDIENCE_ID (the General segment) is not configured'
  if (isNews && !TOPICS.NEWS) return 'The News from SportPool topic is not set up (RESEND_TOPIC_NEWS), so a broadcast would ignore members\' News switch. Nothing was sent.'
  return null
}

/** Every member with an email, less whoever switched News off, for News. */
export async function everyoneWithEmail(db: SupabaseClient, isNews: boolean): Promise<string[]> {
  const [users, newsOff] = await Promise.all([querySegment(db, 'all'), isNews ? newsSwitchedOff() : new Set<string>()])
  return users.filter((u) => u.email && !newsOff.has(u.user_id)).map((u) => u.email)
}

/**
 * Members who switched News from SportPool off. Read with the admin client — a member's
 * preferences are theirs alone under RLS — and paged, because the list can pass PostgREST's
 * 1,000-row cap.
 */
async function newsSwitchedOff(): Promise<Set<string>> {
  const admin = createAdminClient()
  const rows = await fetchAllRows<{ user_id: string }>((from, to) =>
    admin.from('notification_preferences').select('user_id')
      .eq('category', 'NEWS').eq('channel', 'email').eq('enabled', false)
      .order('user_id').range(from, to),
  )
  return new Set(rows.map((r) => r.user_id))
}

export type BroadcastResult =
  | { ok: true; id: string }
  /** `create`: nothing can have gone. `send`: it was made, and Resend didn't confirm it going. */
  | { ok: false; step: 'create'; error: unknown }
  | { ok: false; step: 'send'; id: string; error: unknown }

export async function sendToEveryone(m: { name: string; subject: string; html: string; isNews: boolean }): Promise<BroadcastResult> {
  const resend = getResendClient()
  const { data, error } = await resend.broadcasts.create({
    name: m.name,
    segmentId: process.env.RESEND_AUDIENCE_ID!,
    // The News topic makes Resend skip whoever switched News off; a policy update carries none.
    ...(m.isNews ? { topicId: TOPICS.NEWS } : {}),
    from: process.env.RESEND_FROM_EMAIL || 'SportPool <notifications@sportpool.io>',
    subject: m.subject,
    html: m.html,
  })
  if (error || !data?.id) return { ok: false, step: 'create', error }
  const sent = await resend.broadcasts.send(data.id)
  return sent.error ? { ok: false, step: 'send', id: data.id, error: sent.error } : { ok: true, id: data.id }
}
