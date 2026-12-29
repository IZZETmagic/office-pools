import 'server-only'
import { createClient as createPlainClient } from '@supabase/supabase-js'
import { after } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { isOnStaffList, readStaffSession, STAFF_EMAIL, type GateInput, type Staff } from './gate'
import { logStaff } from './log'
import { createStaffClient } from './session'
import type { SignInAnswer } from './types'

// =============================================================
// SIGNING IN: an emailed code, then a code from an authenticator app
// =============================================================
// The first sign-in sets the authenticator up. After 12 hours only the authenticator is asked for again.
// This is the way in, not the lock: `gate.ts` checks everything again on every call.
//
// ⚠ THE EMAIL STEP SAYS THE SAME THING EITHER WAY. It doesn't say who is on the staff, so the code is
// sent after the answer has gone and leaves no cookie behind.
// =============================================================

export type SignInDeps = {
  isStaffEmail: (email: string) => Promise<boolean>
  sendCode: (email: string) => void
  checkEmailCode: (email: string, code: string) => Promise<boolean>
  whoIsIt: () => Promise<{ account: GateInput['account']; staff: Staff | null }>
  authenticators: () => Promise<Array<{ id: string; verified: boolean }>>
  removeAuthenticator: (id: string) => Promise<void>
  addAuthenticator: () => Promise<{ id: string; qr: string; secret: string }>
  checkAuthenticator: (id: string, code: string) => Promise<boolean>
  signOut: () => Promise<void>
  record: (staff: Staff) => Promise<void>
}

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const SIX = /^\d{6}$/

export async function takeStep(d: SignInDeps, raw: unknown): Promise<SignInAnswer> {
  const body = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const email = text(body.email).toLowerCase()
  const code = text(body.code)

  if (body.step === 'email') {
    if (!STAFF_EMAIL.test(email)) return { step: 'email', error: 'work_email' }
    if (await d.isStaffEmail(email)) d.sendCode(email)
    return { step: 'code' }
  }

  if (body.step === 'code') {
    if (!STAFF_EMAIL.test(email)) return { step: 'email', error: 'work_email' }
    if (!SIX.test(code) || !(await d.checkEmailCode(email, code))) return { step: 'code', error: 'wrong_code' }
  } else if (body.step !== 'authenticator' && body.step !== 'start') {
    return { step: 'email' }
  }

  const { account, staff } = await d.whoIsIt()
  if (!account) return { step: 'email' }
  if (!isOnStaffList(account, staff)) {
    await d.signOut()
    return { step: 'email', error: 'not_staff' }
  }

  const all = await d.authenticators()
  const verified = all.find((f) => f.verified)

  if (body.step === 'authenticator') {
    const using = verified ?? all[0]
    if (using) {
      if (!SIX.test(code) || !(await d.checkAuthenticator(using.id, code))) {
        return { step: verified ? 'authenticator' : 'enrol', error: 'wrong_code' }
      }
      await d.record(staff!)
      return { step: 'in' }
    }
  }

  if (verified) return { step: 'authenticator' }
  // One left from a set-up nobody finished would stop a new one being added
  for (const f of all) await d.removeAuthenticator(f.id)
  const { qr, secret } = await d.addAuthenticator()
  return { step: 'enrol', qr, secret }
}

const must = (what: string, error: { message: string } | null) => {
  if (error) throw new Error(`${what}: ${error.message}`)
}

export async function realDeps(): Promise<SignInDeps> {
  const client = await createStaffClient()
  const admin = createAdminClient()
  return {
    async isStaffEmail(email) {
      const { data, error } = await admin.from('staff').select('account_id').eq('email', email).eq('active', true).maybeSingle()
      must('staff list', error)
      return !!data
    },
    sendCode(email) {
      after(async () => {
        const plain = createPlainClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
          auth: { persistSession: false, autoRefreshToken: false, flowType: 'implicit' },
        })
        const { error } = await plain.auth.signInWithOtp({ email, options: { shouldCreateUser: false } })
        if (error) console.error('[staff] sign-in code not sent:', error.message)
      })
    },
    async checkEmailCode(email, code) {
      const { error } = await client.auth.verifyOtp({ email, token: code, type: 'email' })
      return !error
    },
    async whoIsIt() {
      const { account, staff } = await readStaffSession(client)
      return { account, staff }
    },
    async authenticators() {
      const { data, error } = await client.auth.mfa.listFactors()
      must('authenticators', error)
      return data!.all.filter((f) => f.factor_type === 'totp').map((f) => ({ id: f.id, verified: f.status === 'verified' }))
    },
    async removeAuthenticator(factorId) {
      must('authenticator', (await client.auth.mfa.unenroll({ factorId })).error)
    },
    async addAuthenticator() {
      const { data, error } = await client.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Staff portal', issuer: 'SportPool staff' })
      if (error) throw new Error(`authenticator: ${error.message}`)
      return { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret }
    },
    async checkAuthenticator(factorId, code) {
      return !(await client.auth.mfa.challengeAndVerify({ factorId, code })).error
    },
    async signOut() {
      await client.auth.signOut({ scope: 'local' })
    },
    record: (staff) => logStaff(admin, { staff, kind: 'sign_in', summary: 'Signed in' }),
  }
}
