import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { newsPhonePeople } from '@/lib/push/news'
import { mergeLog, PAGE } from '../history'
import type { BroadcastData, SentMessage, SentPage, StaffBanner } from '../types'

type BannerRow = {
  id: string; title: string; body: string; link_label: string | null; link_path: string | null; tone: 'news' | 'problem'
  shows_from: string; shows_until: string; created_at: string; ended_at: string | null
}
type EmailRow = { id: string; title: string; created_at: string; recipient_count: number; broadcast_id: string | null; sent_at: string | null }
type PushRow = { id: string; title: string; created_at: string; recipient_count: number; phone_count: number | null; sent_at: string | null }

const toBanner = (b: BannerRow): StaffBanner => ({
  id: b.id, title: b.title, body: b.body, tone: b.tone, from: b.shows_from, until: b.shows_until,
  link: b.link_label && b.link_path ? { label: b.link_label, path: b.link_path } : null,
})

export async function readBroadcast(admin: SupabaseClient, now = new Date()): Promise<BroadcastData> {
  const at = now.toISOString()
  const [live, members, off, phones] = await Promise.all([
    admin.from('site_banners').select('*').is('ended_at', null).gt('shows_until', at).order('shows_from', { ascending: true }),
    admin.from('users').select('user_id', { count: 'exact', head: true }).not('email', 'is', null),
    admin.from('notification_preferences').select('user_id', { count: 'exact', head: true }).eq('category', 'NEWS').eq('channel', 'email').eq('enabled', false),
    newsPhonePeople(admin),
  ])
  for (const r of [live, members, off]) if (r.error) throw new Error(`broadcast: ${r.error.message}`)
  const banners = (live.data as BannerRow[]).map(toBanner)
  const isOn = (b: StaffBanner) => Date.parse(b.from) <= now.getTime()
  return {
    showing: banners.find(isOn) ?? null,
    next: banners.filter((b) => !isOn(b)),
    everyone: Math.max(0, (members.count ?? 0) - (off.count ?? 0)),
    members: members.count ?? 0,
    phones: phones.length,
  }
}

export async function readSent(admin: SupabaseClient, before: string | null, now = new Date()): Promise<SentPage> {
  let banners = admin.from('site_banners').select('*')
  let emails = admin.from('site_emails').select('id, title, created_at, recipient_count, broadcast_id, sent_at')
  let pushes = admin.from('site_pushes').select('id, title, created_at, recipient_count, phone_count, sent_at')
  if (before) {
    banners = banners.lt('created_at', before)
    emails = emails.lt('created_at', before)
    pushes = pushes.lt('created_at', before)
  }
  const [b, e, p] = await Promise.all([
    banners.order('created_at', { ascending: false }).limit(PAGE + 1),
    emails.order('created_at', { ascending: false }).limit(PAGE + 1),
    pushes.order('created_at', { ascending: false }).limit(PAGE + 1),
  ])
  if (b.error || e.error || p.error) throw new Error(`sent: ${(b.error ?? e.error ?? p.error)!.message}`)

  // Sent more than one way is one message: the same id and the same created_at in each table
  type All = { id: string; at: string; title: string; banner: BannerRow | null; email: EmailRow | null; push: PushRow | null }
  const byId = new Map<string, All>()
  const add = (x: { id: string; created_at: string; title: string }, way: Partial<All>) =>
    byId.set(x.id, { ...(byId.get(x.id) ?? { id: x.id, at: x.created_at, title: x.title, banner: null, email: null, push: null }), ...way })
  for (const x of e.data as EmailRow[]) add(x, { email: x })
  for (const x of p.data as PushRow[]) add(x, { push: x })
  for (const x of b.data as BannerRow[]) add(x, { banner: x })
  const { rows, next } = mergeLog([[...byId.values()]])

  // Booked, or called off before it showed: no banner reached anyone
  const reached = (x: BannerRow) => Date.parse(x.shows_from) <= (x.ended_at ? Date.parse(x.ended_at) : now.getTime())
  const shown = rows.flatMap((r) => (r.banner && reached(r.banner) ? [r.banner.id] : []))
  const mailed = rows.flatMap((r) => (r.email?.broadcast_id ? [r.email.broadcast_id] : []))
  const [reach, numbers] = await Promise.all([
    shown.length ? admin.rpc('staff_banner_reach', { p_ids: shown }) : { data: [], error: null },
    emailNumbers(mailed),
  ])
  if (reach.error) throw new Error(`reach: ${reach.error.message}`)
  const seenBy = new Map((reach.data as Array<{ banner_id: string; seen: number; closed: number }>).map((r) => [r.banner_id, r]))

  return {
    next,
    rows: rows.flatMap((r): SentMessage[] => {
      const banner = r.banner && reached(r.banner) ? r.banner : null
      if (!banner && !r.email && !r.push) return []
      const got = r.email?.broadcast_id ? numbers?.get(r.email.broadcast_id) : undefined
      return [{
        id: r.id, at: r.at, title: r.title, when: r.email || r.push ? r.at : banner!.shows_from,
        banner: banner && {
          showing: !banner.ended_at && Date.parse(banner.shows_until) > now.getTime(),
          seen: Number(seenBy.get(banner.id)?.seen ?? 0), closed: Number(seenBy.get(banner.id)?.closed ?? 0),
        },
        email: r.email && { sent: !!r.email.sent_at, to: r.email.recipient_count, delivered: got?.delivered ?? null, opened: got?.opened ?? null },
        push: r.push && { sent: !!r.push.sent_at, to: r.push.recipient_count, phones: r.push.phone_count },
      }]
    }),
  }
}

/** Delivered and opened, from Resend (up to 15 minutes old). Null when it doesn't answer: the list still shows. */
async function emailNumbers(ids: string[]): Promise<Map<string, { delivered: number; opened: number }> | null> {
  if (ids.length === 0 || !process.env.RESEND_API_KEY) return null
  try {
    const query = new URLSearchParams({ metrics: 'delivered,unique_opened', dimensions: 'broadcast', broadcast_id: ids.join(',') })
    const res = await fetch(`https://api.resend.com/emails/metrics?${query}`, {
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` }, cache: 'no-store', signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) throw new Error(`Resend answered ${res.status}`)
    const { data } = (await res.json()) as { data?: Array<{ broadcast_id: string; delivered: number; unique_opened: number }> }
    return new Map((data ?? []).map((r) => [r.broadcast_id, { delivered: r.delivered, opened: r.unique_opened }]))
  } catch (e) {
    console.error('[staff] email numbers:', e)
    return null
  }
}
