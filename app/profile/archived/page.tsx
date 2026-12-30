import { doorById } from '@/lib/profile/doors'
import { ArchivedPools } from '../_doors/ArchivedPools'
import { DoorPage } from '../_doors/DoorPage'
import { readMe } from '../_doors/readMe'

export default async function ArchivedPoolsPage() {
  const { me } = await readMe()
  return (
    <DoorPage door={doorById('archived')}>
      <ArchivedPools userId={me.user_id} />
    </DoorPage>
  )
}
