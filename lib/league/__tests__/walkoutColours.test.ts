import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import {
  AVATAR_BACKGROUNDS,
  AVATAR_COLOUR_NAMES,
  duelColourIndices,
} from '@/lib/design/avatarGradient'
import { argb, walkoutColours } from '../walkoutColours'

const RML = readFileSync(join(__dirname, '../../../assets/showdown-walkout-rive/walkout.rml'), 'utf8')
const hex = (n: number) => '#' + (n & 0xffffff).toString(16).padStart(6, '0').toUpperCase()
const alpha = (n: number) => n >>> 24

const jade = { entryId: 'e-1', userId: 'u-1', chosen: 'jade' }
const orchid = { entryId: 'e-2', userId: 'u-2', chosen: 'orchid' }

describe('walkoutColours', () => {
  it('paints each side in the colour its member picked', () => {
    const c = walkoutColours(jade, orchid)
    expect(hex(c.youDisc)).toBe(AVATAR_BACKGROUNDS[AVATAR_COLOUR_NAMES.indexOf('jade')])
    expect(hex(c.themDisc)).toBe(AVATAR_BACKGROUNDS[AVATAR_COLOUR_NAMES.indexOf('orchid')])
  })

  it('follows the duel colour rule when both picked the same colour', () => {
    const twin = { ...orchid, chosen: 'jade' }
    const pair = duelColourIndices(jade, twin)
    expect(pair.a).not.toBe(pair.b)
    const c = walkoutColours(jade, twin)
    expect(hex(c.youDisc)).toBe(AVATAR_BACKGROUNDS[pair.a])
    expect(hex(c.themDisc)).toBe(AVATAR_BACKGROUNDS[pair.b])
    expect(c.youDisc).not.toBe(c.themDisc)
  })

  it('keeps the chooser’s colour: the one who did not pick is the one who moves', () => {
    const hashedIntoJade = { entryId: 'e-0', userId: 'u-x', chosen: null }
    const pair = duelColourIndices(jade, hashedIntoJade)
    const c = walkoutColours(jade, hashedIntoJade)
    expect(hex(c.youDisc)).toBe(AVATAR_BACKGROUNDS[AVATAR_COLOUR_NAMES.indexOf('jade')])
    expect(hex(c.themDisc)).toBe(AVATAR_BACKGROUNDS[pair.b])
  })

  it('fades glows through their own colour, at the alphas the file was drawn with', () => {
    const c = walkoutColours(jade, orchid)
    expect(alpha(c.youWashClear)).toBe(0)
    expect(c.youWashClear & 0xffffff).toBe(c.youWash & 0xffffff)
    expect([alpha(c.youHalo), alpha(c.youWash), alpha(c.youBeam), alpha(c.youLabel)]).toEqual([0x99, 0x8c, 0x80, 0xff])
  })

  it('argb packs unsigned', () => {
    expect(argb('#FFFFFF')).toBe(0xffffffff)
    expect(argb('#0A0B0C', 0)).toBe(0x000a0b0c)
  })
})

describe('the Rive file agrees', () => {
  it("every colour slot is one of the file's colour properties, and none is missing", () => {
    const inFile = [...RML.matchAll(/<ViewModelPropertyColor name="([^"]+)"/g)].map((m) => m[1]).sort()
    expect(Object.keys(walkoutColours(jade, orchid)).sort()).toEqual(inFile)
  })

  // ⚠⚠ The opponent's colour identifies them. Before the hit the file may show
  // nothing bound to a them* colour — so no them* colour may sit on the
  // silhouette, the announcer's label, or the hidden glow and spotlight.
  it('nothing on the waiting side is bound to their colour', () => {
    const themIds = new Set(
      [...RML.matchAll(/<ViewModelPropertyColor name="(them\w+)" id="([^"]+)"/g)].map((m) => m[2]),
    )
    for (const name of ['Silhouette Rim', 'Silhouette Floor', 'Red Label', 'Glow Them Hidden', 'Beam Red']) {
      const found = [...RML.matchAll(new RegExp(`name="${name}"[^]*?</(Shape|Text)>`, 'g'))]
      expect(found.length, `${name} is in the file`).toBeGreaterThan(0)
      for (const m of found) {
        const bound = [...m[0].matchAll(/sourcePathIds="0:300-([^"]+)"/g)].map((b) => b[1])
        expect(bound.filter((id) => themIds.has(id)), name).toEqual([])
      }
    }
  })

  it('says no colour out loud', () => {
    expect(RML).not.toMatch(/BLUE CORNER|RED CORNER/)
  })
})
