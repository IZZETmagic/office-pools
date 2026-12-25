import { Suspense } from 'react'
import type { Metadata } from 'next'
import { SignupForm } from './SignupForm'
import { InviteStrip } from '@/components/pools/InviteStrip'
import { AuthLayout } from '@/components/ui/AuthLayout'

export const metadata: Metadata = {
  title: 'Sign Up',
  description: 'Create a free SportPool account and start a prediction pool for your group in minutes.',
}

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ redirectTo?: string | string[] }> }) {
  const { redirectTo } = await searchParams
  return (
    <AuthLayout>
      <InviteStrip redirectTo={redirectTo} label="Joining" />
      <Suspense>
        <SignupForm />
      </Suspense>
    </AuthLayout>
  )
}
