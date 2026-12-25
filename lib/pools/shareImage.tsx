import 'server-only'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import { getCompetitionMark } from '@/lib/design/competitionMark'
import { designLook, designText, type DesignLook } from '@/lib/pools/design'
import { landingLook, type LandingShare } from '@/lib/pools/landingView'
import type { ShareLook } from '@/lib/pools/landingData'

// =============================================================
// The share picture for a landing page, 1200 × 630 (Customize Design step 8)
// =============================================================
// Mockup: Customize Design canvas → Share preview. The pool's colours as a gradient, its logo on a
// white tile (an emoji, the league's mark or a letter on a light one — the cards' order), the
// game's words, how many play, and SportPool. A page that isn't live gets SportPool's own picture,
// so a switched-off or finished pool's link shows nothing of it.
//
// next/og draws with flexbox only; fonts are Nunito 800/900 (OFL, assets/fonts), read once.
//
// ⚠ A LIGHT DESIGN (dark words, light designs step 4, 2026-12-23): the words, the tile and the
// wordmark take the design's look, its gradient its own deep end, and the league's white mark sits
// on a tile of the design's dark words. A design with white words draws exactly as before.
// =============================================================

export const SHARE_SIZE = { width: 1200, height: 630 }

const fonts = Promise.all([
  readFile(join(process.cwd(), 'assets/fonts/Nunito-ExtraBold.ttf')),
  readFile(join(process.cwd(), 'assets/fonts/Nunito-Black.ttf')),
]).then(([extraBold, black]) => [
  { name: 'Nunito', data: extraBold, style: 'normal' as const, weight: 800 as const },
  { name: 'Nunito', data: black, style: 'normal' as const, weight: 900 as const },
])

const APP_URL = () => (process.env.NEXT_PUBLIC_APP_URL || 'https://sportpool.io').replace(/\/$/, '')

/** A darker stop for the gradient: the main colour at 45% brightness. */
function deep(hex: string): string {
  const n = parseInt(hex.replace('#', ''), 16)
  const ch = (shift: number) => Math.round(((n >> shift) & 255) * 0.45)
  return `#${[16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join('')}`
}

/**
 * A picture as a data URI, or null. Only PNG, JPEG and SVG (what the renderer draws), only under
 * 1.5 MB, and never longer than 3 s — a missing picture falls back, it never fails the image.
 */
async function dataUri(url: string | null): Promise<string | null> {
  if (!url) return null
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) })
    const type = (res.headers.get('content-type') ?? '').split(';')[0].trim()
    if (!res.ok || !['image/png', 'image/jpeg', 'image/svg+xml'].includes(type)) return null
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.byteLength > 1_500_000) return null
    return `data:${type};base64,${buf.toString('base64')}`
  } catch {
    return null
  }
}

function Tile({ logo, mark, emoji, letter, look }: { logo: string | null; mark: string | null; emoji: string | null; letter: string; look: DesignLook }) {
  if (logo) {
    return (
      <div
        style={{
          display: 'flex', width: 160, height: 160, borderRadius: 40, background: 'rgba(255,255,255,0.96)', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          // A light design's logo tile gets the cards' hairline, so a white tile holds its edge on a pale colour.
          ...(look.logoEdge ? { border: `2px solid ${look.logoEdge}` } : {}),
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- next/og draws <img>, not next/image */}
        <img src={logo} width={128} height={128} style={{ borderRadius: 28, objectFit: 'cover' }} alt="" />
      </div>
    )
  }
  return (
    <div
      style={{
        display: 'flex', width: 160, height: 160, borderRadius: 44, alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        // A light design: the league's WHITE mark sits on a tile of the design's dark words (white always
        // reads on them); an emoji or letter on the faint tile. ⚠ Not a mask tinting the mark: next/og
        // drew a mask only stretched to a square box (`contain`, a position, a nested SVG: nothing).
        background: !look.light ? 'rgba(255,255,255,0.14)' : mark && !emoji ? look.words : look.tile,
      }}
    >
      {emoji ? (
        <span style={{ fontSize: 88 }}>{emoji}</span>
      ) : mark ? (
        // eslint-disable-next-line @next/next/no-img-element -- next/og draws <img>, not next/image
        <img src={mark} width={112} height={112} style={{ objectFit: 'contain' }} alt="" />
      ) : (
        <span style={{ fontSize: 88, fontWeight: 900, color: look.text }}>{letter}</span>
      )}
    </div>
  )
}

/** SportPool's name: white and light blue on a colour, or a light design's words at two strengths. */
function Wordmark({ size, look }: { size: number; look?: DesignLook }) {
  const light = look?.light ?? false
  return (
    <div style={{ display: 'flex', fontSize: size, fontWeight: 900 }}>
      <span style={{ color: light && look ? look.text : 'rgba(255,255,255,0.92)' }}>Sport</span>
      <span style={{ color: light && look ? designText(look, 0.6) : '#A3BCFF' }}>Pool</span>
    </div>
  )
}

/** The picture for a live landing page. */
export async function landingShareImage(share: LandingShare, look: ShareLook): Promise<ImageResponse> {
  const [logo, mark] = await Promise.all([
    dataUri(look.logoUrl),
    look.logoUrl || look.emoji ? Promise.resolve(null) : markDataUri(look.league),
  ])
  const design = designLook(look.main, look.accent)
  const page = landingLook(look.main, look.accent)
  const background = design.light
    ? `linear-gradient(135deg, ${look.main} 0%, ${design.cardStops[1]} 100%)`
    : `linear-gradient(135deg, ${look.main} 0%, ${deep(look.main)} 100%)`
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '68px 72px',
          background,
          color: design.light ? design.text : '#fff',
          fontFamily: 'Nunito',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 44 }}>
          <Tile logo={logo} mark={mark} emoji={look.emoji} letter={(look.title.trim()[0] ?? 'P').toUpperCase()} look={design} />
          <div style={{ display: 'flex', flexDirection: 'column', maxWidth: 840 }}>
            <div style={{ display: 'flex', fontSize: 24, fontWeight: 800, letterSpacing: 2.8, textTransform: 'uppercase', color: page.t75 }}>
              {share.kicker}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', marginTop: 12, fontSize: 68, lineHeight: 1.12, fontWeight: 900 }}>
              <span>{share.heading[0]}</span>
              {/* An invite's picture is the pool's name alone (lib/pools/inviteWords.ts). */}
              {share.heading[1] ? <span style={{ color: page.highlight }}>{share.heading[1]}</span> : null}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <div style={{ display: 'flex', fontSize: 32, fontWeight: 800, color: page.t85 }}>{share.meta}</div>
          <Wordmark size={32} look={design} />
        </div>
      </div>
    ),
    { ...SHARE_SIZE, fonts: await fonts },
  )
}

/** SportPool's own picture — for an address whose page is off, finished or unknown. */
export async function sportPoolShareImage(): Promise<ImageResponse> {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 18,
          background: 'linear-gradient(135deg, #2B57D9 0%, #16307A 100%)',
          color: '#fff',
          fontFamily: 'Nunito',
        }}
      >
        <Wordmark size={112} />
        <div style={{ display: 'flex', fontSize: 34, fontWeight: 800, color: 'rgba(255,255,255,0.8)' }}>Prediction pools for you and your group</div>
      </div>
    ),
    { ...SHARE_SIZE, fonts: await fonts },
  )
}

/**
 * The league's mark (white, for the light tile): read from public/ when the file is on disk, else
 * fetched from the site — so it shows whether or not the build traced public/ into this function.
 */
async function markDataUri(league: number | null): Promise<string | null> {
  const path = getCompetitionMark(league)
  if (!path) return null
  try {
    const buf = await readFile(join(process.cwd(), 'public', path))
    return `data:${path.endsWith('.svg') ? 'image/svg+xml' : 'image/png'};base64,${buf.toString('base64')}`
  } catch {
    return dataUri(`${APP_URL()}${path}`)
  }
}
