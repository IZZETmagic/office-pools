import { doorById } from '@/lib/profile/doors'
import { ArchivedPools } from '../_doors/ArchivedPools'
import { DoorPage } from '../_doors/DoorPage'
import { readMe } from '../_doors/readMe'

export default async function ArchivedPoolsPage() {
  const { me } = await readMe()
  return (
    <DoorPage door={doorById('archived')} isSuperAdmin={me.is_super_admin}>
      <ArchivedPools userId={me.user_id} />
    </DoorPage>
  )
}
