import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { readEmailChanges } from '@/lib/account/emailChanges'
import { cleanWords } from '@/lib/errors/report'
import { readable, type HealthData, type HealthRaw } from '../health'

export async function readHealth(admin: SupabaseClient): Promise<HealthData> {
  const [{ data, error }, changes] = await Promise.all([admin.rpc('staff_health'), readEmailChanges(admin)])
  if (error) throw new Error(`health: ${error.message}`)
  return readable(data as HealthRaw, Date.now(), cleanWords, changes)
}
