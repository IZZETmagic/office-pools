export type BannerLink = { label: string; path: string }
/** What a member sees at the top of Home. Mirrored in mobile/lib/homeBanner.ts. */
export type HomeBannerData = { id: string; title: string; body: string; link: BannerLink | null; tone: 'news' | 'problem'; until: string; seen: boolean }

export const SITE = 'https://sportpool.io'
export const TITLE_MAX = 60
export const BODY_MAX = 140
export const LABEL_MAX = 24

/**
 * The SportPool page somebody typed ("/pools", "sportpool.io/pools", the full address), as a path.
 * Null for any other site, and for the pages that aren't for members. The database checks it again.
 */
export function sitePage(typed: string): string | null {
  const text = typed.trim()
  if (!text || /[\s\\\u0000-\u001f]/.test(text)) return null
  const full = /^(www\.)?sportpool\.io(?=$|[/?#])/i.test(text) ? `https://${text}` : text
  if (!full.startsWith('/') && !/^https:\/\//i.test(full)) return null
  let url: URL
  try {
    url = new URL(full, SITE)
  } catch {
    return null
  }
  if (url.origin !== SITE && url.origin !== 'https://www.sportpool.io') return null
  if (url.username || url.password || url.pathname.startsWith('//')) return null
  if (/^\/(staff|admin|api|dev-harness)(\/|$)/i.test(url.pathname)) return null
  const path = url.pathname + url.search + url.hash
  return path.length <= 300 ? path : null
}
