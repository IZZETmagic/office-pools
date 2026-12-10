// =============================================================
// CHAT NEWS INSIDE THE APP
// =============================================================
// Item 6 of drafts/2026-12-09_finishing_the_open_recommendations_plan.md: chat
// leaves the change feed. Before it, four parts of the app each opened their
// own change-feed (postgres_changes) listener to hear about chat:
//
//   Home's unread badges         new messages, every pool
//   the pending-actions summary  new messages, every pool
//   the pending-actions summary  my read markers (pool_members.last_read_at)
//   the Banter hook              my read markers, this pool
//
// Each one makes the database decode every change and check it against every
// listener's access rules. Now:
//
// - NEW MESSAGES are heard once, at the root, on each Home pool's own private
//   `pool:{id}` channel (HomeDataProvider), which already carries every message
//   (migration 022). Home bumps its badge and announces it here.
// - READ MARKERS are only ever written by this app's Banter hook, so the hook
//   announces them here when it writes one. ⚠ The one thing lost: marking a
//   chat read on the WEBSITE no longer clears the app's dots while the app is
//   open; they clear on the app's next refresh.
//
// Plain listeners in a Set, so it costs nothing and needs no provider order.
// =============================================================

export type ChatMessageNews = { poolId: string; userId: string };

const messageListeners = new Set<(news: ChatMessageNews) => void>();
const readListeners = new Set<(poolId: string) => void>();

/** Somebody else posted in one of my pools. */
export function announceChatMessage(news: ChatMessageNews): void {
  for (const l of [...messageListeners]) l(news);
}

/** Listen for messages from others. Returns the unsubscribe. */
export function onChatMessage(listener: (news: ChatMessageNews) => void): () => void {
  messageListeners.add(listener);
  return () => {
    messageListeners.delete(listener);
  };
}

/** I just marked this pool's chat read (the row is already written). */
export function announceChatRead(poolId: string): void {
  for (const l of [...readListeners]) l(poolId);
}

/** Listen for my own read markers. Returns the unsubscribe. */
export function onChatRead(listener: (poolId: string) => void): () => void {
  readListeners.add(listener);
  return () => {
    readListeners.delete(listener);
  };
}
