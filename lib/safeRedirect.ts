// =============================================================
// Where a sign-in, sign-up or auth callback may send someone next
// =============================================================
// Second full review, R2-11 (fix 3 of drafts/2026-12-15_four_orange_fixes_plan.md).
//
// Three doors took the destination straight from the address bar:
//   * `/login?redirectTo=…`  → `router.push(redirectTo)` after a real sign-in;
//   * `/signup?redirectTo=…` → the same, after sign-up;
//   * `/auth/callback?next=…` → `${origin}${next}`, so `next=.evil.com` became
//     `https://sportpool.io.evil.com` and `next=@evil.com` became
//     `https://sportpool.io@evil.com` — another host either way
//     (`lib/authConfirm.ts` had already written this down).
// A link that signs someone in for real and then drops them on a look-alike
// page is the classic phishing shape. So the destination is only ever a path
// on THIS site; anything else becomes the dashboard.
//
// Every legitimate sender passes a same-site path: the middleware sets
// `pathname + search`, and the crew invite links use `/crew-invite`.
// =============================================================

export const DEFAULT_AFTER_SIGN_IN = '/dashboard'

// A placeholder origin to resolve against. `.invalid` is reserved (RFC 2606),
// so it can never be a real site the path could point at.
const PROBE_ORIGIN = 'https://sportpool.invalid'

/**
 * A same-site path (`/…`, keeping its query and hash) or the fallback.
 *
 * Refused: anything not starting with a single `/` (absolute URLs, `javascript:`,
 * `.evil.com`, `@evil.com`), protocol-relative `//host`, `/\host` (browsers read
 * a backslash as a slash), any backslash or control character, and anything that
 * resolves to another origin.
 */
export function safeRedirectPath(raw: string | null | undefined, fallback: string = DEFAULT_AFTER_SIGN_IN): string {
  if (typeof raw !== 'string') return fallback
  const value = raw.trim()
  if (!value.startsWith('/')) return fallback
  if (value.startsWith('//')) return fallback
  if (/[\\\u0000-\u001F\u007F]/.test(value)) return fallback
  let url: URL
  try {
    url = new URL(value, PROBE_ORIGIN)
  } catch {
    return fallback
  }
  if (url.origin !== PROBE_ORIGIN) return fallback
  return `${url.pathname}${url.search}${url.hash}`
}
