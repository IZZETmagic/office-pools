import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { periodDates, type DashboardData, type Period } from '../dashboard'

export async function readDashboard(admin: SupabaseClient, period: Period): Promise<DashboardData> {
  const { from, before, parts } = periodDates(period, Date.now())
  const { data, error } = await admin.rpc('staff_dashboard', { p_from: from, p_before: before, p_parts: parts })
  if (error) throw new Error(`dashboard: ${error.message}`)
  return data as DashboardData
}
