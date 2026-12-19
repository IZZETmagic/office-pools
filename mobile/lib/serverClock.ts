// =============================================================
// THE SERVER'S CLOCK, AS SEEN FROM THIS PHONE
// =============================================================
// A live match's seconds are counted from `live_clock_at` (migration 216): the
// moment the server first saw the minute that is now on screen. That is a
// SERVER timestamp, so counting from it with the phone's own clock is only as
// good as the phone's clock. A phone set a minute fast would show every match
// a minute ahead; one set a minute slow would sit on :00.
//
// So this module keeps one number, the gap between the two clocks, measured
// every time the server tells us its time: the fixtures route sends
// `server_now`, and every live message carries `sent_at`. Both arrive a moment
// after they were stamped, so the gap reads a fraction of a second short. That
// is far inside what the seconds can mean, and it errs towards a clock that is
// slightly behind rather than one that shows a second the match has not
// reached.
//
// ⚠ NO REACT, NO REACT NATIVE. The root vitest runner picks this file up only
// because it imports nothing; keep it that way (see fixturesBroadcast.ts).
// =============================================================

/** server time − device time, in ms. Zero until the server has spoken. */
let offsetMs = 0;

/**
 * Record a server timestamp we have just received.
 *
 * Anything that is not a parseable time is ignored rather than trusted: an old
 * server sends no such field, and a gap of NaN would poison every clock.
 */
export function noteServerTime(serverIso: unknown, receivedAtMs: number = Date.now()): void {
  if (typeof serverIso !== 'string') return;
  const serverMs = Date.parse(serverIso);
  if (!Number.isFinite(serverMs)) return;
  offsetMs = serverMs - receivedAtMs;
}

/** Now, on the server's clock, as best this phone can tell. */
export function serverNow(deviceNowMs: number = Date.now()): number {
  return deviceNowMs + offsetMs;
}

/** The current gap, for tests and diagnostics. */
export function serverOffsetMs(): number {
  return offsetMs;
}

/** Back to "the server has not spoken". For tests. Not user data, so sign-out leaves it. */
export function resetServerClock(): void {
  offsetMs = 0;
}

/**
 * `live_clock_at` as epoch ms, or null when there is no usable anchor — the
 * fixture is not live, the server predates migration 216, or the value is
 * garbage. Null means "fall back to counting from when the screen opened".
 */
export function clockAnchorMs(liveClockAt: unknown): number | null {
  if (typeof liveClockAt !== 'string') return null;
  const ms = Date.parse(liveClockAt);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * The seconds to show inside the current minute, 0–59.
 *
 * ⚠ CLAMPED AT 59, ON PURPOSE. The feed only ever confirms whole minutes, so
 * running past :59 would show a minute nobody has confirmed. A late update
 * stalls at :59 and then snaps forward, which is the honest failure; counting
 * into an unconfirmed minute is the dishonest one. Below zero (a clock the
 * phone thinks is in the future) reads as :00.
 *
 * `worklet`-free by design: it runs on the JS thread once a second and only
 * its result crosses to the UI thread, as a shared-value write.
 */
export function clockSeconds(anchorMs: number, nowMs: number): number {
  const elapsed = Math.floor((nowMs - anchorMs) / 1000);
  if (elapsed < 0) return 0;
  if (elapsed > 59) return 59;
  return elapsed;
}
