import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { landingState, TAKEDOWN_EMBED, type LandingFields } from '@/lib/pools/landing'
import { reasonLabel } from '@/lib/pools/landingReports'
import { mergeLog, PAGE } from '../history'
import type { Report, ReportPage } from '../types'
import { one } from './shared'

type Name = { user_id: string; full_name: string | null; username: string | null }
type PoolName = { pool_id: string; pool_name: string }
type Link<T> = T | T[] | null
const nameOf = (u: Link<Name>) => {
  const p = one(u)
  return p ? { id: p.user_id, name: p.full_name?.trim() || p.username || 'No name' } : null
}

const MESSAGE_REASON: Record<string, string> = {
  spam: 'Spam', offensive: 'Offensive', harassment: 'Unkind or bullying', inappropriate_image: 'Not a suitable picture', other: 'Something else',
}
const PHOTO_SECONDS = 300

type MessageRow = {
  report_id: string; message_id: string | null; reason: string; details: string | null; content_snapshot: string; type_snapshot: string
  metadata_snapshot: { path?: unknown; url?: unknown } | null; status: string; created_at: string; resolved_at: string | null
  reporter: Link<Name>; reported: Link<Name>; pool: Link<PoolName>; message: Link<{ deleted_at: string | null }>
}
type PageRow = { report_id: string; pool_id: string; reason: string; details: string | null; status: string; created_at: string; resolved_at: string | null; reporter: Link<Name>; pool: Link<PoolName & { brand_name: string | null; owner: Link<Name> } & LandingFields> }

const MESSAGE_COLUMNS: string = `report_id, message_id, reason, details, content_snapshot, type_snapshot, metadata_snapshot, status, created_at, resolved_at,
  reporter:users!pool_message_reports_reporter_id_fkey(user_id, full_name, username), reported:users!pool_message_reports_reported_user_id_fkey(user_id, full_name, username),
  pool:pools(pool_id, pool_name), message:pool_messages(deleted_at)`
const PAGE_COLUMNS: string = `report_id, pool_id, reason, details, status, created_at, resolved_at,
  reporter:users!landing_reports_reporter_user_id_fkey(user_id, full_name, username),
  pool:pools(pool_id, pool_name, brand_name, brand_slug, brand_landing_on, status, archived_at, ${TAKEDOWN_EMBED}, owner:users!pools_admin_user_id_fkey(user_id, full_name, username))`

type Scope = { show: 'waiting' | 'done'; poolId?: string; before?: string | null }

/** Banter and pool page reports in one list. Several about the same thing are one card. */
export async function readReports(admin: SupabaseClient, s: Scope): Promise<ReportPage> {
  const waiting = s.show === 'waiting'
  // Waiting: oldest first, the whole list. Done: newest first, a page at a time.
  const limit = waiting ? 500 : PAGE + 1
  let messageQ = admin.from('pool_message_reports').select(MESSAGE_COLUMNS)
  let pageQ = admin.from('landing_reports').select(PAGE_COLUMNS)
  messageQ = waiting ? messageQ.eq('status', 'open') : messageQ.neq('status', 'open')
  pageQ = waiting ? pageQ.eq('status', 'open') : pageQ.neq('status', 'open')
  if (s.poolId) {
    messageQ = messageQ.eq('pool_id', s.poolId)
    pageQ = pageQ.eq('pool_id', s.poolId)
  }
  if (s.before) {
    messageQ = messageQ.lt('created_at', s.before)
    pageQ = pageQ.lt('created_at', s.before)
  }
  const [messages, pages] = await Promise.all([
    messageQ.order('created_at', { ascending: waiting }).limit(limit),
    pageQ.order('created_at', { ascending: waiting }).limit(limit),
  ])
  if (messages.error) throw new Error(`message reports: ${messages.error.message}`)
  if (pages.error) throw new Error(`page reports: ${pages.error.message}`)

  const cards = new Map<string, Report>()
  const photos: Array<{ card: Report; path: string }> = []
  const put = (key: string, card: () => Report, reason: string, details: string | null) => {
    const had = cards.get(key)
    if (!had) return void cards.set(key, card())
    had.reports += 1
    if (!had.reasons.includes(reason)) had.reasons.push(reason)
    if (details) had.details.push(details)
  }
  for (const r of messages.data as unknown as MessageRow[]) {
    const reason = MESSAGE_REASON[r.reason] ?? r.reason
    // Dealt with separately means shown separately
    put(waiting ? `m${r.message_id ?? r.report_id}` : `m${r.report_id}`, () => {
      const pool = one(r.pool)
      const card: Report = {
        key: `m${r.report_id}`, kind: 'message', id: r.report_id, at: r.created_at, text: r.type_snapshot === 'photo' ? '' : r.content_snapshot, picture: null,
        about: nameOf(r.reported), from: nameOf(r.reporter), reports: 1, reasons: [reason], details: r.details ? [r.details] : [],
        pool: pool ? { id: pool.pool_id, name: pool.pool_name } : null,
        now: r.status === 'dismissed' ? 'fine' : !r.message_id || one(r.message)?.deleted_at ? 'gone' : r.status === 'actioned' ? 'fine' : 'up',
      }
      if (r.type_snapshot === 'photo' && typeof r.metadata_snapshot?.path === 'string') photos.push({ card, path: r.metadata_snapshot.path })
      return card
    }, reason, r.details)
  }
  for (const r of pages.data as unknown as PageRow[]) {
    const reason = reasonLabel(r.reason)
    put(waiting ? `p${r.pool_id}` : `p${r.report_id}`, () => {
      const pool = one(r.pool)
      return {
        key: `p${r.report_id}`, kind: 'page', id: r.pool_id, at: r.created_at, text: pool?.brand_name || pool?.pool_name || 'Deleted pool', picture: null,
        about: nameOf(pool?.owner ?? null), from: nameOf(r.reporter), reports: 1, reasons: [reason], details: r.details ? [r.details] : [],
        pool: pool ? { id: pool.pool_id, name: pool.pool_name } : null,
        now: pool && landingState(pool) === 'removed' ? 'gone' : r.status === 'open' ? 'up' : 'fine',
      }
    }, reason, r.details)
  }

  // A photo's file is private: a link that lasts five minutes, for this screen only
  if (photos.length > 0) {
    const { data, error } = await admin.storage.from('banter-media').createSignedUrls(photos.map((p) => p.path), PHOTO_SECONDS)
    if (error) console.error('[staff] report photos:', error.message)
    const urls = new Map((data ?? []).map((d) => [d.path, d.error ? null : d.signedUrl]))
    for (const p of photos) p.card.picture = urls.get(p.path) ?? 'gone'
  }
  const list = [...cards.values()]
  if (waiting) return { rows: list.sort((a, b) => Date.parse(a.at) - Date.parse(b.at)), next: null }
  return mergeLog([list])
}

/** How many are waiting, counted as the list shows them, and since when. */
export async function countWaiting(admin: SupabaseClient, poolId?: string): Promise<{ waiting: number; oldest: string | null }> {
  let messages = admin.from('pool_message_reports').select('report_id, message_id, created_at').eq('status', 'open')
  let pages = admin.from('landing_reports').select('pool_id, created_at').eq('status', 'open')
  if (poolId) {
    messages = messages.eq('pool_id', poolId)
    pages = pages.eq('pool_id', poolId)
  }
  const [m, p] = await Promise.all([messages.order('created_at').limit(500), pages.order('created_at').limit(500)])
  if (m.error || p.error) throw new Error(`reports: ${(m.error ?? p.error)!.message}`)
  const oldest = [m.data[0]?.created_at, p.data[0]?.created_at].filter(Boolean).sort((a, b) => Date.parse(a) - Date.parse(b))[0] ?? null
  return { waiting: new Set(m.data.map((r) => r.message_id ?? r.report_id)).size + new Set(p.data.map((r) => r.pool_id)).size, oldest }
}
