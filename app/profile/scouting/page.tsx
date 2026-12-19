// Profile → Scouting Report (Profile hub step 3, 2026-12-19). How you pick, across every league
// pool you've played in: club bias, your tendencies against what actually happened, and how often
// you go against the crowd. The app's twin is mobile/app/profile/scouting.tsx; the report is
// components/scouting/SelfScoutReport.tsx, read by the same code as GET /api/me/scouting.
//
// ⚠ The pool facts (standing, accuracy, form) stay in each pool's own dossier — "how someone picks
// is a lifetime trait, how they are doing is a pool fact".

import Link from 'next/link'

import { PersonFace } from '@/components/avatar/PersonFace'
import { SelfScoutReport } from '@/components/scouting/SelfScoutReport'
import { doorById } from '@/lib/profile/doors'
import { readSelfScoutDossier, type SelfScoutDossier } from '@/lib/scouting/selfScout'
import { createAdminClient } from '@/lib/supabase/server'
import { DoorPage } from '../_doors/DoorPage'
import { readMe } from '../_doors/readMe'

export default async function ScoutingReportPage() {
  const { me } = await readMe()

  let dossier: SelfScoutDossier | null = null
  try {
    dossier = await readSelfScoutDossier(createAdminClient(), me.user_id)
  } catch (e) {
    console.error('[profile/scouting] read failed —', (e as Error).message)
  }

  const lifetime = dossier?.lifetime
  const detail = lifetime
    ? `All time · ${lifetime.pools} league pool${lifetime.pools === 1 ? '' : 's'}` +
      (lifetime.competitions > 1 ? ` · ${lifetime.competitions} competitions` : '')
    : null

  return (
    <DoorPage door={doorById('scouting')} isSuperAdmin={me.is_super_admin} subtitle="How you pick, across every league pool">
      <div className="flex flex-col gap-4">
        {/* The app's scout header: the subject's face and name, and what the report is counted over. */}
        <div className="flex items-center gap-3 rounded-card bg-surface border border-border-subtle px-4 py-3.5">
          <PersonFace
            person={{
              user_id: me.user_id,
              full_name: me.full_name,
              username: me.username,
              avatar_colour: me.avatar_colour,
              avatar_build: me.avatar_build,
            }}
            size={40}
          />
          <div className="min-w-0">
            <p className="truncate text-20 font-black text-ink">{me.full_name ?? me.username}</p>
            {detail ? <p className="text-12 font-medium text-muted">{detail}</p> : null}
          </div>
        </div>

        {dossier ? (
          <SelfScoutReport dossier={dossier} />
        ) : (
          <Link
            href="/profile/scouting"
            className="flex flex-col items-center gap-2 rounded-card bg-surface border border-border-subtle py-7 hover:bg-mist/40 transition-colors"
          >
            <span className="text-16 font-bold text-ink">Couldn&apos;t load your scouting report</span>
            <span className="text-12 font-medium text-muted">Try again</span>
          </Link>
        )}
      </div>
    </DoorPage>
  )
}
