import { Suspense } from 'react'
import type { Metadata } from 'next'
import { LoginForm } from './LoginForm'
import { InviteStrip } from '@/components/pools/InviteStrip'
import { AuthLayout } from '@/components/ui/AuthLayout'

export const metadata: Metadata = {
  title: 'Sign In',
  description: 'Sign in to your SportPool account to manage your prediction pools.',
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ redirectTo?: string | string[] }> }) {
  const { redirectTo } = await searchParams
  return (
    <AuthLayout>
      <InviteStrip redirectTo={redirectTo} label="Invited to" />
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthLayout>
  )
}
