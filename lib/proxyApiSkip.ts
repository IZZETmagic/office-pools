import { isTesterGateEnabled } from '@/lib/testerGate'

// =============================================================
// The proxy leaves API routes alone in production
// =============================================================
// Item 3 of drafts/2026-12-09_finishing_the_open_recommendations_plan.md
// (recommendation 11). Until 2026-12-09 the proxy ran `supabase.auth.getUser()`
// — a network call to Supabase Auth — on EVERY request, `/api/*` included, and
// then every API route checked sign-in again itself (`requireAuth`). A website
// API call therefore cost two Auth lookups.
//
// On `/api/*` in production the proxy did nothing with the answer:
// - `/api` is not a protected route, so there is no redirect;
// - the tester gate refuses to arm on production (`isTesterGateEnabled`);
// - the redirect-away-from-login rule matches exact page paths only.
// Its one side effect was refreshing an expired token into the cookies, and the
// route's own client does that itself (`lib/supabase/server.ts` — route
// handlers may set cookies; supabase-js refreshes before any authed call).
//
// ⚠ THE SKIP DEPENDS ONLY ON THE PATH AND THE SERVER'S OWN ENVIRONMENT, never
// on anything a caller sends — no header, cookie or query can turn it on.
// Wherever the tester gate is armed (a preview with an allowlist, or local dev
// with one), `/api/*` still goes through the proxy exactly as before, so the
// gate's 403 for an uninvited account is unchanged.
//
// Scheduled jobs were never part of the cost: they carry no cookie, and the
// Auth client answers "no session" without a network call.
// =============================================================

export function proxySkipsApiRoute(
  pathname: string,
  vercelEnv: string | undefined,
  rawAllowlist: string | undefined,
): boolean {
  if (!pathname.startsWith('/api/')) return false
  return !isTesterGateEnabled(vercelEnv, rawAllowlist)
}
