// The signed-in member, for the Profile hub and each of its door pages. One read, so the eight
// pages cannot disagree about who is signed in or which columns they see.
//
// ⚠ `email` is the SIGN-IN address (auth), not `users.email` — the two can differ (the 2026-12
// email-change desync), and the Account page must show the address the member signs in with.

import 'server-only'

import { redirect } from 'next/navigation'

import { createClient } from '@/lib/supabase/server'

export async function readMe() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('users')
    .select('user_id, username, full_name, created_at, is_super_admin, avatar_colour, avatar_build')
    .eq('auth_user_id', user.id)
    .single()
  if (!profile) redirect('/login')

  return {
    supabase,
    me: {
      user_id: profile.user_id as string,
      username: profile.username as string,
      full_name: (profile.full_name ?? null) as string | null,
      email: user.email ?? '',
      created_at: profile.created_at as string,
      is_super_admin: Boolean(profile.is_super_admin),
      avatar_colour: (profile.avatar_colour ?? null) as string | null,
      // ⚠ `unknown`: a jsonb column that a different deploy may have written. `readStoredAvatarBuild`
      // is what makes it safe to draw (components/avatar/MemberAvatar.tsx).
      avatar_build: (profile.avatar_build ?? null) as unknown,
    },
  }
}
