import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAllRows } from '@/lib/supabase/paginate'
import { sendPushToUsers } from './apns'

// =============================================================
// News from SportPool, as a phone notification (migration 230)
// =============================================================
// Only members who switched News on in the app, and have a phone to send it to. The transport asks
// the switch again as it sends.
//
// ⚠ Doesn't check for a repeat. The caller spends a one-time key first.
// =============================================================

/** At once. Each member costs a few reads and a call to Apple or Expo, whose limit is 600 a second. */
const BATCH = 50

export async function newsPhonePeople(admin: SupabaseClient): Promise<string[]> {
  const [on, phones] = await Promise.all([
    fetchAllRows<{ user_id: string }>((from, to) =>
      admin.from('push_notification_preferences').select('user_id').eq('news', true).order('user_id').range(from, to), 'news switches'),
    fetchAllRows<{ user_id: string }>((from, to) =>
      admin.from('push_tokens').select('user_id').order('id').range(from, to), 'phones'),
  ])
  const withPhone = new Set(phones.map((p) => p.user_id))
  return on.map((r) => r.user_id).filter((id) => withPhone.has(id))
}

/** `sent` of `total` phones took it. `finished: false`: it stopped part-way. */
export async function pushNews(people: string[], m: { title: string; body: string; path: string | null }): Promise<{ sent: number; total: number; finished: boolean }> {
  const payload = { title: m.title, body: m.body, data: { type: 'news', ...(m.path && { path: m.path }) } }
  let sent = 0
  let total = 0
  for (let i = 0; i < people.length; i += BATCH) {
    try {
      const got = await sendPushToUsers(people.slice(i, i + BATCH), payload, 'sportpool_news_push')
      sent += got.sent
      total += got.total
    } catch (e) {
      console.error('[news push] stopped part-way:', e)
      return { sent, total, finished: false }
    }
  }
  return { sent, total, finished: true }
}
