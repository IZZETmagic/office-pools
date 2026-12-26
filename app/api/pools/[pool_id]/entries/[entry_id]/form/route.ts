import { NextRequest, NextResponse } from 'next/server'

import { requireAuth } from '@/lib/auth'
import { withPerfLogging } from '@/lib/api-perf'
import type { FormFixture, LeagueForm } from '@/lib/league/formTab'
import { readLeagueForm, readLeagueFormWeek } from '@/lib/league/readLeagueForm'
import { readFormTrophies } from '@/lib/league/readTrophies'
import type { FormTrophies } from '@/lib/league/trophies'
import { createAdminClient } from '@/lib/supabase/server'

// =============================================================
// GET /api/pools/:pool_id/entries/:entry_id/form               the league Form tab
// GET /api/pools/:pool_id/entries/:entry_id/form?matchweek=N   one opened week
//
// Pick'em and Showdown only. Read when somebody opens the tab, never with the pool page.
//
// ⚠⚠ YOUR OWN ENTRY ONLY (Ryan, 2026-12-25). The database functions do not ask who is calling (224), so
// this is the check: the entry has to hang off the caller's own membership of this pool. A rival's
// entry, another pool's entry and one that does not exist all get the same 404, which says nothing about
// which it was. Reading a rival is what Scouting is for.
//
// ⚠ A week that has not locked is a 404 too. The database applies that seal; this only reports it.
// =============================================================

export const dynamic = 'force-dynamic'

/** `trophies` is null when they could not be read. The rest of the tab does not wait on them. */
export type LeagueFormResponse = { form: LeagueForm; trophies: FormTrophies | null }
export type LeagueFormWeekResponse = { matchweek: number; fixtures: FormFixture[] }

const notFound = () => NextResponse.json({ error: 'Not found' }, { status: 404 })

async function handleGET(
  request: NextRequest,
  { params }: { params: Promise<{ pool_id: string; entry_id: string }> },
) {
  const { pool_id, entry_id } = await params

  const auth = await requireAuth()
  if (auth.error) return auth.error
  const { userData } = auth.data

  const asked = new URL(request.url).searchParams.get('matchweek')
  const matchweek = asked === null ? null : Number(asked)
  if (matchweek !== null && (!Number.isInteger(matchweek) || matchweek < 1)) {
    return NextResponse.json({ error: 'matchweek must be a week number' }, { status: 400 })
  }

  const admin = createAdminClient()

  // Errors are read, not dropped: a failed read must not look like "not a member".
  const { data: member, error: memberError } = await admin
    .from('pool_members')
    .select('member_id')
    .eq('pool_id', pool_id)
    .eq('user_id', userData.user_id)
    .maybeSingle()
  if (memberError) {
    console.error(`[entries/form] pool ${pool_id} membership:`, memberError.message)
    return NextResponse.json({ error: 'Could not verify membership' }, { status: 500 })
  }
  if (!member) return notFound()

  const { data: entry, error: entryError } = await admin
    .from('pool_entries')
    .select('entry_id')
    .eq('entry_id', entry_id)
    .eq('pool_id', pool_id)
    .eq('member_id', (member as { member_id: string }).member_id)
    .maybeSingle()
  if (entryError) {
    console.error(`[entries/form] entry ${entry_id}:`, entryError.message)
    return NextResponse.json({ error: 'Could not read the entry' }, { status: 500 })
  }
  if (!entry) return notFound()

  try {
    if (matchweek !== null) {
      const fixtures = await readLeagueFormWeek(admin, pool_id, entry_id, matchweek)
      if (!fixtures) return notFound()
      return NextResponse.json({ matchweek, fixtures } satisfies LeagueFormWeekResponse)
    }
    const reading = readLeagueForm(admin, pool_id, entry_id)
    const [form, trophies] = await Promise.all([
      reading,
      readFormTrophies(admin, pool_id, entry_id, reading).catch((e: unknown) => {
        console.error(`[entries/form] entry ${entry_id} trophies:`, e instanceof Error ? e.message : e)
        return null
      }),
    ])
    if (!form) return notFound()
    return NextResponse.json({ form, trophies } satisfies LeagueFormResponse)
  } catch (e) {
    console.error(`[entries/form] entry ${entry_id}:`, e instanceof Error ? e.message : e)
    return NextResponse.json({ error: 'Could not read your form' }, { status: 500 })
  }
}

export const GET = withPerfLogging('entries/form', handleGET)
