'use client'

// =============================================================
// Your season in a league pool, read when the Form tab is open.
// =============================================================
// GET /api/pools/:id/entries/:entryId/form, and `?matchweek=N` for one opened week. Nothing here is
// loaded with the pool page.
//
// ⭐ IT FOLLOWS THE LEADERBOARD. `moved` changes whenever the page's own standings or scores do
// (`formMoved`), and the season is read again a few seconds later: the same wait and spread the page
// uses for its other live reads, so one goal does not send every viewer to the server in one second.
//
// ⚠ A FAILED RE-READ KEEPS THE LAST GOOD NUMBERS; only a failed first read says so.
// =============================================================

import { useCallback, useEffect, useRef, useState } from 'react'

import type { FormFixture, LeagueForm } from '@/lib/league/formTab'
import type { FormTrophies } from '@/lib/league/trophies'

async function readJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: 'no-store' })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return (await res.json()) as T
}

export function useLeagueForm(
  poolId: string,
  entryId: string,
  moved: string,
): { form: LeagueForm | null; trophies: FormTrophies | null; failed: boolean; retry: () => void } {
  const url = `/api/pools/${poolId}/entries/${entryId}/form`
  // Kept with the address it came from, so another entry never shows this one's season.
  const [got, setGot] = useState<{ url: string; form: LeagueForm | null; trophies: FormTrophies | null } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const shownUrl = useRef<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const rereading = shownUrl.current === url
    const timer = setTimeout(
      () => {
        readJson<{ form: LeagueForm; trophies: FormTrophies | null }>(url)
          .then(({ form, trophies }) => {
            if (cancelled) return
            shownUrl.current = url
            setGot({ url, form, trophies })
          })
          .catch((e) => {
            console.error('[league form] failed:', e)
            if (!cancelled && !rereading) setGot({ url, form: null, trophies: null })
          })
      },
      rereading ? 1500 + Math.random() * 4000 : 0,
    )
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [url, moved, attempt])

  const mine = got?.url === url ? got : null
  return {
    form: mine?.form ?? null,
    trophies: mine?.trophies ?? null,
    failed: mine !== null && mine.form === null,
    retry: useCallback(() => {
      setGot(null)
      setAttempt((n) => n + 1)
    }, []),
  }
}

/**
 * One opened week's matches.
 *
 * ⚠ A SETTLED WEEK IS KEPT, ONE IN PLAY IS NOT: it is read again with each new `form`, showing the last
 * answer until the next arrives, and once more after it settles.
 */
export function useFormWeek(
  poolId: string,
  entryId: string,
  matchweek: number | null,
  form: LeagueForm | null,
): { fixtures: FormFixture[] | null; failed: boolean; retry: () => void } {
  const [kept, setKept] = useState<Map<string, { fixtures: FormFixture[]; final: boolean }>>(new Map())
  const [failedKey, setFailedKey] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const keptRef = useRef(kept)
  useEffect(() => { keptRef.current = kept }, [kept])

  const live = form?.weeks.find((w) => w.matchweek === matchweek)?.live ?? false
  const key = matchweek === null ? null : `${poolId}/${entryId}/${matchweek}`
  const version = live ? form : null

  useEffect(() => {
    if (key === null) return
    const had = keptRef.current.get(key)
    if (had?.final) return
    let cancelled = false
    readJson<{ fixtures: FormFixture[] }>(`/api/pools/${poolId}/entries/${entryId}/form?matchweek=${matchweek}`)
      .then(({ fixtures }) => {
        if (cancelled) return
        setKept((prev) => new Map(prev).set(key, { fixtures, final: !live }))
        setFailedKey((k) => (k === key ? null : k))
      })
      .catch((e) => {
        console.error('[league form] week failed:', e)
        if (!cancelled && !had) setFailedKey(key)
      })
    return () => { cancelled = true }
  }, [poolId, entryId, matchweek, key, live, version, attempt])

  return {
    fixtures: key === null ? null : kept.get(key)?.fixtures ?? null,
    failed: key !== null && failedKey === key,
    retry: useCallback(() => {
      setFailedKey(null)
      setAttempt((n) => n + 1)
    }, []),
  }
}
