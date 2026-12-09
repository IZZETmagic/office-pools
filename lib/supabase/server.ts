// This is the SERVER-SIDE Supabase client
// Used in pages that need to check if a user is logged in
// Different from client.ts which is used in forms and interactive components

import { createServerClient } from '@supabase/ssr'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { cookies, headers } from 'next/headers'

export async function createClient() {
  const cookieStore = await cookies()
  const headerStore = await headers()

  // Support iOS/mobile clients that send a Bearer token instead of cookies
  const authHeader = headerStore.get('authorization')
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null

  if (bearerToken) {
    // Create a client using the Bearer token directly
    return createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        global: {
          headers: {
            Authorization: `Bearer ${bearerToken}`,
          },
        },
        cookies: {
          getAll() {
            return []
          },
          setAll() {},
        },
      }
    )
  }

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {
            // setAll can be called from a Server Component where cookies
            // are read-only. This is safe to ignore since `proxy.ts` handles
            // token refresh for pages (it was `middleware.ts` before Next 16).
            // ⚠ In a ROUTE HANDLER this does not throw, and it is now the only
            // refresh an API call gets: since 2026-12-09 the proxy skips
            // `/api/*` in production (`lib/proxyApiSkip.ts`).
          }
        },
      },
    }
  )
}

// Admin client using the service role key — bypasses RLS
// Only use in server-side API routes for privileged operations (e.g. deleting auth users)
export function createAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_URL')
  }

  return createSupabaseClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })
}