'use client'

// A person's face, for lists that show people over and over — the leaderboard rows and podium,
// the Last Man Standing board, the Showdown ladder (design review Decision 21, "faces everywhere").
//
// Their built avatar if they have one, otherwise their initials circle (components/ui/Avatar.tsx,
// the app's recipe). The avatar comes through `MemberFace`, which builds each member once and hands
// every row the same small picture — never the full inline `MemberAvatar`, which is ~3.3 MB of page
// for 50 rows. A member with no build costs nothing: the art bundle isn't even downloaded for them.

import { MemberFace } from './MemberFace'
import { Avatar, type AvatarPerson } from '@/components/ui/Avatar'

export type FacePerson = AvatarPerson & {
  /** `users.avatar_build` — absent or null means initials. */
  avatar_build?: unknown
}

export function PersonFace({
  person,
  size,
  fontSize,
  colourIndex,
  className = '',
}: {
  person: FacePerson
  /** Pixels, or any CSS length — `'100%'` fills a box sized by its parent (then pass `fontSize`). */
  size: number | string
  /** The initials' size. Defaults from a numeric `size`; required for a string one. */
  fontSize?: number | string
  /** A duel's resolved colour (`duelColourIndices`), for the face and the initials alike. See Avatar. */
  colourIndex?: number
  className?: string
}) {
  const dim = typeof size === 'number' ? `${size}px` : size
  return (
    <span
      className={`relative inline-block shrink-0 overflow-hidden rounded-pill ${className}`}
      style={{ width: dim, height: dim }}
    >
      <MemberFace
        userId={person.user_id}
        avatarColour={person.avatar_colour ?? null}
        avatarBuild={person.avatar_build ?? null}
        colourIndex={colourIndex}
        className="w-full h-full"
        fallback={<Avatar person={person} size="100%" colourIndex={colourIndex} fontSize={fontSize ?? (typeof size === 'number' ? Math.round(size * 0.38) : 'inherit')} />}
      />
    </span>
  )
}
