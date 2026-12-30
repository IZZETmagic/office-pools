import { CHIP_NAMES, type ChipKey } from '@/lib/league/duelChips'

/**
 * A Showdown chip's badge. `label` reads its name aloud; leave it off where the name is written beside it.
 *
 * ⚠ RESIZED FROM THE APPROVED ART, NEVER REDRAWN. 336px, so it is sharp at three times the largest size used.
 */
export function ChipArt({ chip, size, label = false }: { chip: ChipKey; size: number; label?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`/chips/${chip}.webp`} width={size} height={size} alt={label ? CHIP_NAMES[chip] : ''}
      className="block shrink-0" style={{ width: size, height: size }} />
  )
}
