/**
 * A league trophy's picture, from public/trophies. The app carries the same 29 files, byte for byte
 * (mobile/assets/trophies), and a test holds the two and the list in lib/league/trophies.ts together.
 *
 * ⚠ Regenerate a picture, never retouch it. The 1024px originals and how they were made are with the
 * plan; these are `cwebp -q 90 -alpha_q 100 -m 6 -resize 384 384`, which is 128px on a 3x phone.
 */
export function TrophyArt({ id, size, won = true }: { id: string; size: number; won?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/trophies/${id}.webp`}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      className={`inline-block object-contain ${won ? '' : 'opacity-45'}`}
      style={{ width: size, height: size }}
    />
  )
}
