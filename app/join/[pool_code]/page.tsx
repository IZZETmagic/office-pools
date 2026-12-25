import type { Metadata } from 'next'
import { headers } from 'next/headers'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient, createAdminClient } from '@/lib/supabase/server'
import { poolJoinability } from '@/lib/poolStatus'
import { inviteWords } from '@/lib/pools/inviteWords'
import { readInvite } from '@/lib/pools/invite'
import { serverViewerClock } from '@/lib/viewerClock'
import { JoinPoolClient } from './JoinPoolClient'

export const dynamic = 'force-dynamic'

// A pool's invite link. Public since 2026-12-24 (Ryan): it shows the pool first and asks for an account
// only when someone presses Join. It used to send everyone signed out to a bare "Sign In".

type Params = { params: Promise<{ pool_code: string }> }

/** Out of search: a link is for the people it was sent to. (No images: the picture file sets those.) */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const code = (await params).pool_code.toUpperCase()
  const robots = { index: false, follow: false }
  const invite = await readInvite(code)
  if (!invite) return { title: 'Pool not found', robots }
  const { title, invitation, description } = inviteWords(invite.pool)
  return {
    title,
    description,
    robots,
    openGraph: { title: invitation, description, url: `/join/${code}`, type: 'website' },
    twitter: { card: 'summary_large_image', title: invitation, description },
  }
}

export default async function JoinPage({ params }: Params) {
  const code = (await params).pool_code.toUpperCase()
  const supabase = await createClient()
  const [
    {
      data: { user },
    },
    invite,
  ] = await Promise.all([supabase.auth.getUser(), readInvite(code)])

  if (!invite) return <NotFound code={code} />

  if (user) {
    const { data: userData } = await supabase.from('users').select('user_id').eq('auth_user_id', user.id).single()
    if (!userData) redirect('/dashboard')

    const { data: membership, error } = await createAdminClient()
      .from('pool_members')
      .select('member_id')
      .eq('pool_id', invite.pool.poolId)
      .eq('user_id', userData.user_id)
      .maybeSingle()
    if (error) throw new Error(`[invite] membership: ${error.message}`)
    // Already in it: the invite has nothing to ask.
    if (membership) redirect(`/pools/${invite.pool.poolId}`)
  }

  return (
    <JoinPoolClient
      // ⚠ The description is the admin's own words to their people, and can hold anything (a phone
      // number, how to pay). Someone signed out never gets it, in the page or in what the page is sent.
      pool={user ? invite.pool : { ...invite.pool, description: null }}
      signedIn={!!user}
      closedReason={poolJoinability({ status: invite.status, accepting_members: invite.acceptingMembers }).reason}
      serverClock={serverViewerClock((await headers()).get('x-vercel-ip-timezone'))}
    />
  )
}

function NotFound({ code }: { code: string }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-secondary px-4">
      <div className="max-w-md w-full text-center">
        <div className="text-5xl mb-4">&#9917;</div>
        <h1 className="text-2xl font-bold text-neutral-900 mb-2">Pool Not Found</h1>
        <p className="text-neutral-500 mb-6">
          The pool code &ldquo;{code}&rdquo; doesn&apos;t match any pool. Check the link and try again.
        </p>
        <Link
          href="/pools"
          className="inline-flex items-center justify-center px-5 py-2.5 rounded-chip bg-primary-fill text-on-primary font-semibold hover:bg-primary-fill-pressed transition-colors"
        >
          Browse Pools
        </Link>
      </div>
    </div>
  )
}
