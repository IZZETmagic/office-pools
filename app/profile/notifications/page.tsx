import { doorById } from '@/lib/profile/doors'
import { DoorPage } from '../_doors/DoorPage'
import { NotificationSettings } from '../_doors/NotificationSettings'
import { readMe } from '../_doors/readMe'

export default async function NotificationsPage() {
  const { me } = await readMe()
  return (
    <DoorPage door={doorById('notifications')} isSuperAdmin={me.is_super_admin}>
      <NotificationSettings />
    </DoorPage>
  )
}
