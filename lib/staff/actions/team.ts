import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { STAFF_EMAIL, type Staff, type StaffRole } from '../gate'
import { NotFound, Stop } from '../route'
import { act, idIn, words, type Asked, type By, type Done } from './run'

// =============================================================
// The staff list
// =============================================================
// Never your own line, and always a super admin who can get in: the database holds the second (232).
// A change counts from their very next click: `gate.ts` reads this list on every call.
// ⚠ Nothing here sends an email. A new member asks for a code on the sign-in page.
// =============================================================

const ROLE: Record<StaffRole, string> = { support: 'Support', super_admin: 'Super admin' }

function roleIn(asked: Asked): StaffRole {
  if (asked.role !== 'support' && asked.role !== 'super_admin') throw new Stop('Choose a role.')
  return asked.role
}

async function somebodyElse(admin: SupabaseClient, me: Staff, asked: Asked): Promise<Staff> {
  const id = idIn(asked, 'id', 'Choose somebody.')
  if (id === me.account_id) throw new Stop('You can’t change your own access.')
  const { data, error } = await admin.from('staff').select('account_id, name, email, role, active').eq('account_id', id).maybeSingle()
  if (error) throw new Error(`staff list: ${error.message}`)
  if (!data) throw new NotFound()
  return data as Staff
}

/** `was`: only if they're still as they were when we looked. */
async function change(admin: SupabaseClient, was: Staff, set: Record<string, unknown>) {
  const { data, error } = await admin.from('staff').update(set).eq('account_id', was.account_id).eq('role', was.role).eq('active', was.active).select('account_id')
  if (error?.code === 'P0232') throw new Stop('There has to be a super admin.', 409)
  if (error) throw new Error(`staff list: ${error.message}`)
  if (!data.length) throw new Stop('Somebody has just changed this. Look again.', 409)
}

export async function addStaff({ admin, staff }: { admin: SupabaseClient; staff: Staff }, asked: Asked): Promise<Done> {
  const name = words(asked, 'name', 80, 'Add a name.')
  const email = words(asked, 'email', 120, 'Add an email.').toLowerCase()
  const role = roleIn(asked)
  if (!STAFF_EMAIL.test(email)) throw new Stop('Use a sportpool.io email.')
  const { data: already, error } = await admin.from('staff').select('active').eq('email', email).maybeSingle()
  if (error) throw new Error(`staff list: ${error.message}`)
  if (already) throw new Stop(already.active ? 'They’re already here.' : 'They’re already here, with no access. Turn it back on instead.', 409)

  return act(admin, { staff, kind: 'staff_add', summary: `Added ${name} as ${ROLE[role]}` }, async () => {
    // `staff` tells the sign-up trigger they aren't a player (227)
    const made = await admin.auth.admin.createUser({ email, email_confirm: true, app_metadata: { staff: true } })
    if (made.error?.code === 'email_exists') throw new Stop('That email already has a SportPool account. Use another.', 409)
    if (made.error) throw new Error(`account: ${made.error.message}`)
    const id = made.data.user.id
    const undo = async (what: string): Promise<never> => {
      const { error: left } = await admin.auth.admin.deleteUser(id)
      if (left) console.error('[staff] an account was made and not removed again:', id, left.message)
      throw new Error(what)
    }
    // Auth can write `staff` a moment after the trigger ran, which leaves a player's profile. This account
    // is a second old, so a profile with its id is that one, and empty.
    const profile = await admin.from('users').delete().eq('auth_user_id', id)
    if (profile.error) await undo(`player profile: ${profile.error.message}`)
    const row = await admin.from('staff').insert({ account_id: id, name, email, role, added_by: staff.account_id })
    if (row.error) await undo(`staff list: ${row.error.message}`)
    return { done: `${name} added` }
  })
}

export async function setStaffRole({ admin, staff, why }: By, asked: Asked): Promise<Done> {
  const role = roleIn(asked)
  const who = await somebodyElse(admin, staff, asked)
  if (who.role === role) throw new Stop(`They’re already ${ROLE[role]}.`, 409)
  return act(admin, { staff, kind: 'staff_role', summary: `Made ${who.name} ${ROLE[role]}`, why }, async () => {
    await change(admin, who, { role })
    return { done: `${who.name} is now ${ROLE[role]}` }
  })
}

export async function setStaffAccess({ admin, staff, why }: By, asked: Asked, on: boolean): Promise<Done> {
  const who = await somebodyElse(admin, staff, asked)
  if (who.active === on) throw new Stop(on ? 'Their access is already on.' : 'Their access is already off.', 409)
  return act(admin, { staff, kind: 'staff_access', summary: `Turned ${on ? 'on' : 'off'} access for ${who.name}`, why }, async () => {
    await change(admin, who, { active: on, switched_off_at: on ? null : new Date().toISOString() })
    return { done: `Access ${on ? 'on' : 'off'} for ${who.name}` }
  })
}

/** For a lost phone. It signs them out, and they set up a new one the next time they sign in. */
export async function resetAuthenticator({ admin, staff, why }: By, asked: Asked): Promise<Done> {
  const who = await somebodyElse(admin, staff, asked)
  const { data, error } = await admin.auth.admin.mfa.listFactors({ userId: who.account_id })
  if (error) throw new Error(`authenticators: ${error.message}`)
  if (!data.factors.length) throw new Stop('They haven’t set one up.', 409)
  return act(admin, { staff, kind: 'staff_authenticator', summary: `Reset the authenticator for ${who.name}`, why }, async () => {
    for (const f of data.factors) {
      const gone = await admin.auth.admin.mfa.deleteFactor({ userId: who.account_id, id: f.id })
      if (gone.error) throw new Error(`authenticator: ${gone.error.message}`)
    }
    return { done: `Authenticator reset for ${who.name}` }
  })
}
