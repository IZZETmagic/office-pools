// Customize Design in the app (build plan step 5): the screens' model.

import { describe, expect, it } from 'vitest';

import { changes, draftFrom, listed, patchFor, resetText, savedFromRow } from '../customizeDesign';

const ROW = {
  brand_name: 'Road To Glory',
  brand_color: '0f2a44',
  brand_accent: '#e3a12b',
  brand_emoji: null,
  brand_logo_url: 'https://x.test/pools/p/logo.png',
  brand_slug: 'road-to-glory',
  brand_prize_1st: '$504',
  brand_prize_2nd: '',
  brand_prize_3rd: null,
  brand_landing_on: true,
  brand_show_description: false,
};

// That it reads a row exactly as the website does is checked from the website's side
// (lib/pools/__tests__/designMirror.guard.test.ts): this project cannot import the website's files.

describe('each screen saves only its own settings', () => {
  const d = draftFrom(savedFromRow(ROW));
  it('Logo and name', () => {
    expect(patchFor('look', { ...d, name: '  ' })).toEqual({ name: null, emoji: null, logoUrl: ROW.brand_logo_url });
  });
  it('Colours (hex normalised, a blank accent is none)', () => {
    expect(patchFor('colours', { ...d, colorText: '7a1020', accentText: '' })).toEqual({ color: '#7A1020', accent: null });
  });
  it('Landing page (address lower-cased, empty prizes are none)', () => {
    expect(patchFor('landing', { ...d, slug: ' Glory-2027 ' })).toEqual({
      landingOn: true,
      slug: 'glory-2027',
      prizes: ['$504', null, null],
      showDescription: false,
    });
  });
});

describe('"You changed … Those changes will be lost."', () => {
  const saved = draftFrom(savedFromRow(ROW));
  it('names what changed on this screen only', () => {
    expect(changes('colours', { ...saved, colorText: '#7A1020', name: 'Other' }, saved)).toEqual(['the main colour']);
    expect(changes('look', { ...saved, logoUrl: null, name: 'New' }, saved)).toEqual(['the logo', 'the banner name']);
    expect(changes('landing', saved, saved)).toEqual([]);
    // A hex typed in lower case is the same colour.
    expect(changes('colours', { ...saved, colorText: '#0f2a44' }, saved)).toEqual([]);
  });
  it('lists them as a sentence does', () => {
    expect(listed(['the logo'])).toBe('the logo');
    expect(listed(['the logo', 'the emoji', 'the banner name'])).toBe('the logo, the emoji and the banner name');
  });
});

describe('the reset confirm', () => {
  it('says what goes, and that the address stays the pool’s', () => {
    expect(resetText('The Road To Glory', 35, savedFromRow(ROW))).toBe(
      'The Road To Glory loses its logo, colours and banner name, for all 35 members. Your landing page turns off, but sportpool.io/play/road-to-glory stays yours, so its links work again if you turn it back on.',
    );
    expect(resetText('Solo', 1, savedFromRow({ ...ROW, brand_slug: null }))).toBe('Solo loses its logo, colours and banner name.');
  });
});
