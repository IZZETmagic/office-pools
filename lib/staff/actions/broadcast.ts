import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { BODY_MAX, LABEL_MAX, sitePage, TITLE_MAX } from '@/lib/banner/page'
import { isPublicProduction } from '@/lib/devHarnessGate'
import { cantSend, everyoneWithEmail, sendToEveryone } from '@/lib/email/broadcast'
import { broadcastEmail } from '@/lib/email/broadcastEmail'
import { getResendClient } from '@/lib/email/resend'
import { NotFound, Stop } from '../route'
import type { Message } from '../types'
import { act, idIn, whyFrom, words, type Asked, type By, type Done } from './run'

// =============================================================
// Broadcast: a banner at the top of Home, an email to everyone, or both
// =============================================================
// ⚠ EVERYONE, OR NOBODY (Ryan, 2026-10-07 and 2026-12-28). There is no smaller group to choose.
//
// ⚠ AN EMAIL GOES ONCE. Its id comes from the page and is written to site_emails before Resend is
// asked, so pressing twice, or again after a lost connection, is refused. The id is only given back
// when the email certainly didn't go.
//
// The email goes first: if it can't, nothing has happened, and the message can be sent again.
// =============================================================

type Who = Omit<By, 'why'>
const ALREADY = 'This has already been sent.'

function messageFrom(asked: Asked): Message {
  const text = (field: string, max: number, missing: string) => {
    const said = words({ [field]: String(asked[field] ?? '').replace(/\s+/g, ' ') }, field, max, missing)
    // Resend would read {{…}} as something to fill in
    if (/\{\{|\}\}/.test(said)) throw new Stop('Leave out {{ and }}.')
    return said
  }
  const title = text('title', TITLE_MAX, 'Add a title.')
  const body = text('body', BODY_MAX, 'Add a message.')
  const label = String(asked.label ?? '').trim()
  const page = String(asked.page ?? '').trim()
  if (!label && !page) return { title, body, link: null }
  if (!label) throw new Stop('Add words for the button.')
  if (!page) throw new Stop('Add the page the button opens.')
  const path = sitePage(page)
  if (!path) throw new Stop('The button can only open a SportPool page.')
  return { title, body, link: { label: text('label', LABEL_MAX, 'Add words for the button.'), path } }
}

function toneFrom(asked: Asked): 'news' | 'problem' {
  if (asked.tone !== 'news' && asked.tone !== 'problem') throw new Stop('Choose News or Problem.')
  return asked.tone
}
function timeFrom(asked: Asked, field: string): Date {
  const at = new Date(typeof asked[field] === 'string' ? (asked[field] as string) : NaN)
  if (Number.isNaN(at.getTime())) throw new Stop('Choose a time.')
  return at
}

export async function sendBroadcast({ admin, staff }: Who, asked: Asked): Promise<Done> {
  const id = idIn(asked, 'id', 'Start a new message.')
  const banner = asked.banner === true
  const email = asked.email === true
  if (!banner && !email) throw new Stop('Choose Banner, Email or both.')
  if (asked.to !== undefined && asked.to !== 'everyone') throw new Stop('A broadcast goes to everyone.')
  const m = messageFrom(asked)

  const now = new Date()
  let show: { tone: 'news' | 'problem'; from: Date | null; until: Date } | null = null
  if (banner) {
    // No "from" is now
    const from = asked.from == null ? null : timeFrom(asked, 'from')
    show = { tone: toneFrom(asked), from, until: timeFrom(asked, 'until') }
    if (show.until <= now) throw new Stop('“Until” has already passed.')
    if (from && show.until <= from) throw new Stop('“Until” is before it starts.')
  }

  let to = 0
  if (email) {
    if (asked.confirm !== 'SEND') throw new Stop('Type SEND to confirm.')
    if (!isPublicProduction()) throw new Stop('Emails only go from the live website.')
    const blocked = cantSend(true)
    if (blocked) throw new Stop(blocked)
    to = (await everyoneWithEmail(admin, true)).length
    if (to === 0) throw new Stop('There’s nobody to send to.')
  }
  // Asked before the log, so a second press doesn't read as a second broadcast
  for (const table of [email && 'site_emails', banner && 'site_banners']) {
    if (!table) continue
    const { data, error } = await admin.from(table).select('id').eq('id', id).maybeSingle()
    if (error) throw new Error(`${table}: ${error.message}`)
    if (data) throw new Stop(ALREADY, 409)
  }

  const as = [email && 'email', banner && 'banner'].filter(Boolean).join(' and ')
  return act(admin, { staff, kind: 'broadcast', summary: `Sent a broadcast by ${as}: “${m.title}”` }, async () => {
    if (email) await emailEveryone(admin, { id, at: now, by: staff.account_id, m, to })
    if (!show) return { done: 'Email sent' }
    const { error } = await admin.rpc('staff_put_banner', {
      p_id: id, p_staff: staff.account_id, p_title: m.title, p_body: m.body, p_link_label: m.link?.label ?? null, p_link_path: m.link?.path ?? null,
      p_tone: show.tone, p_from: show.from?.toISOString() ?? null, p_until: show.until.toISOString(), p_at: now.toISOString(),
    })
    if (error) {
      if (!email && error.code === '23505') throw new Stop(ALREADY, 409)
      if (!email) throw new Error(`banner: ${error.message}`)
      console.error('[staff] email sent, banner not:', error.message)
      return { done: 'Email sent', but: 'The banner didn’t go up.' }
    }
    const booked = show.from !== null && show.from > now
    return { done: email ? 'Email sent and banner ready' : booked ? 'Banner booked' : 'The banner is up' }
  })
}

async function emailEveryone(admin: SupabaseClient, e: { id: string; at: Date; by: string; m: Message; to: number }): Promise<void> {
  const { error } = await admin.from('site_emails').insert({
    id: e.id, title: e.m.title, body: e.m.body, link_label: e.m.link?.label ?? null, link_path: e.m.link?.path ?? null,
    created_at: e.at.toISOString(), created_by: e.by, recipient_count: e.to,
  })
  if (error?.code === '23505') throw new Stop(ALREADY, 409)
  if (error) throw new Error(`site email: ${error.message}`)

  const result = await sendToEveryone({ name: `${e.m.title} [Everyone]`, subject: e.m.title, html: broadcastEmail(e.m), isNews: true })
  if (!result.ok) console.error(`[staff] email ${result.step}:`, result.error)
  const went = result.ok ? 'yes' : result.step === 'create' ? 'no' : await didItGo(result.id, result.error)
  if (went === 'no') {
    const back = await admin.from('site_emails').delete().eq('id', e.id)
    if (back.error) console.error('[staff] could not give the key back:', back.error.message)
    throw new Stop('The email didn’t go. Nothing was sent.', 502)
  }
  const id = result.ok ? result.id : result.step === 'send' ? result.id : null
  const saved = await admin.from('site_emails').update({ broadcast_id: id, sent_at: went === 'yes' ? new Date().toISOString() : null }).eq('id', e.id)
  if (saved.error) console.error('[staff] email sent, not recorded:', saved.error.message)
  if (went === 'unknown') throw new Stop('We can’t tell if the email went. Check Resend before you send it again.', 502)
}

/** Resend made the email but didn't confirm sending it. */
async function didItGo(id: string, error: unknown): Promise<'yes' | 'no' | 'unknown'> {
  const status = (error as { statusCode?: number | null } | null)?.statusCode ?? 0
  if (status >= 400 && status < 500) return 'no'
  const now = await getResendClient().broadcasts.get(id).catch(() => null)
  return ['queued', 'sending', 'sent'].includes(String(now?.data?.status)) ? 'yes' : 'unknown'
}

type Live = { title: string; shows_from: string; shows_until: string; ended_at: string | null }
async function liveBanner(admin: SupabaseClient, id: string): Promise<Live> {
  const { data, error } = await admin.from('site_banners').select('title, shows_from, shows_until, ended_at').eq('id', id).maybeSingle()
  if (error) throw new Error(`banner: ${error.message}`)
  if (!data) throw new NotFound()
  if (data.ended_at || Date.parse(data.shows_until) <= Date.now()) throw new Stop('This banner has already finished.', 409)
  return data as Live
}

/** Whoever closed it doesn't see it again. */
export async function changeBanner({ admin, staff }: Who, id: string, asked: Asked): Promise<Done> {
  const b = await liveBanner(admin, id)
  const m = messageFrom(asked)
  const tone = toneFrom(asked)
  const until = timeFrom(asked, 'until')
  if (until.getTime() <= Math.max(Date.now(), Date.parse(b.shows_from))) throw new Stop('“Until” is too early.')
  return act(admin, { staff, kind: 'change_banner', summary: `Changed the banner “${b.title}”` }, async () => {
    const { data, error } = await admin.from('site_banners')
      .update({ title: m.title, body: m.body, link_label: m.link?.label ?? null, link_path: m.link?.path ?? null, tone, shows_until: until.toISOString() })
      .eq('id', id).is('ended_at', null).select('id')
    if (error?.code === '23P01') throw new Stop('Another banner starts before then.', 409)
    if (error) throw new Error(`banner: ${error.message}`)
    if (data.length === 0) throw new Stop('This banner has already finished.', 409)
    return { done: 'Banner changed' }
  })
}

export async function takeDown({ admin, staff }: Who, id: string, asked: Asked): Promise<Done> {
  const why = whyFrom(asked)
  const b = await liveBanner(admin, id)
  return act(admin, { staff, kind: 'take_down_banner', summary: `Took down the banner “${b.title}”`, why }, async () => {
    const { data, error } = await admin.from('site_banners').update({ ended_at: new Date().toISOString(), ended_by: staff.account_id }).eq('id', id).is('ended_at', null).select('id')
    if (error) throw new Error(`banner: ${error.message}`)
    if (data.length === 0) throw new Stop('This banner has already finished.', 409)
    return { done: 'The banner is down' }
  })
}
