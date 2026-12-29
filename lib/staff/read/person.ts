import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { readPoolCards, type CardEntryRow, type CardMembership, type CardPoolRow } from '@/lib/pools/cardRead'
import type { createAdminClient } from '@/lib/supabase/server'
import { mergeLog, PAGE } from '../history'
import { NotFound } from '../route'
import type { MessagePage, MessageRow, Note, PersonData, PersonPool, Place } from '../types'
import { one, POOL_COLUMNS, toPerson, toPool, USER_COLUMNS, type PoolRow, type UserRow } from './shared'
import { isLms, picksNow, placeOf, pointsOf, readLmsPlaces, readScores } from './standing'

type Admin = ReturnType<typeof createAdminClient>
type Row = PoolRow & CardPoolRow & { league_mode: string | null; admin_user_id: string | null }
type Entry = CardEntryRow & { entry_name: string | null; entry_number: number | null; retired_at: string | null }
type Membership = Omit<CardMembership<Row>, 'pool_entries'> & { member_id: string; pool_entries: Entry[] | null }

export const CARD_POOL_COLUMNS = `${POOL_COLUMNS}, admin_user_id, prediction_deadline, tournament_id, league_season_id, league_table_lock_at, league_start_matchweek`
export const CARD_ENTRY_COLUMNS = 'entry_id, entry_name, entry_number, retired_at, has_submitted_predictions, current_rank, scored_total_points'

export const entryLabel = (e: { entry_name: string | null; entry_number: number | null }) => e.entry_name?.trim() || `Entry ${e.entry_number ?? 1}`

export async function readNotes(admin: SupabaseClient, on: { user_id: string } | { pool_id: string }): Promise<Note[]> {
  const [[column, id]] = Object.entries(on)
  const { data, error } = await admin.from('staff_notes').select('at, body, staff(name)').eq(column, id).order('at', { ascending: false }).limit(PAGE)
  if (error) throw new Error(`notes: ${error.message}`)
  return (data as unknown as Array<{ at: string; body: string; staff: { name: string } | { name: string }[] | null }>)
    .map((n) => ({ at: n.at, body: n.body, by: one(n.staff)?.name ?? 'Staff' }))
}

export async function readUser(admin: SupabaseClient, id: string): Promise<UserRow> {
  const { data, error } = await admin.from('users').select(USER_COLUMNS).eq('user_id', id).maybeSingle()
  if (error) throw new Error(`person: ${error.message}`)
  if (!data) throw new NotFound()
  return data as UserRow
}

/** The newest of the log's flag lines says whether it's up. */
async function isFlagged(admin: SupabaseClient, userId: string): Promise<boolean> {
  const { data, error } = await admin.from('staff_log').select('kind').eq('user_id', userId).in('kind', ['flag', 'unflag'])
    .order('at', { ascending: false }).order('id', { ascending: false }).limit(1).maybeSingle()
  if (error) throw new Error(`flag: ${error.message}`)
  return data?.kind === 'flag'
}

async function readPersonPools(admin: SupabaseClient, userId: string): Promise<PersonPool[]> {
  const { data, error } = await admin
    .from('pool_members')
    .select(`member_id, role, joined_at, pools!inner(${CARD_POOL_COLUMNS}), pool_entries(${CARD_ENTRY_COLUMNS})`)
    .eq('user_id', userId)
    .order('joined_at', { ascending: false })
  if (error) throw new Error(`their pools: ${error.message}`)
  const memberships = (data as unknown as Membership[]).map((m) => ({
    ...m,
    pool_entries: (m.pool_entries ?? []).filter((e) => !e.retired_at).sort((a, b) => (a.entry_number ?? 1) - (b.entry_number ?? 1)),
  }))
  const [cards, scores, lms] = await Promise.all([
    readPoolCards(admin, admin as Admin, memberships, 'staff person'),
    readScores(admin, memberships.flatMap((m) => m.pool_entries.map((e) => ({ entryId: e.entry_id, pool: m.pools })))),
    Promise.all(memberships.filter((m) => isLms(m.pools)).map((m) => readLmsPlaces(admin, m.pools))),
  ])
  const lmsPlaces = new Map<string, Place>(lms.flatMap((l) => [...l.places]))
  return memberships.map((m, i) => ({
    pool: toPool(m.pools),
    runs: m.role === 'admin',
    owner: m.pools.admin_user_id === userId,
    joined: m.joined_at,
    entries: m.pool_entries.map((e) => ({
      entryId: e.entry_id,
      entryName: m.pool_entries.length > 1 ? entryLabel(e) : null,
      place: placeOf(m.pools, scores.get(e.entry_id), cards[i].totalEntries, lmsPlaces, e.entry_id),
      points: pointsOf(m.pools, scores.get(e.entry_id)),
    })),
    picks: m.pool_entries.length ? picksNow(m.pools, cards[i]) : null,
    picksEntryId: cards[i].best_entry_id,
  }))
}

const PROVIDER: Record<string, string> = { email: 'Email', google: 'Google', apple: 'Apple' }

export async function readPerson(admin: SupabaseClient, id: string): Promise<PersonData> {
  const user = await readUser(admin, id)
  const [pools, seen, phones, terms, crews, notes, flagged, account] = await Promise.all([
    readPersonPools(admin, id),
    admin.from('user_presence').select('last_seen_at, platform').eq('user_id', id).maybeSingle(),
    admin.from('push_tokens').select('id', { count: 'exact', head: true }).eq('user_id', id),
    admin.from('terms_agreements').select('agreed_at').eq('user_id', id).order('agreed_at', { ascending: false }).limit(1).maybeSingle(),
    admin.from('crew_members').select('crews!inner(name, closed_at)').eq('user_id', id).is('left_at', null),
    readNotes(admin, { user_id: id }),
    isFlagged(admin, id),
    user.auth_user_id ? admin.auth.admin.getUserById(user.auth_user_id) : Promise.resolve(null),
  ])
  for (const [what, r] of Object.entries({ seen, phones, terms, crews })) if (r.error) throw new Error(`${what}: ${r.error.message}`)
  const login = account && !account.error ? account.data.user : null
  return {
    person: toPerson(user, pools.map((p) => p.pool.name)),
    joined: user.created_at,
    signInEmail: login?.email && login.email.toLowerCase() !== (user.email ?? '').toLowerCase() ? login.email : null,
    signsInWith: [...new Set((login?.identities ?? []).map((i) => PROVIDER[i.provider] ?? i.provider))],
    lastSeen: seen.data?.last_seen_at ? { at: seen.data.last_seen_at, on: seen.data.platform === 'web' ? 'Website' : seen.data.platform === 'mobile' ? 'App' : null } : null,
    phones: phones.count ?? 0,
    termsAgreed: terms.data?.agreed_at ?? null,
    crews: (crews.data as unknown as Array<{ crews: { name: string; closed_at: string | null } | { name: string; closed_at: string | null }[] }>)
      .map((c) => one(c.crews)).filter((c) => c && !c.closed_at).map((c) => c!.name),
    pools,
    flagged,
    notes,
  }
}

type Delivery = { delivery_id: number; created_at: string; type_key: string; channel: string; status: string; receipt_status: string | null }

export function messageResult(d: Pick<Delivery, 'channel' | 'status' | 'receipt_status'>): MessageRow['result'] {
  if (d.receipt_status === 'DeviceNotRegistered') return 'phone_gone'
  if (d.status !== 'sent') return 'failed'
  if (d.receipt_status === 'ok') return 'delivered'
  return d.receipt_status ? 'failed' : 'sent'
}

export async function readMessages(admin: SupabaseClient, id: string, before: string | null): Promise<MessagePage> {
  await readUser(admin, id)
  let q = admin.from('notification_deliveries').select('delivery_id, created_at, type_key, channel, status, receipt_status').eq('user_id', id)
  if (before) q = q.lt('created_at', before)
  const { data, error } = await q.order('created_at', { ascending: false }).limit(PAGE + 1)
  if (error) throw new Error(`messages: ${error.message}`)
  return mergeLog([
    (data as Delivery[]).map((d): MessageRow => {
      const words = d.type_key.replace(/_/g, ' ')
      return { key: String(d.delivery_id), at: d.created_at, what: words[0].toUpperCase() + words.slice(1), as: d.channel === 'email' ? 'Email' : 'Notification', result: messageResult(d) }
    }),
  ])
}
