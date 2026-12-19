// The website's Scouting Report (Profile hub step 3, 2026-12-19) is a copy of the app's — the app
// cannot share components with the website. Two things keep them one report:
//   1. ONE READ. GET /api/me/scouting (the app) and app/profile/scouting/page.tsx (the website) both
//      go through `readSelfScoutDossier` (lib/scouting/selfScout.ts); neither builds a dossier itself.
//   2. ONE SET OF WORDS. Every sentence the website's report says is in the app's report too. A
//      reworded card on one side and not the other fails here.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..')
const read = (...p: string[]) => readFileSync(join(ROOT, ...p), 'utf8')

const WEB = read('components', 'scouting', 'SelfScoutReport.tsx')
const APP = read('mobile', 'components', 'scouting', 'Dossier.tsx')
const ROUTE = read('app', 'api', 'me', 'scouting', 'route.ts')
const PAGE = read('app', 'profile', 'scouting', 'page.tsx')

const SENTENCES = [
  'No book on you yet',
  'None of your league picks have been revealed yet. This fills in as each matchweek locks.',
  'so far — not enough to call a habit. ',
  'The report fills in as the season goes.',
  'League picks only. World Cup pools are not counted.',
  'Picks appear here once their matchweek locks. The open week is never shown.',
  'picked two ways and not counted',
  "'Club bias'",
  "'Against reality'",
  "'Tendencies'",
  "'All time'",
  'read it lightly.',
  "'You back most often'",
  '"Blind spot"',
  "'You pick against'",
  '"times they were picked to lose"',
  '`Backed ${blindSpot.backedPlayed} times. Right ${blindSpot.backedRight}.`',
  '`At home ${fraction(l.backedHome)} · away ${fraction(l.backedAway)}`',
  "'your leagues'",
  '"Goals per prediction"',
  '"Predicts a draw"',
  '"Predicts a home win"',
  '% of games end level',
  '% actually are',
  '"Signature scoreline"',
  '"Has ever predicted 0–0"',
  "'against crowd'",
  "'and right'",
]

describe('the website’s Scouting Report says what the app’s says', () => {
  it.each(SENTENCES)('%s', (s) => {
    // Quote styles differ between the two codebases ('…' here, "…" in JSX props there), so a
    // quoted phrase is matched by its words, whichever quotes carry it.
    const words = s.replace(/^['"`]|['"`]$/g, '')
    expect(WEB, 'website').toContain(words)
    expect(APP, 'app').toContain(words)
  })
})

describe('one read for both', () => {
  it('the app’s API reads through readSelfScoutDossier and builds nothing itself', () => {
    expect(ROUTE).toMatch(/readSelfScoutDossier\(admin, userData\.user_id\)/)
    expect(ROUTE).not.toMatch(/buildOpponentDossier\(|readLifetimePicks\(/)
  })

  it('the website’s page reads through it too', () => {
    expect(PAGE).toMatch(/readSelfScoutDossier\(createAdminClient\(\), me\.user_id\)/)
    expect(PAGE).not.toMatch(/buildOpponentDossier\(|readLifetimePicks\(/)
  })
})
