import { describe, expect, it } from 'vitest'

import {
  ACTIVITY_DOT_LABEL,
  activityDotOn,
  isMentionOf,
  mentionMatcher,
  unreadMentionCount,
} from '../dotRule'

// The Activity dot (design review Decision 19): the app's rule — an open Needs-you decision, or an
// @mention newer than the last visit. Nothing else.

describe('activityDotOn', () => {
  it('is off when nothing needs you and nothing is unread', () => {
    expect(activityDotOn(0, 0)).toBe(false)
  })
  it('lights for an open decision', () => {
    expect(activityDotOn(1, 0)).toBe(true)
  })
  it('lights for an unread mention', () => {
    expect(activityDotOn(0, 2)).toBe(true)
  })
})

describe('unreadMentionCount', () => {
  const items = [
    { activity_type: 'mention', created_at: '2026-12-14T10:00:00Z' },
    { activity_type: 'mention', created_at: '2026-12-14T08:00:00Z' },
    // Other rows never light the dot, however new.
    { activity_type: 'rank_change', created_at: '2026-12-14T11:00:00Z' },
    { activity_type: 'matchweek_story', created_at: '2026-12-14T11:00:00Z' },
  ]
  it('counts only mentions newer than the last visit', () => {
    expect(unreadMentionCount(items, '2026-12-14T09:00:00Z')).toBe(1)
  })
  it('counts nothing once the page has been seen after them', () => {
    expect(unreadMentionCount(items, '2026-12-14T12:00:00Z')).toBe(0)
  })
  it('counts nothing when Activity has never been opened (no history lit up as new)', () => {
    expect(unreadMentionCount(items, null)).toBe(0)
  })
})

describe('isMentionOf', () => {
  const matcher = mentionMatcher('sam')
  const none = new Set<string>()
  it('matches a whole @username token', () => {
    expect(isMentionOf({ user_id: 'u2', content: 'nice one @sam!' }, 'u1', none, matcher)).toBe(true)
  })
  it('ignores a longer name that starts the same', () => {
    expect(isMentionOf({ user_id: 'u2', content: 'well played @samantha' }, 'u1', none, matcher)).toBe(false)
  })
  it('ignores your own messages', () => {
    expect(isMentionOf({ user_id: 'u1', content: '@sam talking to myself' }, 'u1', none, matcher)).toBe(false)
  })
  it('ignores people you blocked', () => {
    expect(isMentionOf({ user_id: 'u2', content: '@sam' }, 'u1', new Set(['u2']), matcher)).toBe(false)
  })
  it('escapes usernames with regex characters', () => {
    const m = mentionMatcher('j.d')
    expect(isMentionOf({ user_id: 'u2', content: 'hey @j.d' }, 'u1', none, m)).toBe(true)
    expect(isMentionOf({ user_id: 'u2', content: 'hey @jxd' }, 'u1', none, m)).toBe(false)
  })
})

describe('the tooltip-test sentence', () => {
  it('says what the dot means in plain words (CLAUDE.md disclosure gate)', () => {
    expect(ACTIVITY_DOT_LABEL).toBe("A dot shows when something in Activity needs you, and goes when you've answered.")
  })
})
