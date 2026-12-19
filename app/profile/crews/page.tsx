import { MyCrewsTab } from '@/components/crews/MyCrewsTab'
import { doorById } from '@/lib/profile/doors'
import { DoorPage } from '../_doors/DoorPage'
import { readMe } from '../_doors/readMe'

export default async function MyCrewsPage() {
  const { me } = await readMe()
  return (
    <DoorPage door={doorById('crews')} isSuperAdmin={me.is_super_admin} subtitle="The people you keep playing with">
      <MyCrewsTab viewerId={me.user_id} />
    </DoorPage>
  )
}
