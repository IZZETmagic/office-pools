import { doorById } from '@/lib/profile/doors'
import { readTrophyRoom } from '@/lib/profile/trophyRead'
import { createAdminClient } from '@/lib/supabase/server'
import { DoorPage } from '../_doors/DoorPage'
import { readMe } from '../_doors/readMe'
import { TrophyRoom } from '../_doors/TrophyRoom'

export default async function TrophyRoomPage() {
  const { supabase, me } = await readMe()
  const { badges, podium } = await readTrophyRoom(supabase, createAdminClient(), me.user_id)
  return (
    <DoorPage door={doorById('trophies')} isSuperAdmin={me.is_super_admin} subtitle="Every badge you’ve earned, across all your pools">
      <TrophyRoom badges={badges} podium={podium} />
    </DoorPage>
  )
}
