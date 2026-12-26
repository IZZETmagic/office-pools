'use client'

import { useState } from 'react'

import { LeagueFormTab } from '@/components/pools/form/LeagueFormTab'
import { Card } from '@/components/ui/Card'
import { useFormWeek, useLeagueForm } from './useLeagueForm'

/**
 * The Form tab of a Pick'em or Showdown pool: loads your season, and an opened week's matches.
 * `moved` is `formMoved` of the page's standings and scores; when it changes, the season is read again.
 */
export function LeagueFormPane({ poolId, entryId, moved }: { poolId: string; entryId: string; moved: string }) {
  const { form, trophies, failed, retry } = useLeagueForm(poolId, entryId, moved)
  const [matchweek, setMatchweek] = useState<number | null>(null)
  const week = useFormWeek(poolId, entryId, matchweek, form)

  if (failed) {
    return (
      <Card>
        <div className="flex items-center justify-between gap-3 py-2">
          <p className="text-14 font-medium text-muted">Couldn’t load your form.</p>
          <button type="button" onClick={retry} className="shrink-0 text-14 font-bold text-primary-text">Try again</button>
        </div>
      </Card>
    )
  }
  if (!form) {
    return (
      <div className="flex items-center justify-center py-12" role="status" aria-label="Loading">
        <div className="h-8 w-8 animate-spin rounded-pill border-b-2 border-primary-600" />
      </div>
    )
  }
  return (
    <LeagueFormTab
      form={form}
      trophies={trophies}
      open={{ matchweek, fixtures: week.fixtures, failed: week.failed, onOpen: setMatchweek, onRetry: week.retry }}
    />
  )
}
