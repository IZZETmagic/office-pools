import { doorById } from '@/lib/profile/doors'
import { AccountSettings } from '../_doors/AccountSettings'
import { DoorPage } from '../_doors/DoorPage'
import { readMe } from '../_doors/readMe'

export default async function AccountPage() {
  const { me } = await readMe()
  return (
    <DoorPage door={doorById('account')} isSuperAdmin={me.is_super_admin}>
      <AccountSettings
        profile={{ user_id: me.user_id, username: me.username, full_name: me.full_name, email: me.email }}
      />
    </DoorPage>
  )
}
