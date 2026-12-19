import { afterEach, describe, expect, it } from 'vitest';

import {
  clockAnchorMs,
  clockSeconds,
  noteServerTime,
  resetServerClock,
  serverNow,
  serverOffsetMs,
} from '../serverClock';

afterEach(() => resetServerClock());

const at = (iso: string) => Date.parse(iso);

describe('clockSeconds', () => {
  const anchor = at('2026-12-19T20:41:00.000Z');

  it('reads :00 at the moment the minute began', () => {
    expect(clockSeconds(anchor, anchor)).toBe(0);
  });

  it('counts whole seconds since the minute began', () => {
    expect(clockSeconds(anchor, anchor + 23_900)).toBe(23);
  });

  it('stalls at :59 rather than run into a minute the feed has not confirmed', () => {
    expect(clockSeconds(anchor, anchor + 75_000)).toBe(59);
  });

  it('reads :00 for an anchor the phone thinks is in the future', () => {
    expect(clockSeconds(anchor, anchor - 4_000)).toBe(0);
  });

  it('depends on the anchor and the time only — reopening a screen cannot restart it', () => {
    // The reported bug: leaving the match and coming back restarted the
    // seconds at :00, because the count began when the screen mounted. With
    // the server's anchor, a "first" and a "second" opening at the same
    // instant are the same calculation.
    const now = anchor + 41_200;
    const firstVisit = clockSeconds(anchor, now);
    const comeBack = clockSeconds(anchor, now);
    expect(firstVisit).toBe(41);
    expect(comeBack).toBe(firstVisit);
  });
});

describe('clockAnchorMs', () => {
  it('reads the timestamp Postgres sends', () => {
    // jsonb renders timestamptz with a colon offset and, here, milliseconds.
    expect(clockAnchorMs('2026-12-19T20:25:00.473+00:00')).toBe(at('2026-12-19T20:25:00.473Z'));
  });

  it('is null when there is no usable anchor', () => {
    expect(clockAnchorMs(null)).toBeNull();
    expect(clockAnchorMs(undefined)).toBeNull();
    expect(clockAnchorMs('')).toBeNull();
    expect(clockAnchorMs('not a time')).toBeNull();
    expect(clockAnchorMs(1797711963)).toBeNull();
  });
});

describe('serverNow', () => {
  it('is the device clock until the server has spoken', () => {
    expect(serverOffsetMs()).toBe(0);
    expect(serverNow(1_000)).toBe(1_000);
  });

  it('corrects a phone whose clock is wrong', () => {
    // A phone set 90 s fast hears the server say 20:41:05 at its own 20:42:35.
    noteServerTime('2026-12-19T20:41:05.000Z', at('2026-12-19T20:42:35.000Z'));
    expect(serverOffsetMs()).toBe(-90_000);

    // Twelve seconds later by the phone, the match minute that began at
    // 20:41:00 on the server reads :17 — not the :59 the phone's own clock
    // would have shown.
    const anchor = at('2026-12-19T20:41:00.000Z');
    const deviceNow = at('2026-12-19T20:42:47.000Z');
    expect(clockSeconds(anchor, serverNow(deviceNow))).toBe(17);
    expect(clockSeconds(anchor, deviceNow)).toBe(59);
  });

  it('ignores anything that is not a time, keeping the last good gap', () => {
    noteServerTime('2026-12-19T20:41:05.000Z', at('2026-12-19T20:41:00.000Z'));
    noteServerTime(undefined);
    noteServerTime(null);
    noteServerTime('garbage');
    noteServerTime(12345);
    expect(serverOffsetMs()).toBe(5_000);
  });
});
