// =============================================================
// A member's avatar for the Showdown walk-out — the SVG, before it is a picture
// =============================================================
// The walk-out is a Rive file, and Rive draws a member's face from an IMAGE
// bound to the `youAvatar` / `themAvatar` properties. This builds the SVG each
// platform then rasterises: the website through a <canvas>, the app through
// Skia. Both draw it at WALKOUT_AVATAR_PX square.
//
// ⚠⚠ THE SIZE IS A CONTRACT WITH THE FILE. A Rive `Image` takes its size from
// the picture, so the file scales its avatar images by 236 / 768 to fill the
// 236-point box v1's vector faces filled. A 512 px picture would draw a third
// smaller; change both or neither (walkout.rml, "You Art" / "Them Art").
//
// ⚠ THE GROUND IS CLEARED. Everywhere else an avatar sits on its member's own
// colour; in the walk-out it stands on its CORNER's disc (blue for you, red
// for them), drawn by the file. The canvas rect is found by painting it a
// marker colour and swapping that one fill for `none` — the same rect
// `paintCanvas` finds, never every white in the picture (the eye whites share
// the background's token; see its header).
// =============================================================

import { composeAvatar, type AvatarAssets } from './compose'
import { readStoredAvatarBuild, toAvatarConfig } from './storedConfig'

export const WALKOUT_AVATAR_PX = 768

/** Painted into the canvas rect, then removed. No asset uses this colour. */
const CANVAS_MARKER_HEX = '#010203'
const CANVAS_MARKER_FILL = 'fill="rgb(1,2,3)"'

/**
 * The member's avatar on a transparent ground, or null when they have not
 * built one (or the build no longer reads against these assets) — the caller
 * then draws initials instead.
 */
export function walkoutAvatarSvg(build: unknown, assets: AvatarAssets): string | null {
  if (build == null) return null
  const stored = readStoredAvatarBuild(build, assets)
  if (!stored) return null
  return clearAvatarGround(composeAvatar(toAvatarConfig(stored, CANVAS_MARKER_HEX), assets))
}

/** Exported for the test: the marker becomes `none`, exactly once. */
export function clearAvatarGround(svg: string): string {
  const at = svg.indexOf(CANVAS_MARKER_FILL)
  // A base that stopped leading with its canvas rect would leave the marker
  // unpainted; returning the picture untouched keeps the ground, which is a
  // visible, harmless failure rather than a broken face.
  if (at < 0) return svg
  return svg.slice(0, at) + 'fill="none"' + svg.slice(at + CANVAS_MARKER_FILL.length)
}

/**
 * Where an initials fallback goes in the WALKOUT_AVATAR_PX square: on the
 * corner's disc, which the file draws 193.5 pt wide and 11.8 pt below the
 * box's centre — so 629.7 px wide, centred at (384, 422.4) in the picture.
 */
export const WALKOUT_INITIALS = {
  centreX: WALKOUT_AVATAR_PX / 2,
  centreY: WALKOUT_AVATAR_PX / 2 + (11.8 * WALKOUT_AVATAR_PX) / 236,
  fontPx: 230,
  /** Dark ink: both corner discs are light (sky blue, pink), and white fails on them. */
  ink: '#070A14',
} as const
