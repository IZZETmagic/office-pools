// =============================================================
// SOMEONE JOINED, LEFT, OR CHANGED ROLE (item 7)
// =============================================================
// The pool screen and its member list used to hold a change-feed listener on
// `pool_members` each. Nearly every write to that table is a read marker
// (opening Banter writes `last_read_at`), so one member reading the chat
// reloaded the pool screen and the member list on every co-member's app.
//
// Migration 206 sends `member_change` on the pool's own `pool:{id}` channel
// for a join, a leave, or a change a member list shows — and never for a read
// marker. The message carries no member data; the holder reloads through its
// normal reads.
//
// Held through the lease: on a Home pool the channel is already open (Home's
// chat listener, the Banter sheet), so this adds a handler, not a channel.
//
// ⚠ DEBOUNCED, WITH JITTER. A burst (an admin approving several members) is one
// reload, and every device in the pool does not reload in the same second.
// =============================================================

import { leaseBroadcast } from './realtimeLease';

/** Quiet time after the last change before reloading. */
export const MEMBER_CHANGE_QUIET_MS = 500;
/** Up to this much more, at random, so a pool's devices spread their reloads. */
export const MEMBER_CHANGE_JITTER_MS = 1000;

/**
 * Call `onChange` once a burst of member changes in this pool has settled,
 * with the time the burst's FIRST message arrived (so a shared cache can tell
 * whether it already re-read since: `refetchUnlessNewer` in screenQuery.ts).
 * Returns the release; a reload still pending at release is dropped.
 */
export function leaseMemberChanges(
  poolId: string,
  onChange: (heardAt: number) => void,
  random: () => number = Math.random,
): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let firstHeardAt = 0;
  const release = leaseBroadcast(`pool:${poolId}`, 'member_change', () => {
    if (timer) clearTimeout(timer);
    else firstHeardAt = Date.now();
    timer = setTimeout(() => {
      timer = null;
      onChange(firstHeardAt);
    }, MEMBER_CHANGE_QUIET_MS + random() * MEMBER_CHANGE_JITTER_MS);
  });
  return () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    release();
  };
}
