// =============================================================
// HOW MANY REQUESTS DID THAT TAKE? (development builds only)
// =============================================================
// Every HTTP request the app makes, to Supabase and to the website's API, goes
// through `fetchWithTimeout`, which hands it here. In a development build this
// counts them and, once requests stop for a moment, prints ONE line to the
// Metro console for the burst:
//
//     [requests] 21 in 1.4s: GET rest/pool_messages ×4, GET rest/users ×4, …
//
// That is the before-and-after for a change like "Banter loads when its sheet
// opens, not with the pool screen": open a pool, read the line.
//
// ⚠ IT PRINTS TO THE CONSOLE, NOT A SCREEN. The plan put it under Profile ›
// Developer; that screen had another session's uncommitted edits when this was
// written, and a console line needs no screen at all.
//
// In a release build `record` returns at its first line: nothing is counted,
// stored or printed.
// =============================================================

/** Quiet time that ends a burst. Long enough to span one screen's request waves. */
export const BURST_GAP_MS = 1200;

/** How many endpoints the summary line names before it says "…". */
const NAMED_IN_SUMMARY = 8;

type Burst = { startedAt: number; total: number; byKey: Map<string, number> };

let burst: Burst | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

/**
 * `GET rest/pool_messages`, `POST api/banter/notify`, `GET auth/user`. The
 * table or route, never the query string: filters carry ids, and the point is
 * to count kinds of request, not to log what was asked for.
 */
export function requestKey(input: RequestInfo | URL, method: string | undefined): string {
  const verb = (method ?? 'GET').toUpperCase();
  let path: string;
  try {
    const raw =
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    path = new URL(raw).pathname;
  } catch {
    return `${verb} ?`;
  }
  const rest = path.match(/^\/rest\/v1\/(?:rpc\/)?([^/]+)/);
  if (rest) return `${verb} ${path.includes('/rpc/') ? 'rpc' : 'rest'}/${rest[1]}`;
  const auth = path.match(/^\/auth\/v1\/([^/]+)/);
  if (auth) return `${verb} auth/${auth[1]}`;
  const storage = path.match(/^\/storage\/v1\/([^/]+)/);
  if (storage) return `${verb} storage/${storage[1]}`;
  // Website API: keep the route shape, drop ids so one route is one key.
  const api = path
    .replace(/^\//, '')
    .split('/')
    .map((seg) => (/^[0-9a-f-]{8,}$/i.test(seg) || /^\d+$/.test(seg) ? ':id' : seg))
    .join('/');
  return `${verb} ${api}`;
}

/** The one-line summary for a finished burst. Exported for its test. */
export function summarise(total: number, byKey: Map<string, number>, ms: number): string {
  const named = [...byKey.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([key, n]) => (n > 1 ? `${key} ×${n}` : key));
  const shown = named.slice(0, NAMED_IN_SUMMARY).join(', ');
  const more = named.length > NAMED_IN_SUMMARY ? `, … ${named.length - NAMED_IN_SUMMARY} more` : '';
  return `[requests] ${total} in ${(ms / 1000).toFixed(1)}s: ${shown}${more}`;
}

/** Count one request. A no-op outside development builds. */
export function record(input: RequestInfo | URL, method: string | undefined): void {
  if (typeof __DEV__ === 'undefined' || !__DEV__) return;
  const now = Date.now();
  if (!burst) burst = { startedAt: now, total: 0, byKey: new Map() };
  const key = requestKey(input, method);
  burst.total += 1;
  burst.byKey.set(key, (burst.byKey.get(key) ?? 0) + 1);
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    const done = burst;
    burst = null;
    timer = null;
    if (!done) return;
    console.log(summarise(done.total, done.byKey, Date.now() - done.startedAt - BURST_GAP_MS));
  }, BURST_GAP_MS);
}
