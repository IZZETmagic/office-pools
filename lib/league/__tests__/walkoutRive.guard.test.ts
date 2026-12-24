// =============================================================
// GUARD — the website's Rive runtime and its self-hosted wasm are one build
// =============================================================
// `ShowdownWalkoutRive.tsx` loads Rive's wasm from /public rather than a CDN,
// under a name carrying the version. The JavaScript in node_modules and that
// file must be the SAME build: a mismatch fails at load, in front of a member,
// and the walk-out silently drops to its fallback. Upgrading
// `@rive-app/react-webgl2` without copying the new wasm fails here instead.
//
//   cp node_modules/@rive-app/webgl2/rive.wasm public/rive/rive-webgl2-<version>.wasm
//   (then update RIVE_WASM_URL and delete the old file)
// =============================================================

import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '../../..')
const sha = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex')

describe('the walk-out’s Rive runtime', () => {
  const src = readFileSync(join(ROOT, 'app/pools/[pool_id]/ShowdownWalkoutRive.tsx'), 'utf8')
  const url = /RIVE_WASM_URL = '([^']+)'/.exec(src)?.[1]
  const version: string = JSON.parse(
    readFileSync(join(ROOT, 'node_modules/@rive-app/webgl2/package.json'), 'utf8'),
  ).version

  it('names the installed version', () => {
    expect(url).toBe(`/rive/rive-webgl2-${version}.wasm`)
  })

  it('serves the installed wasm, byte for byte', () => {
    const served = join(ROOT, 'public', url!)
    expect(existsSync(served), `${served} is missing`).toBe(true)
    expect(sha(served)).toBe(sha(join(ROOT, 'node_modules/@rive-app/webgl2/rive.wasm')))
  })

  it('ships the published walk-out it asks for', () => {
    // Missing, the member gets the old corridor instead, with nothing in the logs.
    const riv = /WALKOUT_RIV_URL = '([^']+)'/.exec(src)?.[1]
    const served = join(ROOT, 'public', riv!)
    expect(existsSync(served), `${served} is missing: rive . --publish, then copy the build there`).toBe(true)
    expect(readFileSync(served).subarray(0, 4).toString('latin1')).toBe('RIVE')
  })
})
