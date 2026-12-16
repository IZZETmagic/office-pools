// =============================================================
// RESULTS DEPTH — the club IS the button
// =============================================================
// Decision 9's whole argument for Results is arithmetic: 10 fixtures × 38
// matchweeks is **380 taps** at this depth and **760 numeric decisions** at
// Scores. So this control is the one most league members will ever use.
//
// ## ⚠ IT WAS A HOME / DRAW / AWAY WORD CONTROL, AND THAT WAS THE PROBLEM
//
// Ryan, 2026-09-03: make it look like the web app. The web had already moved,
// and its reasoning is why this followed: a segmented control reading
// "Home · Draw · Away" made every pick an act of TRANSLATION. Read "Crystal
// Palace v Manchester City", decide City, then work out that City is "Away" and
// tap a word. Three hundred and eighty times a season.
//
// Everywhere else the product already speaks in clubs — the Results tab renders
// "Manchester City win", Last Man Standing is "pick one club to win", the
// scoring rules say "you call each match". Only the control spoke in positions.
//
// So the club cards ARE the radios, and the crest stops being decoration and
// becomes the affordance.
//
// ## ⚠ THREE LETTERS AND THE CREST — AND WHY IT WENT ROUND IN A CIRCLE
//
// Until 2026-09-19 this was crest + three-letter code: at phone width "Crystal
// Palace" truncated to "Crystal P…", and an abbreviation is read as a whole
// word where an ellipsis is read as a failure.
//
// From 2026-09-19 to 2026-12 the crest was a 6pt colour bar, which freed enough
// width for the SHORT name ("Man United", "Nott'm Forest") — and a name beats a
// code when it fits.
//
// In 2026-12 the crest came back (design review step 5, programme Decision 18),
// and the arithmetic went back with it. At 375pt a club button gets 125.5; less
// 12 padding, 2 border, the 4pt inset, a 28pt crest and the 5pt gap leaves
// **76.5pt of text**, and "Crystal Palace" needs 89.3 at 14pt, "Bournemouth"
// 83.2. Some names would fit and some would not, and a column that mixes names
// with codes reads as broken. So: the code, every time, with the crest doing
// what the name did. `short_name` stays on the type for the day the budget
// moves again.
//
// ⭐ AND ON 2026-12-16 THE NAME CAME BACK, ON ONE LINE (Ryan: "bring back the
// full/shortened names… instead of Manchester United it's Man United", then,
// shown wrap / shrink / code at true size: "I don't want wrapping I want all
// the buttons to be the same size. Let go with the one line option"). So the
// SHORT name, one line, 14pt wherever it fits, shrinking only as far as it has
// to. Measured from the font files against the 76.5pt budget at 375pt: 77 of 96
// clubs fit at 14; the longest, "Werder Bremen" (107.3pt in Bold), needs 0.713
// of 14 — hence `minimumFontScale` 0.7. Wider phones shrink less.
//
// ⚠ 14pt. This was 12 to match `ClubName` on the same screen; Ryan raised it
// on 2026-09-19 (13 first, which he could not see) and Draw's width paid for
// it. The control being tapped can afford a point the row being read cannot.
//
// ## ⚠ MIRRORED, so the fixture reads as a fixture
//
// Home is crest-then-code and away is code-then-crest, which puts the two
// crests at the outer edges and runs the eye inward to the Draw between them —
// the shape "Palace v City" is written in everywhere else. Home aligns left and
// away aligns right, so every home code BEGINS on the same x and every away
// code ENDS on the same x down the list; centring them made the gap between a
// club and its own crest change on every row.
//
// ⚠ IT STORES A TAP, NEVER A SENTINEL SCORELINE. Decision 9 warns about this
// explicitly and migration 064 built a separate column to prevent it: encoding
// home / draw / away as 1-0 / 0-0 / 0-1 would score as a genuine **exact** and
// would show the member a fabricated *"you predicted 1-0"* they never picked.
// =============================================================

import { Text as RNText, View } from 'react-native'

import { ClubMark, Pressable } from '@/components/ui'
import { hapticSelection } from '@/lib/haptics'
import { fontFamilies, useTheme, withOpacity } from '@/theme'

export type Outcome = 'home' | 'draw' | 'away'

export type OutcomeClub = {
  /** Full name — the accessible label, and the visible one if there is no short name. */
  name: string
  /**
   * The shortened form: "Man United", "Nott'm Forest". Produced by
   * `shortClubName` upstream and carried on the contract as `short_name`.
   * THE LABEL again since 2026-12-16, on one line, shrinking to fit — see the header.
   */
  shortName: string | null
  /** The three-letter code: ARS, MCI, NOT — only the last-resort label now. */
  abbr: string | null
  /** The club's crest, drawn by `ClubMark`. */
  crestUrl: string | null
}

type Props = {
  value: Outcome | null
  onChange: (next: Outcome) => void
  home: OutcomeClub
  away: OutcomeClub
  disabled?: boolean
}

export function OutcomePicker({ value, onChange, home, away, disabled }: Props) {
  const theme = useTheme()

  return (
    <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: 6 }}>
      <ClubChoice
        club={home}
        side="home"
        selected={value === 'home'}
        disabled={disabled}
        onSelect={() => onChange('home')}
      />

      <Pressable
        haptic={false}
        onPress={() => {
          if (disabled) return
          hapticSelection()
          onChange('draw')
        }}
        disabled={disabled}
        accessibilityRole="radio"
        accessibilityState={{ selected: value === 'draw', disabled: Boolean(disabled) }}
        accessibilityLabel="Draw"
        style={{
          // ⚠ Still FIXED, just no longer cramped. It is one outcome of three
          // but it is not a team, so it must not flex with the clubs — left to
          // do that it becomes a third slab and the control reads as three
          // things of equal weight.
          //
          // ⚠ 56, DOWN FROM 80 (2026-09-19), AND THE WIDTH WENT TO THE CLUBS.
          // The budget at 375pt: 375 − 32 screen − 24 card − 12 gaps = 307 for
          // all three, so at 56 each club gets 125.5. That bought the short
          // names while the crest was a thin bar; with the 28pt crest back
          // (2026-12) the label is the code again and the room is slack, kept
          // rather than handed back so the control Ryan tuned keeps its shape.
          //
          // ⚠ WHEN A SIZE IS "A BIT BIGGER", MEASURE IT. 12 → 13pt was ~8% and
          // read as unchanged; 12 → 14 is 17% and reads as bigger.
          //
          // "Draw" is ~30pt at 12pt, so 56 still leaves it 13pt of padding a
          // side.
          width: 56,
          minHeight: 48,
          alignItems: 'center',
          justifyContent: 'center',
          // ⚠ A TOKEN, not a number. This was a hardcoded 10 — a value that
          // exists nowhere in `theme.radii` (6 / 12 / 18 / 24 / 32 / 999), so it
          // matched nothing else on the screen and could not follow the system
          // if it moved. `md` is the same corner the two club buttons take.
          borderRadius: theme.radii.md,
          borderWidth: 1,
          backgroundColor:
            value === 'draw' ? withOpacity(theme.colors.primary, 0.15) : theme.colors.snow,
          borderColor:
            value === 'draw' ? theme.colors.primary : withOpacity(theme.colors.slate, 0.2),
          opacity: disabled ? 0.5 : 1,
        }}
      >
        <RNText
          style={{
            fontFamily: value === 'draw' ? fontFamilies.bold : fontFamilies.semibold,
            fontSize: 12,
            color: value === 'draw' ? theme.colors.ink : theme.colors.slate,
          }}
        >
          Draw
        </RNText>
      </Pressable>

      <ClubChoice
        club={away}
        side="away"
        selected={value === 'away'}
        disabled={disabled}
        onSelect={() => onChange('away')}
      />
    </View>
  )
}

function ClubChoice({
  club,
  side,
  selected,
  disabled,
  onSelect,
}: {
  club: OutcomeClub
  side: 'home' | 'away'
  selected: boolean
  disabled?: boolean
  onSelect: () => void
}) {
  const theme = useTheme()
  // ⚠ THE SHORT NAME FIRST ("Man United"), then the full name, then the code as
  // the last resort for a club with no name at all. See the header (2026-12-16).
  const label = club.shortName?.trim() || club.name?.trim() || club.abbr?.trim() || ''

  return (
    <Pressable
      haptic={false}
      /*
        ⭐⭐ THE MOST-TAPPED CONTROL IN THE PRODUCT, AND IT WAS SILENT. The header
        above does the arithmetic: 10 fixtures × 38 matchweeks is 380 taps at
        this depth. Meanwhile the OTHER depth on the SAME screen — `TapScoreField`
        — has buzzed on every tap since the World Cup. One fixture card answered
        a tap two different ways depending on the pool's depth.

        ⚠ Guarded on `disabled` rather than leaning on Pressable's own prop: the
        original wrote `!disabled && onSelect()` for the same reason, and a buzz
        on a locked matchweek would say the pick landed when the week is closed.
      */
      onPress={() => {
        if (disabled) return
        hapticSelection()
        onSelect()
      }}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled: Boolean(disabled) }}
      // ⚠ The FULL name, not the code. A screen reader saying "NOT" is worse
      // than the ellipsis this control exists to avoid.
      accessibilityLabel={`${club.name} to win`}
      style={{
        flex: 1,
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        // ⚠ ALIGNED OUTWARD, NOT CENTRED. Home packs left and away packs right,
        // so the two crests sit at the control's outer edges and the codes
        // line up down the list.
        justifyContent: side === 'away' ? 'flex-end' : 'flex-start',
        // ⚠ 5 and 6, DOWN FROM 6 AND 8. The last 6pt the 14pt type needed came
        // from here rather than from the bar or its inset, both of which Ryan
        // had just signed off. The bar is still 4pt clear of the border.
        gap: 5,
        paddingHorizontal: 6,
        borderRadius: theme.radii.md,
        borderWidth: 1,
        // ⚠ SELECTION IS THE APP'S COLOUR, NEVER THE CLUB'S. The club's colour
        // is identity and says nothing about whether you backed it; primary is
        // what every other control on this screen uses for "chosen".
        backgroundColor: selected ? withOpacity(theme.colors.primary, 0.15) : theme.colors.snow,
        borderColor: selected ? theme.colors.primary : withOpacity(theme.colors.slate, 0.2),
        opacity: disabled ? 0.5 : 1,
      }}
    >
      {/* ⚠ HOME DRAWS THE CREST FIRST, AWAY DRAWS IT LAST — the row is not
          reversed, the children are ordered. `row-reverse` would also flip
          which end `justifyContent` packs to, and the alignment above is the
          whole point. */}
      {side === 'home' ? <ButtonCrest url={club.crestUrl} side="home" /> : null}
      {/*
        ⚠ The label stays at FULL strength whether or not it is selected. The
        web learned this the hard way: tinting the selected one looked right in
        light mode and backwards in dark, where the tint is bright but less
        luminant than the ink — so the club you had backed read SOFTER than the
        one you had not. Selection is carried by the fill and the border, which
        gain contrast rather than trading it away.
      */}
      <RNText
        numberOfLines={1}
        // ⚠ ONE LINE, SHRINKING ONLY AS FAR AS IT MUST (Ryan, 2026-12-16: no
        // wrapping, every button the same). 0.7 is the measured floor: "Werder
        // Bremen" needs 0.713 at 375pt, the narrowest phone we size for.
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        style={{
          // ⚠ `flexShrink`, so a long label gives ground to the crest rather
          // than pushing it out of the button — and gives the shrink a width
          // to fit against.
          flexShrink: 1,
          fontFamily: selected ? fontFamilies.bold : fontFamilies.semibold,
          // ⚠ 14pt (Ryan, 2026-09-19 — twice: 13 was not visibly bigger). This
          // control is the thing being TAPPED 380 times a season, so it carries
          // the largest type on the card. Draw's width and 2pt off the button
          // padding bought it — see the width note there.
          fontSize: 14,
          letterSpacing: 0.2,
          color: theme.colors.ink,
        }}
      >
        {label}
      </RNText>
      {side === 'away' ? <ButtonCrest url={club.crestUrl} side="away" /> : null}
    </Pressable>
  )
}

/**
 * The club's crest, inset off the button's outer edge.
 *
 * ⚠ 28, the pick screens' crest size. The button is 48 tall, so it sits with
 * 10pt clear above and below.
 */
function ButtonCrest({ url, side }: { url: string | null; side: 'home' | 'away' }) {
  return (
    <View
      style={{
        // ⚠ INSET OFF THE OUTER EDGE, not padded on both. The button's padding
        // put the mark hard against its own border; this walks it in another 4.
        // Done as a margin rather than more padding on the button because
        // padding would charge the LABEL for it twice.
        marginLeft: side === 'home' ? 4 : 0,
        marginRight: side === 'away' ? 4 : 0,
      }}
    >
      <ClubMark url={url} size={28} />
    </View>
  )
}
