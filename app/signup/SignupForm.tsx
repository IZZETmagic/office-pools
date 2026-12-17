'use client'

import { useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { safeRedirectPath } from '@/lib/safeRedirect'
import { Alert } from '@/components/ui/Alert'
import { Input } from '@/components/ui/Input'
import { FormField } from '@/components/ui/FormField'
import { Button } from '@/components/ui/Button'
import { TERMS_VERSION } from '@/lib/termsVersion'

export function SignupForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [fullName, setFullName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle')
  const [agreedToTerms, setAgreedToTerms] = useState(false)

  const router = useRouter()
  const searchParams = useSearchParams()
  // Only a path on this site — `redirectTo` comes from the address bar (lib/safeRedirect.ts).
  const redirectTo = safeRedirectPath(searchParams.get('redirectTo'))
  const supabase = createClient()

  const checkUsername = useCallback(async (value: string) => {
    if (value.length < 3) {
      setUsernameStatus('idle')
      return
    }
    if (!/^[a-zA-Z0-9_]+$/.test(value)) {
      setUsernameStatus('idle')
      return
    }
    setUsernameStatus('checking')
    const { data } = await supabase
      .from('users')
      .select('user_id')
      .eq('username', value)
      .single()
    setUsernameStatus(data ? 'taken' : 'available')
  }, [supabase])

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    // Validate username format
    if (!username || username.length < 3 || username.length > 20) {
      setError('Username must be 3-20 characters.')
      setLoading(false)
      return
    }
    if (!/^[a-zA-Z0-9_]+$/.test(username)) {
      setError('Username can only contain letters, numbers, and underscores.')
      setLoading(false)
      return
    }
    if (usernameStatus === 'taken') {
      setError('That username is already taken.')
      setLoading(false)
      return
    }

    // Double-check availability before creating auth user
    const { data: existing } = await supabase
      .from('users')
      .select('user_id')
      .eq('username', username)
      .single()

    if (existing) {
      setUsernameStatus('taken')
      setError('That username is already taken.')
      setLoading(false)
      return
    }

    // The chosen username/full name ride inside the signup call as auth
    // metadata; the handle_new_user trigger creates the profile row with
    // them atomically. (Previously the trigger inserted an email-prefix
    // placeholder that the client patched afterwards — signups exploded
    // whenever the placeholder collided with an existing username, and a
    // failed patch stranded the user on a name they never picked.)
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          username,
          full_name: fullName,
        },
      },
    })

    if (authError) {
      setError(authError.message)
      setLoading(false)
      return
    }

    if (authData.user) {
      // Log terms agreement (non-blocking — don't prevent signup if this fails)
      try {
        await fetch('/api/terms-agreement', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          // ⚠ Never a literal. This was hardcoded to '2026-03-01' while the
          // Terms page said April 18 — so five months of consent records named
          // a version nobody had agreed to. See lib/termsVersion.ts.
          body: JSON.stringify({ terms_version: TERMS_VERSION }),
        })
      } catch (err) {
        console.error('Failed to log terms agreement:', err)
      }

      // Sync contact to Resend audience (non-blocking)
      try {
        await fetch('/api/notifications/sync-contact', { method: 'POST' })
      } catch (err) {
        console.error('Failed to sync Resend contact:', err)
      }

      router.push(redirectTo)
    }
  }

  const usernameError = username.length > 0 && username.length < 3
    ? 'Username must be at least 3 characters'
    : username.length > 0 && !/^[a-zA-Z0-9_]*$/.test(username)
    ? 'Only letters, numbers, and underscores'
    : undefined

  return (
    <>
      <h2 className="text-xl font-black tracking-tight text-ink text-center">Create your account</h2>
      <p className="text-muted text-center mb-8">Get started with your prediction pool</p>

      {error && <Alert variant="error">{error}</Alert>}

      <form onSubmit={handleSignup} className="space-y-5">
        <FormField label="Full Name">
          <Input
            autoComplete="name"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
            placeholder="John Smith"
          />
        </FormField>

        <FormField
          label="Username"
          helperText="3-20 characters, letters, numbers, and underscores only"
          error={usernameError}
        >
          <div className="relative">
            <Input
              autoComplete="username"
              type="text"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value)
                setUsernameStatus('idle')
              }}
              onBlur={() => checkUsername(username)}
              required
              maxLength={20}
              placeholder="johnsmith"
              className={usernameStatus === 'taken' ? '!border-danger-500 !focus:ring-danger-500' : ''}
            />
            {usernameStatus === 'checking' && (
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted">Checking...</span>
            )}
            {usernameStatus === 'available' && (
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-success-600 font-medium">Available ✓</span>
            )}
            {usernameStatus === 'taken' && (
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-danger-600 font-medium">Taken</span>
            )}
          </div>
        </FormField>

        <FormField label="Email">
          <Input
            autoComplete="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            placeholder="you@example.com"
          />
        </FormField>

        <FormField label="Password" helperText="At least 6 characters">
          <Input
            autoComplete="new-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
            placeholder="••••••••"
          />
        </FormField>

        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={agreedToTerms}
            onChange={(e) => setAgreedToTerms(e.target.checked)}
            className="mt-1 h-4 w-4 rounded border-border-default text-primary-text focus:ring-primary-500 cursor-pointer"
          />
          <span className="text-sm text-muted">
            I agree to the{' '}
            <Link href="/terms" className="text-primary-text hover:underline font-medium">
              Terms of Service
            </Link>{' '}
            and{' '}
            <Link href="/privacy" className="text-primary-text hover:underline font-medium">
              Privacy Policy
            </Link>
          </span>
        </label>

        <Button
          type="submit"
          fullWidth
          size="lg"
          loading={loading}
          loadingText="Creating account..."
          disabled={!agreedToTerms || usernameStatus === 'taken' || usernameStatus === 'checking'}
        >
          Sign Up
        </Button>
      </form>

      <p className="text-center text-muted mt-6">
        Already have an account?{' '}
        <Link href={redirectTo !== '/dashboard' ? `/login?redirectTo=${encodeURIComponent(redirectTo)}` : '/login'} className="text-primary-text hover:underline font-semibold">
          Sign in
        </Link>
      </p>

      <p className="text-center mt-3">
        <Link href="/" className="text-sm text-muted hover:underline">
          &larr; Back to home
        </Link>
      </p>
    </>
  )
}
