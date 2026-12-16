import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { safeRedirectPath } from '@/lib/safeRedirect'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  // ⚠ ONLY A PATH ON THIS SITE. This used to be `${origin}${next}`, so `next=.evil.com` became
  // `https://sportpool.io.evil.com` and `next=@evil.com` `https://sportpool.io@evil.com` — another
  // host, right after a real sign-in (second full review, R2-11). `new URL` with a checked path
  // cannot change the origin.
  const next = safeRedirectPath(searchParams.get('next'))

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      return NextResponse.redirect(new URL(next, origin))
    }
  }

  // If code exchange fails, redirect to an error page
  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`)
}
