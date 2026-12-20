// =============================================================
// The walk-out's colours — each member in their own, never red against blue
// =============================================================
// Ryan, 2026-12-20: "I do not like the red v blue corner wording. The users
// have selected their background colours already. And then we also have the
// rule around if the colours are matching."
//
// So the walk-out paints each side in the colour that member picked, resolved
// for the PAIR by `duelColourIndices` — the same rule, and the same recipe, as
// the duel card on the Duels tab:
//
//   disc        the member's avatar ground (`avatarBackgroundFor`), as everywhere
//   ring        the deep stop of their gradient
//   glow, beam, label   the `.soft` step: lightness-normalised, so neither
//               corner outshines the other on the dark ground
//
// ⚠⚠ THE OPPONENT'S COLOUR IS NOT IN THE FILE UNTIL THE HIT. `duelColourIndices`
// says it plainly: a member's colour identifies them as surely as their name.
// The Rive file draws the waiting side in the app's slate neutral and only cuts
// to these `them*` colours under the hit's flash, with the name. Do not bind a
// `them*` colour to anything that shows before `cueHit`.
//
// ⚠ THE KEYS ARE THE RIVE FILE'S COLOUR PROPERTIES. `walkoutColours.test.ts`
// holds the two to each other. The app's copy is `mobile/lib/walkoutColours.ts`.
//
// ⚠ PURE: no React, no DOM.
// =============================================================

import {
  AVATAR_GRADIENTS,
  avatarBackgroundFor,
  duelColourIndices,
  inkFromIndex,
  type DuelSideColour,
} from '@/lib/design/avatarGradient'
import { adjustLightness, parseHex } from '@/lib/design/oklch'

export type WalkoutColourSide = DuelSideColour

/** Every colour property on the `Walkout` view model, as 0xAARRGGBB. */
export type WalkoutColours = {
  youDisc: number; youDiscLight: number; youRing: number; youHalo: number
  youWash: number; youWashClear: number; youBeam: number; youLabel: number
  themDisc: number; themDiscLight: number; themRing: number; themHalo: number
  themWash: number; themWashClear: number; themBeam: number; themLabel: number
}

/** `#RRGGBB` at an alpha (0–255) → 0xAARRGGBB, the number Rive's colour properties take. */
export function argb(hex: string, alpha = 255): number {
  const [r, g, b] = parseHex(hex)
  // `>>> 0` keeps it unsigned: alpha 0xFF would otherwise go negative.
  return (((alpha & 0xff) << 24) | (r << 16) | (g << 8) | b) >>> 0
}

function side(prefix: 'you' | 'them', index: number): Record<string, number> {
  const ground = avatarBackgroundFor(index)
  const soft = inkFromIndex(index).soft
  return {
    [`${prefix}Disc`]: argb(ground),
    // The disc's highlight: the same colour, a step lighter — v1 lit its discs from the top.
    [`${prefix}DiscLight`]: argb(adjustLightness(ground, 0.1)),
    [`${prefix}Ring`]: argb(AVATAR_GRADIENTS[index][1]),
    [`${prefix}Halo`]: argb(soft, 0x99),
    [`${prefix}Wash`]: argb(soft, 0x8c),
    // The same colour at nothing, so a gradient fades through its own hue rather than to black.
    [`${prefix}WashClear`]: argb(soft, 0x00),
    [`${prefix}Beam`]: argb(soft, 0x80),
    [`${prefix}Label`]: argb(soft),
  }
}

/** Both sides' colours, after the pair is resolved. */
export function walkoutColours(you: WalkoutColourSide, them: WalkoutColourSide): WalkoutColours {
  const pair = duelColourIndices(you, them)
  return { ...side('you', pair.a), ...side('them', pair.b) } as WalkoutColours
}
