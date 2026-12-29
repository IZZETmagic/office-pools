import 'server-only'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

/**
 * The staff sign-in: its own cookie, which only /staff is sent. Signing in here never signs anybody in
 * or out of the player site, or the reverse.
 *
 * ⚠ ONLY ROUTE HANDLERS UNDER /staff MAY USE THIS. The sign-in renews itself hourly and the new one has
 * to be saved; a server component can't set a cookie, and would quietly lose it.
 */
export async function createStaffClient() {
  const store = await cookies()
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookieOptions: {
      name: 'sp-staff',
      path: '/staff',
      sameSite: 'strict',
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
    },
    cookies: {
      getAll: () => store.getAll(),
      setAll: (all) => all.forEach(({ name, value, options }) => store.set(name, value, options)),
    },
  })
}
