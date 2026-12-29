'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { FormField } from '@/components/ui/FormField'
import { Input } from '@/components/ui/Input'
import { Wordmark } from '@/components/ui/Wordmark'
import type { SignInAnswer } from '@/lib/staff/types'
import { useStaff } from './data'

const WRONG: Record<string, string> = {
  work_email: 'Use your @sportpool.io email.',
  wrong_code: 'That code didn’t work. Try the newest one.',
  not_staff: 'That account isn’t on the staff list.',
  failed: 'That didn’t work. Try again.',
}
/** The email shows 123-456, so a pasted dash can't cost the last digit. */
const codeFrom = (typed: string) => typed.replace(/\D/g, '').slice(0, 6)
const TITLE = { email: 'Staff sign-in', code: 'Check your email', authenticator: 'Authenticator code', enrol: 'Set up your authenticator', in: '' }

export function SignIn({ onIn }: { onIn: () => void }) {
  const { api } = useStaff()
  const [answer, setAnswer] = useState<SignInAnswer | null>(null)
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    let current = true
    api.signIn({ step: 'start' }).then(
      (a) => current && setAnswer(a),
      () => current && setAnswer({ step: 'email' }),
    )
    return () => {
      current = false
    }
  }, [api])

  async function send(body: Record<string, string>) {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const next = await api.signIn(body)
      setCode('')
      if (next.step === 'in') return onIn()
      // A wrong code while setting up doesn't send the picture again
      setAnswer((was) => (next.step === 'enrol' && !next.qr && was ? { ...was, error: next.error } : next))
      setError(next.error ? WRONG[next.error] : null)
      if (next.step !== answer?.step) heading.current?.focus()
    } catch {
      setError(WRONG.failed)
    } finally {
      setBusy(false)
    }
  }

  async function startOver() {
    await api.signOut().catch(() => {})
    setAnswer({ step: 'email' })
    setCode('')
    setError(null)
  }

  const step = answer?.step
  function submit(e: FormEvent) {
    e.preventDefault()
    if (step === 'email') send({ step, email })
    else if (step === 'code') send({ step, email, code })
    else send({ step: 'authenticator', code })
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-snow p-5">
      <Card className="flex w-full max-w-[26.25rem] flex-col gap-5">
        <Wordmark size={24} />
        {!answer || !step ? (
          <p role="status" className="text-muted">Loading…</p>
        ) : (
          <>
            <div>
              <h1 ref={heading} tabIndex={-1} className="t-page-title text-ink outline-none">{TITLE[step]}</h1>
              {step === 'code' && <p className="text-muted [overflow-wrap:anywhere]">If {email} is on the staff list, a 6-digit code is on its way.</p>}
              {step === 'enrol' && <p className="text-muted">Scan this with an authenticator app, then enter the code it shows.</p>}
            </div>
            {step === 'enrol' && answer.qr && (
              <div className="flex flex-col items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element -- drawn by the sign-in service, as a data address */}
                <img src={answer.qr} alt="QR code for your authenticator app" width={200} height={200} className="rounded-chip bg-white p-2" />
                <p className="t-num text-center text-13 text-ink [overflow-wrap:anywhere]">{answer.secret}</p>
              </div>
            )}
            <form onSubmit={submit} className="flex flex-col gap-4">
              {step === 'email' ? (
                <FormField label="Work email">
                  <Input type="email" autoComplete="username" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@sportpool.io" />
                </FormField>
              ) : (
                <FormField label={step === 'code' ? 'Code from the email' : 'Code from the app'}>
                  <Input
                    key={step}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    required
                    autoFocus
                    value={code}
                    onChange={(e) => setCode(codeFrom(e.target.value))}
                    className="t-num text-center text-2xl tracking-[0.4em]"
                  />
                </FormField>
              )}
              {error && <Alert variant="error" className="">{error}</Alert>}
              <Button type="submit" loading={busy} fullWidth>{step === 'email' ? 'Email me a code' : 'Continue'}</Button>
              {step !== 'email' && <Button type="button" variant="ghost" onClick={startOver}>Use a different email</Button>}
            </form>
          </>
        )}
      </Card>
    </main>
  )
}
