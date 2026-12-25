// A pool's invite link, and what survives the trip through sign-up.
//
// The invite page (/join/CODE) shows the pool before anyone signs in (Ryan, 2026-12-24). Someone with
// no account presses Join, signs up, and lands back on the invite signed in. Pressing Join is
// remembered in this tab, so they are not asked to press it a second time.
//
// ⚠ A LINK NEVER JOINS ANYONE. The memory is written only by the Join button, never read from the
// address bar: `/join/CODE?join=1` would let any page put someone in a pool by linking to it. It works
// once, for that pool only, and goes stale after an hour (a shared computer, a tab left open).
//
// PURE apart from the two functions that touch sessionStorage.

const JOIN_PRESSED_KEY = 'sportpool.joinPressed'
export const JOIN_PRESSED_FOR_MS = 60 * 60 * 1000

export function invitePath(code: string): string {
  return `/join/${encodeURIComponent(code)}`
}

export const signUpHref = (code: string) => `/signup?redirectTo=${encodeURIComponent(invitePath(code))}`
export const signInHref = (code: string) => `/login?redirectTo=${encodeURIComponent(invitePath(code))}`

/** The pool code in a "send them here next" path, or null when it isn't an invite. */
export function inviteCodeIn(path: string | null | undefined): string | null {
  const code = typeof path === 'string' ? path.match(/^\/join\/([A-Za-z0-9]{4,16})\/?(?:[?#].*)?$/)?.[1] : null
  return code?.toUpperCase() ?? null
}

/** Is what was remembered a press of THIS pool's Join, recently enough to act on? */
export function isFreshPress(raw: string | null, code: string, now: number): boolean {
  if (!raw) return false
  try {
    const press = JSON.parse(raw) as { code?: unknown; at?: unknown } | null
    if (press?.code !== code || typeof press.at !== 'number') return false
    const age = now - press.at
    return age >= 0 && age < JOIN_PRESSED_FOR_MS
  } catch {
    return false
  }
}

/** Join was pressed by someone who has to sign up or sign in first. */
export function rememberJoinPress(code: string): void {
  try {
    window.sessionStorage.setItem(JOIN_PRESSED_KEY, JSON.stringify({ code, at: Date.now() }))
  } catch {
    // Storage blocked: they press Join again when they come back.
  }
}

/** True once if Join was pressed for this pool on the way to signing up. Always forgets it. */
export function takeJoinPress(code: string): boolean {
  try {
    const raw = window.sessionStorage.getItem(JOIN_PRESSED_KEY)
    window.sessionStorage.removeItem(JOIN_PRESSED_KEY)
    return isFreshPress(raw, code, Date.now())
  } catch {
    return false
  }
}
