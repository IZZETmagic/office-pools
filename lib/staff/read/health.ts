import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { cleanWords } from '@/lib/errors/report'
import { readable, type HealthData, type HealthRaw } from '../health'

export async function readHealth(admin: SupabaseClient): Promise<HealthData> {
  const { data, error } = await admin.rpc('staff_health')
  if (error) throw new Error(`health: ${error.message}`)
  return readable(data as HealthRaw, Date.now(), cleanWords)
}
