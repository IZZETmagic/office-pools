import { createClient, createAdminClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { readProfile } from '@/lib/profile/profileRead'
import ProfilePage from './ProfilePage'

// ⚠ THE STATISTICS ARE THE CARDS' FACTS (item 9, step 8). This page used to
// build them with its own per-pool loops: a member count, the entry's picks,
// the pool's settings and the tournament's every fixture, per pool, in turn.
// It knew nothing about league pools, chose each pool's entry by points where
// every other surface chooses by rank, and counted archived pools. The read is
// lib/profile/profileRead.ts; it shares lib/pools/cardRead.ts with website
// Home, the Pools list and the app, so a pool's points and rank here are the
// ones on its card and its leaderboard.
export default async function ProfileServerPage() {
  const supabase = await createClient()

  // Get authenticated user
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // Get user profile from users table
  const { data: profile } = await supabase
    .from('users')
    .select('user_id, username, full_name, email, created_at, is_super_admin, avatar_colour, avatar_build')
    .eq('auth_user_id', user.id)
    .single()

  if (!profile) redirect('/login')

  const { pools, predictions, matchScoresMap } = await readProfile(supabase, createAdminClient(), profile.user_id)

  return (
    <ProfilePage
      profile={{
        user_id: profile.user_id,
        username: profile.username,
        full_name: profile.full_name,
        avatar_colour: profile.avatar_colour ?? null,
        // ⚠ The prop is rebuilt FIELD BY FIELD, so widening the .select() above is not enough —
        // a column added there and forgotten here simply never arrives, and because the type is
        // optional the compiler says nothing. That is this repo's documented hole: there are no
        // generated database types and createAdminClient() returns `any`.
        avatar_build: profile.avatar_build ?? null,
        email: user.email ?? '',
        created_at: profile.created_at,
        is_super_admin: profile.is_super_admin ?? false,
      }}
      pools={pools}
      predictions={predictions}
      matchScoresMap={matchScoresMap}
    />
  )
}
