import type { SupabaseClient } from '@supabase/supabase-js'
import { paragraph, statBlock } from '@/lib/email/components'
import { brandedTemplate } from '@/lib/email/templates'

// The sign-in code, by email. Supabase makes the code (and checks it); we send it through Resend, so
// the email is ours. No link: the portal only takes the code.

export type Email = { to: string; subject: string; html: string; text: string }

export function codeEmail(to: string, code: string): Email {
  const shown = `${code.slice(0, 3)}-${code.slice(3)}`
  return {
    to,
    subject: 'Your SportPool staff sign-in code',
    text: `Your SportPool staff sign-in code is ${shown}. It works once, for an hour. If you didn’t ask for this, don’t share the code with anyone.`,
    html: brandedTemplate({
      preheader: 'Your SportPool staff sign-in code.',
      heading: 'Staff sign-in',
      body:
        paragraph('Enter this code on the staff sign-in page.', { marginBottom: 20 }) +
        statBlock({ label: 'Your code', value: shown, sub: 'Works once, for an hour', variant: 'info' }) +
        paragraph('If you didn’t ask for this, don’t share the code with anyone.', { marginBottom: 0 }),
      footer: 'none',
    }),
  }
}

const A_MINUTE = 60_000

/**
 * Makes a code and emails it, once a minute at most: `generateLink` has no limit of its own. Asked
 * again sooner, nothing goes, and the code they already have still works.
 */
export async function emailCode(
  admin: SupabaseClient,
  send: (email: Email) => Promise<{ success: boolean; error?: unknown }>,
  email: string,
  now = Date.now(),
): Promise<'sent' | 'too_soon'> {
  const { data: staff, error: staffErr } = await admin.from('staff').select('account_id').eq('email', email).eq('active', true).single()
  if (staffErr) throw new Error(`staff list: ${staffErr.message}`)
  const { data: account, error: accountErr } = await admin.auth.admin.getUserById(staff.account_id)
  if (accountErr) throw new Error(`account: ${accountErr.message}`)
  const last = account.user.recovery_sent_at
  if (last && now - Date.parse(last) < A_MINUTE) return 'too_soon'

  const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email })
  if (error) throw new Error(`code: ${error.message}`)
  const code = data.properties.email_otp
  // The page takes six digits. Supabase's "Email OTP Length" decides, so say so if it moves
  if (!/^\d{6}$/.test(code)) throw new Error('code: Supabase’s Email OTP Length is no longer 6')
  const sent = await send(codeEmail(email, code))
  if (!sent.success) throw new Error('code: Resend refused the email')
  return 'sent'
}
