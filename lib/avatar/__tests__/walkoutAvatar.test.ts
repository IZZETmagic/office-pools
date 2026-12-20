import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { composeAvatar, type AvatarAssets } from '../compose'
import { WALKOUT_AVATAR_PX, clearAvatarGround } from '../walkoutAvatar'

const EYE_WHITE = 'rgb(255,255,255)'
const assets = (): AvatarAssets => ({
  bases: {
    // The canvas rect first, as every real base leads; then an eye white in the SAME token.
    b: `<svg viewBox="0 0 2048 2048"><path d="M 0 0 L 2048 0 L 2048 2048 L 0 2048 Z" fill="${EYE_WHITE}"/>`
      + `<path d="M 900 900 L 950 900 L 950 950 Z" fill="${EYE_WHITE}"/></svg>`,
  },
  hair: {}, expressions: {}, facialhair: {}, eyes: {}, specialEyes: {}, mouths: {}, fhManifest: {},
})
const cfg = {
  base: 'b', skin: '#F5C9A6', hair: null, hairColour: '#8B5E3C', facialHair: null,
  eyeColour: '#5B3A1E', mouthColour: '#B67A70', shirt: '#3B6EFF', background: '#010203',
}

describe('clearAvatarGround', () => {
  it('clears the canvas rect and nothing else — the eye white stays white', () => {
    const out = clearAvatarGround(composeAvatar(cfg, assets()))
    expect(out).toContain('d="M 0 0 L 2048 0 L 2048 2048 L 0 2048 Z" fill="none"')
    expect(out).not.toContain('rgb(1,2,3)')
    expect(out).toContain(`fill="${EYE_WHITE}"`)
  })

  it('leaves a picture with no marker untouched', () => {
    const svg = '<svg><path fill="rgb(9,9,9)"/></svg>'
    expect(clearAvatarGround(svg)).toBe(svg)
  })
})

describe('the size is a contract with the Rive file', () => {
  // ⚠ A Rive Image takes its size from the picture. The file scales avatar
  // images by 236 / 768; a different picture size draws a different face size.
  it('the file scales its avatar images for WALKOUT_AVATAR_PX', () => {
    const rml = readFileSync(join(__dirname, '../../../assets/showdown-walkout-rive/walkout.rml'), 'utf8')
    const scales = [...rml.matchAll(/<Image scaleX="([\d.]+)" scaleY="([\d.]+)" name="(?:You|Them) Art">/g)]
    // Two per stage: the phone's `Walkout` and the desktop's `Walkout Wide`.
    expect(scales).toHaveLength(4)
    for (const [, sx, sy] of scales) {
      expect(Number(sx)).toBeCloseTo(236 / WALKOUT_AVATAR_PX, 4)
      expect(Number(sy)).toBeCloseTo(236 / WALKOUT_AVATAR_PX, 4)
    }
  })
})
