// Adds a member of staff to the staff portal (sportpool.io/staff).
//
//   npx tsx --env-file=.env.local scripts/add-staff.ts <name@sportpool.io> "<Name>" <support|super_admin>
//
// Makes their account and puts them on the staff list. Sends nothing: they ask for a code on the sign-in page.
// Needs migration 227. ⚠ This is the live database.
import { createClient } from '@supabase/supabase-js'

async function main() {
  const [emailArg, name, role] = process.argv.slice(2)
  const email = emailArg?.trim().toLowerCase() ?? ''
  if (!/^[^@\s]+@sportpool\.io$/.test(email) || !name?.trim() || !['support', 'super_admin'].includes(role)) {
    throw new Error('Usage: add-staff.ts <name@sportpool.io> "<Name>" <support|super_admin>')
  }
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  // Checked first, so a missing migration is found before an account is made
  const { data: already, error: listErr } = await admin.from('staff').select('account_id').eq('email', email).maybeSingle()
  if (listErr) throw new Error(`staff list: ${listErr.message}`)
  if (already) throw new Error(`${email} is already on the staff list`)

  // `staff` in app_metadata tells the sign-up trigger they aren't a player (227)
  const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true, app_metadata: { staff: true } })
  if (error) throw new Error(`account: ${error.message}`)
  const id = data.user.id

  const undo = async (why: string) => {
    const { error: undoErr } = await admin.auth.admin.deleteUser(id)
    throw new Error(`${why}${undoErr ? `. Their account is still there and needs removing: ${undoErr.message}` : '. The account was removed again.'}`)
  }

  // Auth can write app_metadata a moment after the row that fires the sign-up trigger, which then makes a
  // player profile. This account is seconds old, so a profile with its id is that one, and empty.
  const { error: profileErr } = await admin.from('users').delete().eq('auth_user_id', id)
  if (profileErr) await undo(`player profile: ${profileErr.message}`)

  const { error: insertErr } = await admin.from('staff').insert({ account_id: id, name: name.trim(), email, role })
  if (insertErr) await undo(`staff list: ${insertErr.message}`)
  console.log(`Added ${email} as ${role}.`)
}

main().catch((e) => {
  console.error(e.message)
  process.exit(1)
})
