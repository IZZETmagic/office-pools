import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { deleteAccount } from '@/lib/account/deleteAccount'
import { logStaff } from '../log'
import { readUser } from '../read/person'
import { Stop } from '../route'
import type { Staff } from '../gate'
import { act, words, type Asked, type By, type Done } from './run'

/** The sign-in behind a profile. Its email can differ from the one on the profile. */
async function signInOf(admin: SupabaseClient, authUserId: string | null): Promise<{ email: string | null } | null> {
  if (!authUserId) return null
  const { data, error } = await admin.auth.admin.getUserById(authUserId)
  if (error?.status === 404) return null
  if (error) throw new Error(`sign-in: ${error.message}`)
  return { email: data.user?.email ?? null }
}

/** The Reset password email, as they'd get from "Forgot password". Never a link staff could use. */
export async function sendCode({ admin, staff, why }: By, userId: string): Promise<Done> {
  const user = await readUser(admin, userId)
  const email = (await signInOf(admin, user.auth_user_id))?.email
  if (!email) throw new Stop('They have no sign-in to send a code for.')
  return act(admin, { staff, kind: 'password_code', summary: 'Sent a password code', why, userId }, async () => {
    // ⚠ Not `generateLink`: that builds the email without sending it
    const { error } = await admin.auth.resetPasswordForEmail(email)
    if (error?.status === 429) throw new Stop('One has just been sent. Wait a minute.', 409)
    if (error) throw new Stop('The email didn’t send. Try again.', 502)
    return { done: 'Code sent' }
  })
}

export async function addNote({ admin, staff }: { admin: SupabaseClient; staff: Staff }, userId: string, asked: Asked): Promise<Done> {
  const body = words(asked, 'note', 4000, 'Write a note.')
  await readUser(admin, userId)
  return act(admin, { staff, kind: 'note', summary: 'Added a note', userId }, async () => {
    const { error } = await admin.from('staff_notes').insert({ staff_id: staff.account_id, user_id: userId, body })
    if (error) throw new Error(`note: ${error.message}`)
    if (asked.flag !== true) return { done: 'Note added' }
    // The flag is the log's own line (`isFlagged` reads the newest), so it can't be up without a record
    const flagged = await logStaff(admin, { staff, kind: 'flag', summary: 'Flagged an account', userId }).then(() => true, () => false)
    return flagged ? { done: 'Note added and account flagged' } : { done: 'Note added', but: 'The flag didn’t save.' }
  })
}

export async function takeFlagOff({ admin, staff, why }: By, userId: string): Promise<Done> {
  await readUser(admin, userId)
  await logStaff(admin, { staff, kind: 'unflag', summary: 'Took a flag off an account', why, userId })
  return { done: 'Flag taken off' }
}

export async function deletePerson({ admin, staff, why }: By, userId: string, confirm: unknown): Promise<Done> {
  const user = await readUser(admin, userId)
  if (typeof confirm !== 'string' || confirm.trim().toLowerCase() !== (user.username || user.email || '').toLowerCase()) throw new Stop('That name doesn’t match.')
  const { data: runs, error } = await admin.from('pools').select('pool_name').eq('admin_user_id', userId)
  if (error) throw new Error(`pools they run: ${error.message}`)
  if (runs.length > 0) throw new Stop(`${runs.length === 1 ? `${runs[0].pool_name} needs` : `${runs.length} pools need`} a new admin first.`)
  const signIn = await signInOf(admin, user.auth_user_id)
  return act(admin, { staff, kind: 'delete_person', summary: 'Deleted an account', why, userId }, async () => {
    const gone = await deleteAccount(admin, { userId, authUserId: signIn ? user.auth_user_id : null, authEmail: signIn?.email })
    if (gone.ok) return { done: 'Account deleted' }
    console.error('[staff] delete account:', gone.error)
    throw new Stop(gone.started ? 'Only part of it went. Delete it again to finish.' : 'Nothing was deleted. Try again.', 502)
  })
}
