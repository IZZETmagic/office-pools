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
import { walkoutColours } from '@/lib/league/walkoutColours'

/**
 * ⚠ SELF-HOSTED, AND THE VERSION IN THE NAME MUST MATCH THE PACKAGE. The
 * runtime's JavaScript and its wasm are one build; a mismatch fails at load.
 * `walkoutRive.guard.test.ts` holds this file to node_modules.
 */
export const RIVE_WASM_URL = '/rive/rive-webgl2-2.61.0.wasm'
/** Versioned, so a new cut of the file is never served from a stale cache. */
export const WALKOUT_RIV_URL = '/showdown/walkout-v2.riv'

RuntimeLoader.setWasmUrl(RIVE_WASM_URL)

/**
 * The file's two stages. Ryan, 2026-12-19: on a desktop, keep the phone's
 * walk-out "the same, just use the space better" — so `Walkout Wide` is the
 * phone stage, unchanged and scaled 1.2, in the middle of an arena (crowd,
 * spotlights, corner glows) that runs the width of a landscape window.
 *
 * `endCard` is where the buttons go, in the stage's own units: under the tale
 * of the tape, on the stage's empty lower half.
 */
const STAGES = {
  phone: { artboard: 'Walkout', w: 390, h: 844, endCard: { x: 195, y: 523, w: 342 } },
  wide: { artboard: 'Walkout Wide', w: 1440, h: 900, endCard: { x: 720, y: 641, w: 410 } },
} as const
/** Landscape from here: a laptop, a monitor, a tablet on its side. */
const WIDE_FROM_ASPECT = 1.2
/**
 * Past this the wide stage is letterboxed rather than cropped, so an
 * ultra-wide monitor or a phone on its side never cuts off the header.
 */
const COVER_UNTIL_ASPECT = 2
/** How long the announcer gets before the walk-out goes without its lines. */
const LINES_TIMEOUT_MS = 4000
/** How long the whole set-up may take before the fallback walk-out plays. */
const START_TIMEOUT_MS = 8000

export type WalkoutSide = WalkoutSideFacts & {
  /** The entry, which the duel colour rule keys on — every viewer agrees on it. */
  entryId: string
  /** `avatar_colour` on here is the colour they picked; the walk-out paints their side in it. */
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

  /**
   * Which stage, and how it fills the window — chosen once, when the walk-out
   * opens. ⚠ Not on resize: the runtime cannot swap artboards mid-play, and a
   * walk-out restarting because a window was dragged is worse than one drawn
   * at the shape it opened in.
   */
  const [{ stage, cover }] = useState(() => {
    const aspect = window.innerWidth / window.innerHeight
    const wide = aspect >= WIDE_FROM_ASPECT
    return { stage: wide ? STAGES.wide : STAGES.phone, cover: wide && aspect <= COVER_UNTIL_ASPECT }
  })

  const { rive, RiveComponent } = useRive({
    src: WALKOUT_RIV_URL,
    artboard: stage.artboard,
    // Both stages run the same machine, on the same view model.
    stateMachine: 'Walkout Machine',
    autoplay: false,
    autoBind: false,
    layout: new Layout({ fit: cover ? Fit.Cover : Fit.Contain, alignment: Alignment.Center }),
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

      // ⚠ EACH SIDE IN ITS MEMBER'S OWN COLOUR, resolved for the pair by the
      // duel colour rule (Ryan, 2026-12-20). The file keeps the opponent's
      // side neutral until the hit, so setting theirs now reveals nothing.
      const colours = walkoutColours(
        { entryId: you.entryId, userId: you.person.user_id, chosen: you.person.avatar_colour },
        { entryId: them.entryId, userId: them.person.user_id, chosen: them.person.avatar_colour },
      )
      for (const [key, value] of Object.entries(colours)) {
        const prop = vmi.color(key)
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

  // Where the stage lands in the window, so the end card can sit on it.
  // ⚠ The phone stage in a window wider than itself (a tablet upright) is a
  // centred column whose edges fade into the page; the wide stage fills.
  const vw = useSyncExternalStore(subscribeViewport, () => window.innerWidth, () => stage.w)
  const vh = useSyncExternalStore(subscribeViewport, () => window.innerHeight, () => stage.h)
  const frame = useMemo(() => {
    const k = cover ? Math.max(vw / stage.w, vh / stage.h) : Math.min(vw / stage.w, vh / stage.h)
    const width = stage.w * k
    const height = stage.h * k
    return {
      k, width, height,
      left: (vw - width) / 2,
      top: (vh - height) / 2,
      fadeEdges: stage === STAGES.phone && vw - width > 24,
    }
  }, [vw, vh, stage, cover])
  const fade = 'linear-gradient(to right, transparent, #000 7%, #000 93%, transparent)'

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
        className={stage === STAGES.wide ? 'absolute inset-0' : 'relative'}
        style={stage === STAGES.wide ? undefined : {
          width: frame.width,
          height: frame.height,
          maskImage: frame.fadeEdges ? fade : undefined,
          WebkitMaskImage: frame.fadeEdges ? fade : undefined,
        }}
      >
        <RiveComponent className="absolute inset-0" aria-hidden />
      </div>

      {/* The end card sits on the stage's empty lower half, under the tape. */}
      {phase === 'hold' && (
        <div
          className="absolute -translate-x-1/2 flex flex-col gap-3 animate-fade-up"
          style={{
            left: frame.left + stage.endCard.x * frame.k,
            top: frame.top + stage.endCard.y * frame.k,
            width: stage.endCard.w * frame.k,
          }}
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
