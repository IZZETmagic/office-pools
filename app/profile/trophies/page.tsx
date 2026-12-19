import { doorById } from '@/lib/profile/doors'
import { DoorPage } from '../_doors/DoorPage'
import { readMe } from '../_doors/readMe'
import { TrophyCase } from '../_doors/TrophyCase'

export default async function TrophyRoomPage() {
  const { me } = await readMe()
  return (
    <DoorPage door={doorById('trophies')} isSuperAdmin={me.is_super_admin}>
      <TrophyCase userId={me.user_id} />
    </DoorPage>
  )
}
