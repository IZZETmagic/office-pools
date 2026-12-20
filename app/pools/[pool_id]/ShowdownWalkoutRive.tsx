'use client'

// =============================================================
// FIGHT NIGHT — the Showdown walk-out, played by Rive
// =============================================================
// The walk-out from drafts/2026-12-16_showdown_walkout_review/review.md, built
// as one Rive file (assets/showdown-walkout-rive/) that the app plays too.
// Ryan, 2026-12-19: "I want to put the whole thing live."
//
//   doors → blue corner (you) → three announcer lines (them, unnamed) →
//   breath → hit (the name) → face-off → the held end card
//
// ## ⚠⚠ EVERY VALUE IS SET BEFORE THE FIRST FRAME
//
// The file carries an example duel (Priya v Sarah) in its default instance.
// Binding after `play()` would flash those names at a real member, so nothing
// plays until the lines, both faces and the file are all in hand: a NEW view
// model instance is filled, bound, and only then started.
//
// ## ⚠ IT GATES NOTHING
//
// Run the disclosure gate's tooltip test: "Press Reveal to watch your duel
// walk out" passes. Skip is on screen until the face-off, a tap anywhere does
// the same, and closing counts as watching however you close it. The lines
// are facts from revealed picks; nothing here is random (gate 5).
//
// ## ⚠ A TAP NEVER CLOSES IT
//
// The app's walk-out closed on a stray tap and stamped the once-only marker,
// losing the reveal for good (review finding). Here a tap can only SKIP to the
// face-off; closing takes Done, or Escape once the face-off is up.
//
// ## Fallbacks
//
// - The lines cannot be fetched: the walk-out cuts straight to the face-off,
//   rather than playing three empty beats.
// - Rive cannot load (no WebGL2, a failed fetch): `fallback` renders the
//   previous walk-out, so nobody is left on a black screen.
// - Reduced motion: straight to the face-off.
// =============================================================

import {
  Alignment,
  Fit,
  Layout,
  RuntimeLoader,
  decodeImage,
  useRive,
  type ViewModelInstance,
} from '@rive-app/react-webgl2'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'

import type { AvatarPerson } from '@/components/ui/Avatar'
import { useAvatarAssets } from '@/components/avatar/useAvatarAssets'
import type { AvatarAssets } from '@/lib/avatar/compose'
import { WALKOUT_AVATAR_PX, WALKOUT_INITIALS, walkoutAvatarSvg } from '@/lib/avatar/walkoutAvatar'
import { getInitials } from '@/lib/design/initials'
import { walkoutStrings, type WalkoutSideFacts } from '@/lib/league/walkoutCard'

/**
 * ⚠ SELF-HOSTED, AND THE VERSION IN THE NAME MUST MATCH THE PACKAGE. The
 * runtime's JavaScript and its wasm are one build; a mismatch fails at load.
 * `walkoutRive.guard.test.ts` holds this file to node_modules.
 */
export const RIVE_WASM_URL = '/rive/rive-webgl2-2.61.0.wasm'
/** Versioned, so a new cut of the file is never served from a stale cache. */
export const WALKOUT_RIV_URL = '/showdown/walkout-v2.riv'

RuntimeLoader.setWasmUrl(RIVE_WASM_URL)

/** The artboard's own size — the scene is laid out for a 390 × 844 phone. */
const ARTBOARD = { w: 390, h: 844 }
/** How long the announcer gets before the walk-out goes without its lines. */
const LINES_TIMEOUT_MS = 4000
/** How long the whole set-up may take before the fallback walk-out plays. */
const START_TIMEOUT_MS = 8000

export type WalkoutSide = WalkoutSideFacts & {
  person: AvatarPerson
  /** `users.avatar_build`, raw. Null → initials on the corner's disc. */
  avatarBuild: unknown
}

type Phase = 'loading' | 'playing' | 'faceoff' | 'hold'

function subscribeViewport(onChange: () => void) {
  window.addEventListener('resize', onChange)
  return () => window.removeEventListener('resize', onChange)
}

/** The member's face as PNG bytes, at the size the file expects. */
async function avatarPng(side: WalkoutSide, assets: AvatarAssets | null): Promise<Uint8Array> {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = WALKOUT_AVATAR_PX
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no 2d context')

  const svg = assets ? walkoutAvatarSvg(side.avatarBuild, assets) : null
  if (svg) {
    const img = new Image()
    img.decoding = 'async'
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
    await img.decode()
    ctx.drawImage(img, 0, 0, WALKOUT_AVATAR_PX, WALKOUT_AVATAR_PX)
  } else {
    // No face built: their initials, on the corner's disc the file draws.
    const family = getComputedStyle(document.body).fontFamily || 'sans-serif'
    ctx.font = `900 ${WALKOUT_INITIALS.fontPx}px ${family}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = WALKOUT_INITIALS.ink
    ctx.fillText(
      getInitials(side.person.full_name, side.person.username),
      WALKOUT_INITIALS.centreX,
      WALKOUT_INITIALS.centreY,
    )
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('could not encode the avatar')
  return new Uint8Array(await blob.arrayBuffer())
}

/** The server's three lines, or null — never throws, never waits forever. */
async function fetchLines(poolId: string, duelId: string): Promise<[string, string, string] | null> {
  const ac = new AbortController()
  const timer = window.setTimeout(() => ac.abort(), LINES_TIMEOUT_MS)
  try {
    const res = await fetch(`/api/pools/${poolId}/walkout?duel=${encodeURIComponent(duelId)}`, {
      cache: 'no-store',
      signal: ac.signal,
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const body = (await res.json()) as { lines: [string, string, string] | null }
    return body.lines
  } catch (e) {
    console.error('[walkout] lines unavailable —', (e as Error).message)
    return null
  } finally {
    window.clearTimeout(timer)
  }
}

export default function ShowdownWalkoutRive({
  poolId,
  duelId,
  matchweek,
  you,
  them,
  onClose,
  onMakePicks,
  fallback,
  previewLines,
}: {
  poolId: string
  duelId: string
  matchweek: number
  you: WalkoutSide
  them: WalkoutSide
  /** Closing counts as watching, however it happens. */
  onClose: () => void
  /** The end card's main action. Absent → only Done. */
  onMakePicks?: () => void
  /** The previous walk-out, rendered if Rive cannot play here. */
  fallback: React.ReactNode
  /**
   * DEV HARNESS ONLY: lines to play instead of asking the server, whose
   * guards (rightly) refuse a made-up duel. Never passed by the pool page.
   */
  previewLines?: readonly [string, string, string]
}) {
  const [phase, setPhase] = useState<Phase>('loading')
  const [failed, setFailed] = useState(false)
  /** What a screen reader hears as each beat lands — the canvas says nothing. */
  const [spoken, setSpoken] = useState('')
  const vmiRef = useRef<ViewModelInstance | null>(null)
  const started = useRef(false)
  const lineIdx = useRef(0)
  /**
   * ⚠ UNMOUNT ONLY. The set-up below runs once (`started`), so it must not be
   * cancelled by a dependency changing under it — `you` and `them` are fresh
   * objects on every parent render, and a cancel there would leave the
   * walk-out loaded and never started.
   */
  const unmounted = useRef(false)
  // ⚠ RESET ON MOUNT TOO. React's development mode mounts, unmounts and
  // remounts every component; a flag that is only ever set would read
  // "unmounted" for the rest of the real mount, and the walk-out would load
  // and never start.
  useEffect(() => {
    unmounted.current = false
    return () => { unmounted.current = true }
  }, [])

  const { assets, error: assetsError } = useAvatarAssets(you.avatarBuild != null || them.avatarBuild != null)

  const { rive, RiveComponent } = useRive({
    src: WALKOUT_RIV_URL,
    artboard: 'Walkout',
    stateMachine: 'Walkout Machine',
    autoplay: false,
    autoBind: false,
    layout: new Layout({ fit: Fit.Contain, alignment: Alignment.Center }),
    onLoadError: () => setFailed(true),
  })

  // ---- prepare, then play ------------------------------------------------
  // The lines and the faces are fetched while the file loads; the first frame
  // waits for all three.
  const [lines, setLines] = useState<[string, string, string] | null | undefined>(
    () => (previewLines ? ([...previewLines] as [string, string, string]) : undefined),
  )
  useEffect(() => {
    if (previewLines) return
    let live = true
    fetchLines(poolId, duelId).then((l) => { if (live) setLines(l) })
    return () => { live = false }
  }, [poolId, duelId, previewLines])

  const needsAssets = you.avatarBuild != null || them.avatarBuild != null
  const assetsSettled = !needsAssets || assets !== null || assetsError !== null

  useEffect(() => {
    if (!rive || lines === undefined || !assetsSettled || started.current) return
    started.current = true
    ;(async () => {
      const vm = rive.viewModelByName('Walkout')
      if (!vm) throw new Error('the file has no Walkout view model')
      const vmi = vm.instance()
      vmiRef.current = vmi

      const strings = walkoutStrings(matchweek, you, them, lines)
      for (const [key, value] of Object.entries(strings)) {
        const prop = vmi.string(key)
        if (!prop) throw new Error(`the file has no "${key}"`)
        prop.value = value
      }

      const [youPng, themPng] = await Promise.all([avatarPng(you, assets), avatarPng(them, assets)])
      for (const [key, bytes] of [['youAvatar', youPng], ['themAvatar', themPng]] as const) {
        const image = await decodeImage(bytes)
        const prop = vmi.image(key)
        if (!prop) throw new Error(`the file has no "${key}"`)
        prop.value = image
        image.unref()
      }
      if (unmounted.current) return

      vmi.trigger('cueLine')?.on(() => {
        const l = lines?.[lineIdx.current++]
        if (l) setSpoken(l)
      })
      vmi.trigger('cueHit')?.on(() => setSpoken(`Your opponent: ${them.name}`))
      vmi.trigger('cueFaceoff')?.on(() => setPhase((p) => (p === 'hold' ? p : 'faceoff')))
      vmi.trigger('cueHold')?.on(() => setPhase('hold'))

      rive.bindViewModelInstance(vmi)
      rive.play()
      setPhase('playing')

      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      // ⚠ NO LINES, NO LINE BEATS. Three empty beats would be eleven seconds of
      // a silhouette saying nothing; the face-off still names them.
      if (reduced || !lines) {
        vmi.trigger('skip')?.trigger()
        setPhase('faceoff')
        if (!lines) setSpoken(`Your opponent: ${them.name}`)
      }
    })().catch((e) => {
      console.error('[walkout] could not start —', (e as Error).message)
      if (!unmounted.current) setFailed(true)
    })
  }, [rive, lines, assetsSettled, assets, matchweek, you, them])

  /**
   * ⚠ A WATCHDOG, BECAUSE A BLACK SCREEN IS A TRAP. Before the first frame
   * there is no Skip and no Done, so a load that neither finishes nor errors
   * (a hung fetch, a runtime that never calls back) would hold the member on
   * an empty dark page. Past this, the previous walk-out takes over.
   */
  useEffect(() => {
    if (phase !== 'loading') return
    const t = window.setTimeout(() => {
      console.error('[walkout] did not start in time — falling back')
      setFailed(true)
    }, START_TIMEOUT_MS)
    return () => window.clearTimeout(t)
  }, [phase])

  const skip = useCallback(() => {
    if (phase !== 'playing') return
    vmiRef.current?.trigger('skip')?.trigger()
    setPhase('faceoff')
    setSpoken(`Your opponent: ${them.name}`)
  }, [phase, them.name])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      if (phase === 'playing') skip()
      else onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, skip, onClose])

  // ⚠ THE SCENE IS A PORTRAIT COLUMN, CENTRED, ON ITS OWN GROUND. On a wide
  // window the column's edges fade into the page so the arena does not end in
  // a hard line; on a phone the column is the screen.
  const vw = useSyncExternalStore(subscribeViewport, () => window.innerWidth, () => ARTBOARD.w)
  const vh = useSyncExternalStore(subscribeViewport, () => window.innerHeight, () => ARTBOARD.h)
  const column = useMemo(() => {
    const width = Math.min(vw, (vh * ARTBOARD.w) / ARTBOARD.h)
    return { width, height: (width * ARTBOARD.h) / ARTBOARD.w, wide: vw - width > 24 }
  }, [vw, vh])

  if (failed) return <>{fallback}</>

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Matchweek ${matchweek} walk-out`}
      className="fixed inset-0 z-50 overflow-hidden select-none flex items-center justify-center"
      style={{ backgroundColor: '#070A14' }}
      onClick={phase === 'playing' ? skip : undefined}
    >
      <div
        className="relative"
        style={{
          width: column.width,
          height: column.height,
          maskImage: column.wide
            ? 'linear-gradient(to right, transparent, #000 7%, #000 93%, transparent)'
            : undefined,
          WebkitMaskImage: column.wide
            ? 'linear-gradient(to right, transparent, #000 7%, #000 93%, transparent)'
            : undefined,
        }}
      >
        <RiveComponent className="absolute inset-0" aria-hidden />
      </div>

      {/* The end card sits on the column's empty lower half. */}
      {phase === 'hold' && (
        <div
          className="absolute left-1/2 -translate-x-1/2 flex flex-col gap-3 animate-fade-up"
          style={{ top: `calc(50% + ${column.height * 0.12}px)`, width: Math.min(column.width - 48, 342) }}
          onClick={(e) => e.stopPropagation()}
        >
          {onMakePicks && (
            <button
              onClick={() => { onMakePicks(); onClose() }}
              className="w-full rounded-chip bg-white text-[#070A14] font-extrabold py-3.5"
            >
              Make your picks
            </button>
          )}
          <button
            onClick={onClose}
            className="w-full rounded-chip bg-white/10 hover:bg-white/15 text-white font-bold py-3.5"
          >
            Done
          </button>
        </div>
      )}

      {phase === 'playing' && (
        <button
          onClick={(e) => { e.stopPropagation(); skip() }}
          className="absolute top-6 right-6 rounded-chip px-4 py-2 text-sm font-bold text-white/70 hover:text-white bg-white/10"
        >
          Skip
        </button>
      )}

      <p className="sr-only" aria-live="polite">{spoken}</p>
    </div>
  )
}
