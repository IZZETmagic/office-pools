'use client'

import { useState } from 'react'
import { CustomizeDesign } from '@/components/pools/customize/CustomizeDesign'
import { plainCard } from '@/components/pools/customize/plainCard'
import { CUSTOMIZE_PARTS, savedFromRow } from '@/components/pools/customize/types'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { FormField } from '@/components/ui/FormField'
import { Input } from '@/components/ui/Input'
import type { DesignEditor } from '@/lib/staff/types'
import { useIsSuper } from './Act'
import { useLoad, useStaff } from './data'
import { Crumbs, Load, PageHead } from './parts'

/** The pages a pool's admin uses, for staff. Why is asked first and goes in the log with each save. */
export function DesignPages({ id, part }: { id: string; part: string }) {
  const { base, designWhy, setDesignWhy, onChanged } = useStaff()
  const boss = useIsSuper()
  const editor = useLoad<DesignEditor>(boss ? `/pool/${id}/design/edit` : null)
  const [why, setWhy] = useState('')
  if (!boss) return <p className="py-10 text-center text-muted">Only a super admin can do this.</p>
  const key = CUSTOMIZE_PARTS.find((p) => p === part) ?? null
  return (
    <Load of={editor} what="This pool">
      {(d) => (
        <>
          <Crumbs items={[{ label: 'Home', to: '' }, { label: d.name, to: `/pool/${id}` }, { label: 'Design', to: `/pool/${id}/design` }, { label: 'Edit' }]} />
          {d.archived ? (
            <Card><p className="text-muted">This pool is archived.</p></Card>
          ) : designWhy?.poolId !== id ? (
            <>
              <PageHead title="Edit the design" sub={d.name} />
              <Card>
                <form
                  className="flex max-w-md flex-col gap-4"
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (why.trim()) setDesignWhy({ poolId: id, why: why.trim() })
                  }}
                >
                  <FormField label="Why"><Input value={why} onChange={(e) => setWhy(e.target.value)} maxLength={500} autoComplete="off" autoFocus /></FormField>
                  <div><Button type="submit" disabled={!why.trim()}>Open the design</Button></div>
                </form>
              </Card>
            </>
          ) : (
            <CustomizeDesign
              key={key ?? 'menu'}
              poolId={id}
              poolName={d.name}
              poolDescription={d.description}
              memberCount={d.members}
              part={key}
              saved={savedFromRow(d.design)}
              previewCard={plainCard({ poolId: id, poolName: d.name, league: d.league, predictionMode: d.mode.predictionMode, leagueMode: d.mode.leagueMode })}
              landingAllowed
              staff={{ api: `/staff/api/pool/${id}/design/edit`, base: `${base}/pool/${id}/customize`, exit: { href: `${base}/pool/${id}/design`, label: 'Design' }, why: designWhy.why, onSaved: onChanged }}
            />
          )}
        </>
      )}
    </Load>
  )
}
