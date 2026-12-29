// The message SportPool puts at the top of everyone's Home until a set time. Staff write it in
// /staff; closing it hides it for that member everywhere (web: lib/banner/, app/api/me/banner).
//
// Disclosure gate: "SportPool can show everyone one message at the top of Home until a set time,
// and you can close it."
//
// ⚠ PURE: no react-native import, so vitest can hold it.

/** Mirrors lib/banner/page.ts on the website. */
export type HomeBannerData = {
  id: string;
  title: string;
  body: string;
  link: { label: string; path: string } | null;
  tone: 'news' | 'problem';
  until: string;
  seen: boolean;
};

const TABS: Record<string, string> = {
  '/pools': '/(tabs)/pools',
  '/activity': '/(tabs)/activity',
  '/profile': '/(tabs)/profile',
};

/**
 * The app's own screen for the banner's SportPool page, or null to open the page in the browser.
 * An invite (`/join/CODE`) goes to the browser too: 1.4.0's join screen can't be handed a code.
 */
export function bannerScreen(path: string): string | null {
  return TABS[path.replace(/\/$/, '')] ?? null;
}

/**
 * The page a News notification opens, or null when it isn't News or has none. Only ever a page on
 * sportpool.io: "//other.com" and ".other.com" would be other sites.
 */
export function newsPage(data: unknown): string | null {
  const { type, path } = (data ?? {}) as { type?: unknown; path?: unknown };
  if (type !== 'news' || typeof path !== 'string') return null;
  return /^\/(?![/\\])/.test(path) ? path : null;
}

/** How long the banner still has, never below 0. A time we can't read counts as over. */
export function bannerTimeLeft(until: string, now: number): number {
  return Math.max(0, Date.parse(until) - now) || 0;
}
