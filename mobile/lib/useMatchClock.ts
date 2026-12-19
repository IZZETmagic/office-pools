import { useEffect, useLayoutEffect, useRef } from 'react';
import { useSharedValue, type SharedValue } from 'react-native-reanimated';

import { clockAnchorMs, clockSeconds, serverNow } from './serverClock';

export type MatchClockInput = {
  status?: string | null;
  livePeriod?: string | null;
  liveMinute?: number | null;
  liveAdded?: number | null;
  /**
   * When the minute in `liveMinute` began, as the SERVER saw it (migration
   * 216). The seconds count from this. Absent or null — a World Cup row, or a
   * server older than 216 — falls back to counting from when this screen
   * started showing the minute, which is the behaviour this field replaced.
   */
  liveClockAt?: string | null;
};

/**
 * ⚠ WORKLET-MARKED, because the clock's seconds are formatted on the UI thread.
 * Still callable from JS — a workletised function is not confined to the UI
 * runtime. `lib/useCountdown.ts` does the same for its formatters.
 */
export function pad2(n: number): string {
  'worklet';
  return n < 10 ? `0${n}` : `${n}`;
}

/**
 * Live match clock, with the seconds counted from the server's anchor.
 *
 * The feed (api-football) only reports a whole minute — `elapsed` — and no
 * seconds. ⚠⚠ THE SECONDS USED TO START AT :00 WHEN THIS SCREEN OPENED, so
 * leaving a match and coming back restarted them, two phones on one match
 * showed two times, and opening at a real 67:40 showed 67:00. Ryan reported
 * exactly that on 2026-12-19. They now count from `liveClockAt`, the moment the
 * server first saw the minute (migration 216), on the server's clock
 * (`serverClock.ts`), so every screen and every phone shows the same time.
 *
 * Still clamped at :59, so we never run into a minute the feed hasn't
 * confirmed; a late update stalls at :59 and then snaps. How close the anchor
 * is to the real minute is the sync's accuracy, not this hook's — see the
 * realtime plan (drafts/2026-12-19_live_match_realtime_plan.md).
 *
 * Output:
 *   - 1H / 2H:        "67:23"        (running minute + estimated seconds)
 *   - end of a half:  "45:23 +2"     (minute holds, stoppage shown alongside)
 *   - extra time:     "ET 105:23"    (keeps counting 91→120), "ET 105:23 +2"
 *   - breaks:         "HT" / "PENS"  (frozen — no ticking)
 * Returns null when the match isn't live (or has no minute yet, outside ET).
 */
export type MatchClockParts = {
  /**
   * Estimated seconds, 0-59, advanced once a second.
   *
   * ⚠ READ IT FROM A WORKLET. That is the entire point — see below.
   */
  seconds: SharedValue<number>;
  /**
   * The whole label when it does NOT tick: `HT`, `PENS`, `ET`, or null when the
   * match is not live. Render it as ordinary text.
   */
  staticLabel: string | null;
  /** Everything before the seconds — `67:` or `ET 105:`. Null while static. */
  prefix: string | null;
  /** Everything after them — ` +2` — or the empty string. */
  suffix: string;
};

/**
 * Live match clock with locally-estimated seconds.
 *
 * ## ⚠⚠ THE SECONDS TICK ON A SHARED VALUE, NEVER IN STATE
 *
 * This used to be `useState` + `setInterval`, re-rendering once a second for the
 * whole 90 minutes. On iOS a React commit pauses Reanimated until it has
 * mounted, and the animated values for those frames are never applied — so a
 * ticking clock in the match header stalled every animation on the screen once a
 * second, including the player sheet's open spring and its inner scroll. The
 * clock did not have to be EXPENSIVE to do that; it only had to commit. The
 * mechanism is written out in full in `lib/useCountdown.ts`.
 *
 * ⚠ ONLY THE SECONDS MOVE. The minute, period and stoppage all arrive as props
 * and change rarely, so they stay in `prefix`/`suffix` as ordinary strings and a
 * real render happens when the feed advances them. That is also what keeps the
 * rendered width stable: `00`-`59` is always two characters.
 */
export function useMatchClock(m: MatchClockInput): MatchClockParts {
  const isLive = m.status === 'live';
  const period = m.livePeriod ?? null;
  const minute = m.liveMinute ?? null;
  const added = m.liveAdded ?? null;

  // Frozen phases (and the pre-minute window) don't tick — don't spin an interval.
  const frozen = period === 'HT' || period === 'PEN';
  const ticking = isLive && !frozen && minute != null;

  // A number, not the string: a refetch hands us a NEW string with the same
  // value, and re-anchoring on that would be harmless but pointless.
  const serverAnchor = clockAnchorMs(m.liveClockAt);

  const seconds = useSharedValue(0);
  /**
   * Where the count starts, and on whose clock. `server` anchors are read
   * against `serverNow()`; the fallback is a device timestamp read against
   * `Date.now()`, because it was taken with one.
   */
  const anchorRef = useRef<{ ms: number; server: boolean }>({ ms: 0, server: false });

  // ⚠ A LAYOUT EFFECT, SO THE FIRST FRAME IS ALREADY RIGHT. With a plain effect
  // the screen paints the shared value's initial :00 and corrects a frame
  // later — a visible flash of exactly the reset this hook exists to remove.
  //
  // Re-anchors whenever the minute, stoppage, period or the server's anchor
  // moves. With a server anchor that is a RE-READ, not a restart: reopening a
  // screen lands on the same second it left.
  useLayoutEffect(() => {
    anchorRef.current =
      serverAnchor !== null
        ? { ms: serverAnchor, server: true }
        : { ms: Date.now(), server: false };
    const a = anchorRef.current;
    seconds.set(clockSeconds(a.ms, a.server ? serverNow() : Date.now()));
  }, [minute, added, period, isLive, serverAnchor, seconds]);

  useEffect(() => {
    if (!ticking) return;
    const tick = () => {
      const a = anchorRef.current;
      // ⚠⚠ A SHARED-VALUE WRITE, NOT A `setState`. This line is the fix; turning
      // it back into state re-breaks every animation on the match screen.
      seconds.set(clockSeconds(a.ms, a.server ? serverNow() : Date.now()));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [ticking, seconds]);

  // ⚠ Clamped at :59 so we never overshoot into a minute the feed has not
  // confirmed — a late sync stalls at :59 rather than showing a wrong minute.
  if (!isLive) return { seconds, staticLabel: null, prefix: null, suffix: '' };
  if (period === 'HT') return { seconds, staticLabel: 'HT', prefix: null, suffix: '' };
  if (period === 'PEN') return { seconds, staticLabel: 'PENS', prefix: null, suffix: '' };
  if (minute == null) {
    return { seconds, staticLabel: period === 'ET' ? 'ET' : null, prefix: null, suffix: '' };
  }

  return {
    seconds,
    staticLabel: null,
    prefix: period === 'ET' ? `ET ${minute}:` : `${minute}:`,
    suffix: added != null && added > 0 ? ` +${added}` : '',
  };
}
