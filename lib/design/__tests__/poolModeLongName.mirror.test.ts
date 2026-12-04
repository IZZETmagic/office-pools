// The pool page's full mode name must read the same on both platforms.
//
// `getModeLongName` exists twice — lib/design/poolMode.ts (web) and its hand copy
// mobile/lib/design/poolMode.ts, because mobile is a separate npm project and cannot import
// the web's module. The short names are pinned by competitionMirror.guard.test.ts; this pins
// the long ones, which the app's pool header started using on 2026-12-04 (it had its own
// World-Cup-only table and labelled every league pool "Pool").

import { describe, expect, it } from 'vitest'
import { getModeLongName as web } from '../poolMode'
import { getModeLongName as app } from '../../../mobile/lib/design/poolMode'

const MODES = ['full_tournament', 'progressive', 'bracket_picker', 'league_pickem']
const LEAGUE_MODES = ['pickem', 'showdown', 'last_man_standing', 'table', null, undefined, 'not_a_mode']

describe('getModeLongName — web and app agree', () => {
  for (const mode of MODES) {
    for (const leagueMode of LEAGUE_MODES) {
      it(`${mode} / ${String(leagueMode)}`, () => {
        expect(app(mode, leagueMode)).toBe(web(mode, leagueMode))
      })
    }
  }

  it('every league game has a name of its own in the app', () => {
    expect(app('league_pickem', 'pickem')).toBe('Matchweek Pick’em')
    expect(app('league_pickem', 'showdown')).toBe('Showdown')
    expect(app('league_pickem', 'last_man_standing')).toBe('Last Man Standing')
    expect(app('league_pickem', 'table')).toBe('Predict the Table')
  })
})
