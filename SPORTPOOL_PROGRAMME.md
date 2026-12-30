# SportPool Programme

Single source of truth for everything we want to build, fix, or decide — and for the
**decisions already made**, so they don't get re-litigated.

A *programme*, not a roadmap, because SportPool is now several distinct projects running under one
banner rather than one ordered list. Day-to-day delivery is still ordered by priority
(**Now → Later**) and tagged by category; the **Projects** below are the larger bodies of work those
items roll up into.

## Where this stands

> **Rewritten 2026-09-02** from a full audit against the working tree, git and the migration set.
> The paragraph this replaces described three live 🔴 risks, two of which turn on the claim that
> *"this product has no soft-delete anywhere."* **That claim is no longer true**, and leaving it
> standing was making the register point at the wrong things. What is written below is what the code
> says today.

### 2026-12-14 — design review: seven decisions made; all six build steps live

> **Ryan, 2026-12-13/14:** review the whole design system, web and app together, then decide one item
> at a time.

**The review:** `drafts/2026-12-13_design_system_review.md` (93 findings). Visual version:
https://claude.ai/artifact/R2dZo32HF2BP7hpZgu7AKJ

**Decided** (full records under *Decision 18–24*, below Decision 17):

| # | What | Programme |
| --- | --- | --- |
| 1 | Club crests everywhere; bars plan ready as the fallback (`drafts/2026-12-14_club_marks_plan.md`) | Decision 18 |
| 2 | Crew decisions only in Needs you on the website too, plus an Activity dot | Decision 19 |
| 3 | ⚠ AMENDED: no website tab bar (Ryan, after seeing it in Safari); top menu + phone hamburger stay, "Dashboard" → "Home" | Decision 20 |
| 4 | Faces on the website leaderboard; one initials circle | Decision 21 |
| 5 | ⚠ AMENDED twice: the Pools page keeps the app's Pools-tab card; Home uses the app's Home card (phones: a sideways row, 16 Dec; tablet and desktop: a grid, 17 Dec) | Decision 22 |
| 6 | Geist Mono for numbers everywhere | Decision 23 |
| 7 | Automatic / Light / Dark in Settings on both | Decision 24 |

**Also checked: broken in front of members** (each fix its own yes):
1. ✅ **LIVE 2026-12-14** (Ryan: "Yes, push it"; `24d3fdb4` pushed `02b64afe..24d3fdb4`, Vercel
   deploy succeeded, merged into local master `ac94366b`). The landing page's "GOAL" banner was 1.36:1
   (`app/LiveBoard.tsx:135`). It's now `text-midnight`; measured live as `rgb(11,15,26)` on gold, 11.7:1.
2. ✅ **LIVE 2026-12-14** (same commit). The public demo pool and join pages were unreadable in dark
   mode; both now have `light-scope`. Checked on sportpool.io in the iOS Simulator's Safari with the
   phone in dark mode. The simulator draws the page's emoji as "?" boxes, which is the simulator, not
   the page.
3. ✅ **LIVE 2026-12-14, over-the-air** (Ryan: "Yes, publish it"). Commit `e45c97be`, pushed
   `24d3fdb4..e45c97be`. Production, runtime 1.3.0: iOS group `c6b215ec`, Android group `0476e132`,
   published from a clean copy.
   - Before: the app's empty Home said "Coming soon" for Create and Join.
   - Now: both buttons open the real flows. The wording splits between "never in a pool" and "pools
     all finished", and "World Cup" is gone.
4. ✅ **LIVE, same update.** Before, the iPhone long-press menu said "Coming soon".
   - Now it uses the kit's ActionSheet on both platforms. View Leaderboard and Make Predictions open
     the right tab (Duel for Showdown), and Make Predictions is hidden for finished pools.
5. ✅ **LIVE, same update.** Before, the app's league leaderboards crowned a podium before anyone
   scored.
   - Now one rule, `mobile/lib/leaderboardPodium.ts`, covers all three boards: no podium and "—"
     ranks until anyone scores. Unit-tested.
   - A guard test now fails on any `Alert.alert('Coming soon')` in member code.
   - **Tested in the iOS Simulator** (a local dev build, Xcode 27.2 + iOS 27.2 runtime) on a new test
     account and on Ryan's account.
   - **Not seen live:** the unscored podium (the only such pool is someone else's), the "pools
     finished" wording, and Android.
   - **Spotted while testing, all separate:**
     - the app Showdown table shows "0 duels" for everyone and isn't in points order (the code
       review's R5-06);
     - only Serie A has a logo on the create screen;
     - the notifications prompt still uses World Cup examples;
     - the "Pool" header chip fix is unpublished on local master.

**Build step 3 — website navigation: ✅ LIVE 2026-12-14** (Ryan: "Yes, push it").
- **Shipped:** pushed `e45c97be..bdb9bc23` (`cf9bfcda`, `a6e6305c`, `bdb9bc23`). Vercel success; the
  new `/api/me/activity-dot` went 404 → 401 signed out. Local master merged (`b61ac245`). Plan:
  `drafts/2026-12-14_step3_web_navigation_plan.md`.
- **What's live:**
  - "Dashboard" is **Home** in the header, the phone menu and branded pool headers (address
    unchanged). Branded pool headers gain Activity.
  - **Activity dot** (Decision 19) on the header link, in the phone menu and on the menu button.
    - The rule is `lib/activity/dotRule.ts`, read by `lib/activity/readActivityDot.ts` with the
      Activity page's own readers, cheapest first.
    - The browser asks at most once a minute per tab (`lib/activity/useActivityDot.ts`).
    - On the Activity page, the page's own list drives it.
    - The feed's mention rule now shares `isMentionOf`.
  - **Crew strip gone from the Dashboard,** with its read. The card and pill it held are now
    `components/crews/CrewNeedCard.tsx`, which Activity uses.
  - Phone menu icons: Pools gets the app's trophy, and Activity gets a bell (it had none).
- **Not shipped:** the phone tab bar. It was built and shown in iPhone Safari, then turned down by
  Ryan (Decision 20, amended). The old dormant `BottomNav.tsx` is left as it was.
- **Tested** at phone width in the built-in browser and in iPhone Safari (simulator), on Ryan's
  account, light and dark.
  - The dot matched Activity's "Needs you 5".
  - One dot request across several page changes.
  - Types clean, all 284 test files pass.
- **Cost:** the dot read took ~2.1s from Ryan's Mac on his 15 league pools. That's about 20 round
  trips in a row at ~100ms each; it should be far lighter next to the database. The live figure is
  in the `/api/me/activity-dot` perf log.
- **Known gap:** the app's Pools tab also has a dot (unread banter or pending actions). The website
  has none; neither decision asked for one.

**Build step 4 — website cards + faces: ✅ LIVE 2026-12-15** (Ryan: "Yes please" to pushing the
website and publishing the app update).
- **Shipped:**
  - Website: pushed `bdb9bc23..b290ce7c` (`3da69e0c`, `52c06652`, `c65cae14`, `77acf6f6`,
    `b290ce7c`). Vercel success 2 minutes after the push; GitHub shows the commit deployed to
    Production.
  - App, over the air: production, runtime 1.3.0, from a clean copy at `b290ce7c`. iOS group
    `bc6c081e`, Android group `ee021221`. The app part is only the amber (2 files).
  - Local master merged (`06bf0268`). Plan: `drafts/2026-12-14_step4_web_cards_and_faces_plan.md`.
- **What's live:**
  - **One pool card (Decision 22):** the website's Home and Pools page both use the app's Pools-tab
    card at every width (`components/pools/AppPoolCard.tsx`). The old `PoolCard.tsx` and its
    showdown-card dev page are gone. Phones stack full cards on Home; desktop uses the Pools page's
    two columns.
    - ⚠ Superseded on Home: Decision 22 was amended on 16 Dec (phones get the app's Home card in a
      sideways row) and 17 Dec (tablet and desktop get it in a grid, `DesktopHomeCard`). The Pools page
      still draws `AppPoolCard`.
    - The card's numbers come from the app's own rules, copied to `lib/pools/appCardBlocks.ts` and
      `lib/pools/picksStatus.ts` and held to the app's by a parity test (24 cases).
    - The server formats each cell (`lib/pools/webCard.ts`), so the browser only draws.
  - **Faces (Decision 21):** on leaderboard rows (phone and desktop), the podium (medal emoji gone),
    the Last Man Standing board (still no rank) and the Showdown ladder, through
    `components/avatar/PersonFace.tsx`. Initials follow the name each row shows, as the app does.
  - **One initials circle:** the member's flat avatar colour with dark ink (`groundInkFor`) in place
    of the white-on-gradient circle. Tested on all 22 colours. Banter's message list and reactions
    list use it too.
  - **Readable amber:** "Predictions needed" is `amberText` (#B45309 light, 5.0:1; #FBBF24 dark) on
    both the website and the app. Before, the fill amber read 2.15:1 as text.
  - **Fixed along the way:** the Showdown ladder and Banter's reactions list were ignoring members'
    chosen colours.
- **Removed, flagged to Ryan:** the Pools page's admin "invite more" box (Copy Link / Copy Code on
  pools under 10 members). The app's card has no such box; admins still share from inside the pool.
  Bring it back only if Ryan asks.
- **Tested** on localhost from the clean copy on Ryan's account, light and dark, desktop and phone
  width, in iPhone Safari (simulator), and the app change in the dev build. Every card checked
  matched the app's numbers. All 287 test files pass; types clean. The signed-in pages weren't
  re-checked on sportpool.io after the deploy (no sign-in there in the browser pane).
- **Cost:** faces download the avatar art once per browser (177 KB compressed), and only when
  someone on the page has a built avatar. Banter already uses the same file.
- **Still open (not in this step):**
  - the Showdown banner and duel screens still show initials;
  - Banter's grey placeholder circles (presence, typing, sidebar);
  - a branded pool's picks ring uses the brand navy, faint in dark mode, in both apps;
  - the green "COMPLETED" chip is low contrast in both apps;
  - `lib/pools/card.ts` keeps exports only its tests use.

**Build step 6 — Automatic / Light / Dark in Settings, both platforms: ✅ LIVE 2026-12-15** (Ryan: "Yes,
go live"). Carries out Decision 24. This was the last step of the design review's build order.
- **Shipped:**
  - Pushed `28140a94..2a7b440a` (`ed4358d8` app, `2a7b440a` website). Vercel success.
  - App, over the air: production, runtime 1.3.0, from a clean copy at `2a7b440a` (no `*`). iOS group
    `12c612e4`, Android group `ef12eebb`. Bundle check: `sportpool-device-prefs` 1 in each.
  - ⚠ **Local master is NOT merged yet:** another session has unsaved changes in
    `mobile/app/(tabs)/profile.tsx`, which this step also changed (the Account tile's caption). Merge
    `origin/master` into local master once that work is saved.
  - Plan: `drafts/2026-12-15_step6_appearance_setting_plan.md`.
- **What's live:**
  - **App:** Profile → Account → Appearance, Automatic / Light / Dark, Automatic by default. Kept on
    the phone in its own small store (`lib/appearanceStore.ts`), read before the first frame, kept
    through sign-out. One switch for the whole app (`Appearance.setColorScheme`, called only there),
    so the status bar, alerts and sheets follow; the app's own theme reads the choice directly, so a
    switch is instant and launch opens in the right mode. A test fails if a second switch appears.
  - **Website:** the header buttons are gone (main header and a pool's header, desktop and menu). The
    only place is Profile → Account → Appearance, now Automatic / Light / Dark. Earlier choices kept.
    A test fails if anything else changes the mode.
  - **Dark-mode fix alongside:** the tap-to-show XP label on a pool's analytics tab (white on near-white
    in dark).
- **Tested:** iPhone simulator and Android emulator on Ryan's account (each choice against a light and
  a dark phone, restart, status bar, alert); the website locally (card, header, phone menu, reload). A
  dark sweep of the main website pages found nothing new. All 293 test files pass.
- **Known limits:**
  - on Android the keyboard follows the phone, not the app (keyboards are their own apps);
  - going from Dark back to Automatic takes about a second (the app waits for the phone to report);
  - the plain splash colour before the app starts follows the phone;
  - not seen on screen: the iPhone keyboard (the simulator uses the Mac's), the XP label fix, a branded
    pool's header.
- **Still open from the review:** a branded pool's picks ring (faint navy in dark), the green
  "COMPLETED" chip, and the blue and red buttons' contrast (a palette decision for both themes).

**Build step 5 — app numbers in Geist Mono + club crests back: ✅ LIVE 2026-12-15** (Ryan: "Yes, go
live").
- **Shipped:**
  - Pushed `b290ce7c..28140a94` (`ac8c48ea`, `7622ee9a`, `bd20c23d`, `9d9a7a1d`, `f998fe08`,
    `28140a94`). App files only — the website build skips `mobile/`; Vercel success.
  - App, over the air: production, runtime 1.3.0, from a clean copy at `28140a94` (no `*`). iOS group
    `8ff1b890`, Android group `34969158`. Bundle check: `GeistMono_700Bold` 1, `RobotoMono` 0,
    `Menlo-Bold` 0; both Geist Mono weights are in the asset list.
  - Local master merged (`109e4842`). Plan: `drafts/2026-12-15_step5_app_numbers_and_crests_plan.md`.
- **What's live:**
  - **Numbers (Decision 23):** every number in the app is Geist Mono, through one theme name
    (`fontFamilies.num` / `numRegular`), loaded per weight. Roboto Mono and the iOS-only Menlo are gone.
    A guard test fails if a screen names a number font itself. One known exception,
    `app/create-pool.tsx:1264`, waits on another session's unsaved work there.
  - **No fake bold on Android:** 51 number styles asked for a heavier weight than the font file, which
    Android draws as a smeared synthetic bold. The face carries the weight now.
  - **Crests (Decision 18, Part A):** every club mark goes through one `ClubMark`
    (`components/ui/ClubMark.tsx`) with the crest/bar switch in `lib/design/clubMark.ts`
    (`'crest'`). `TeamMark` is deleted. A guard test fails if a crest is drawn anywhere else (the World
    Cup flag files are allowed). A 25th place the plan missed — the Last Man Standing picks wall — has
    its crest back too.
  - **Deviations from the plan, told to Ryan:** Pick'em score row crests are 24 not 28 (Bournemouth
    fits); the Next kickoff card is crest over name, matching the match header (his 2026-09-21 rule);
    the Showdown team sheet keeps its 16pt codes and lets the crest shrink on small phones; the match
    header's colour rule is gone and the 64pt crest folds to 26 beside the code.
  - **Two existing bugs fixed first (Ryan: "Fix both first"):**
    - the folded match header cut "NEW" to "NE…" and Werder to "W…" on both platforms — the code slot is
      66 (was 58), checked against every code in `league_clubs` (widest NEW, 59.9), guard test added;
    - on Android in dark mode, your own row on the Pick'em, Table and Last Man Standing boards was pale
      lavender with an unreadable name. All four boards now use one rule
      (`components/pool-detail/currentUserRow.ts`) that blends the tint from the theme; Android light
      mode moves slightly bluer, to today's primary. Test added.
- **Tested** on Ryan's account in the iPhone simulator (light and dark) and, for the first time, on an
  Android emulator (Pixel, dark) with a local debug build — Maven Central now works. All 958 app tests
  pass; no new type errors.
- **Still open:**
  - **API-Football's terms are unread** (behind a bot check). They decide crests, the league logos the
    create-pool screens already show, and any further league logos — Ryan to read.
  - **League logos = a separate decision** (Ryan raised it 2026-12-15, agreed to keep it out of step 5):
    the removed white silhouettes were altered and stored, the IP audit's top item, and can't return as
    they were; unaltered logos are hot-linked like crests and need a design for the pool card's coloured
    edge. Order: Ryan reads the terms → options drawn → he picks.
  - the Last Man Standing leaderboard's pick crest wasn't seen (picks hidden that round);
  - the Showdown duel deep link showed a raw route title once (not investigated).

**Colour fixes — ✅ LIVE 2026-12-16** (Ryan: "Plan the remaining colour fixes", then "Yes please" to Part 1
and buttons option A, then "Yes" to going live). Plan `drafts/2026-12-16_colour_fixes_plan.md`.
- **Shipped:** commit `e7c9292b`, pushed `e537e8b7..e7c9292b` (Vercel success; the live stylesheet serves
  `--sp-primary-fill #2b57d9`). App over the air from a clean copy at `e7c9292b` (no `*`), runtime 1.3.0:
  iOS group `e8eef592`, Android group `fae8fbfa`.
- **What's live, both platforms:**
  - **Filled buttons and badges** with white text use one deeper shade in both themes: blue `#2B57D9`
    (6.1:1), red `#CE2F2F` (5.2:1), green `#157038`. New colour names `primaryFill`/`onPrimary`,
    `dangerFill`/`onDanger`, `successFill`/`onSuccess` (website: `bg-primary-fill text-on-primary` etc.).
    Covers the kit buttons, selected filter pills, unread and LIVE badges, rank-change badges, the Banter
    button and your own Banter bubbles. The bright brand blue stays for links, chips, rings and selections.
  - **Gold and amber fills** carry near-black text (`onAccent` `#0B0F1A`): level 10 pill, podium medal
    numbers, the website's warning buttons.
  - **Picks ring** is lifted to 3:1 on its card, keeping its hue (app `clubOnSurface`, website copy
    `lib/design/colourOnSurface.ts`, a test keeps them equal). Dark mode: Premier League, Ligue 1, Champions
    League and Road To Glory rings now visible.
  - **COMPLETED chip** text is `greenText` (`#157038` light, `#34D972` dark). **Level 8–9 pill** is
    `amberText` on a 10% amber tint.
- **Guard test** `lib/design/__tests__/onFill.guard.test.ts` fails if white text goes back onto a raw
  blue/red/green/gold fill on either platform, or if a fill/text pair drops under 4.5:1.
- **Checked** on the iPhone simulator (light and dark), the Android emulator (dark) and the website (both
  themes). Full test run: 306 test files, 3,880 tests passed.
- **Still open (not in this plan):** brand blue used as **text** is 4.3:1 on white (links, the ADMIN chip,
  the app's level 4–7 pills); small grey secondary text (3.2–3.6:1); the form-dot colours; the app's award
  dot ink icon on gold in dark mode. CreatePoolModal keeps one `border-primary-500` (cosmetic).

**Design system v2 — plan written, step 1 ✅ LIVE 2026-12-16.** Plan `drafts/2026-12-16_design_system_v2_plan.md`
(Ryan: "Yes, write it"): 7 v2 steps + an accessibility list (A1–A6), 17 decisions, each step its own yes.
Step 1, wrong words and small fixes (Ryan: "Yes, build step 1" with D1 "Sign in" and D2 "Activity", then
"Yes, go live"):
- **Shipped:** pushed `e7c9292b..9ac87223` (`53797958` and `6b2cb180` are the 4 December fixes
  `f9fa31bb` and `08654428`, never shipped until now; then `9ac87223`). Vercel success; live `/login` is
  titled "Sign In" and unknown pages answer with the new 404. App over the air from a clean copy at
  `9ac87223` (no `*`), runtime 1.3.0: iOS group `dcb400e1`, Android group `e65c3434`.
- **What's live:** app league pool headers name the game (they said "Pool"); "an hour before the first
  kick-off" on the website and in both create-pool flows; one sign-in verb on the website, and the last
  "Dashboard" buttons say Home; "Your Activity" with "From your pools and crews" on both; World Cup
  words gone from the website's empty Pools page, the app's third welcome slide (now the four league
  games) and the create-pool examples; Last Man Standing's saved message the same on both; the Pools
  link lit inside a pool; the phone menu's Sign Out icon; error pages on the house style plus a new
  not-found page; level 10 in Banter and XP no longer white on gold (the guard test now reads `lib/`);
  the app's unused full-screen Banter deleted.
- **Checked** on the website, the iPhone simulator and the Android emulator (dark). 307 test files pass.
- **Noticed, not changed:** the FAQ says "go to your dashboard"; welcome slide 2 mentions "perfect
  groups" (a World Cup badge); slide 3's gold heading is faint on white (v2 step 2).
- ⚠ Local master is still not merged with origin (another session's unsaved files); `f9fa31bb` and
  `08654428` are on both now, under different SHAs.

**Accessibility A1 — ✅ LIVE 2026-12-16** (Ryan: "Yes, build A1", then "Yes, go live"). Website only.
Pushed `9ac87223..008693c9`, Vercel success.
- **Form labels name their fields:** `FormField` ties its label to the one field it holds (`useId`,
  `components/ui/formFieldContext.ts` read by the kit `Input` and `Select`), with the helper or error
  line as the description. Sign-in no longer names its password field "••••••••". A field holding a
  picker or text keeps a plain label. Autofill hints on sign-in, sign-up, reset, contact and change
  password.
- **Named:** the Pools searches and dropdowns, Profile's history filters (Status is a named group with
  pressed state), and all 13 icon-only buttons (7 member-facing "Close", 6 admin).
- **The leaderboard opens by keyboard:** the member's name is a real button on the podium, desktop rows
  and phone cards; rows stay plain so a screen reader still reads rank, points and form.
- **Checked live:** the contact page's six labels point at their fields (with autofill hints); The
  Road To Glory board has 43 name buttons and no unnamed icon button. Sign-in, sign-up and forgot
  password are drawn in the browser in production and the browser pane is signed in, so those were
  checked on the local build of the same code (labels → fields, autofill, hints linked). Locally, Enter
  on a focused name opened the breakdown and Tab was one stop per row. Guard
  `components/ui/__tests__/formField.guard.test.ts`. Not done: a VoiceOver or axe pass.
- **Noticed, not investigated:** a World Cup breakdown said "No completed matches with predictions yet"
  for a member with 5,950 match points (The Road To Glory, HotStreak). Home's greeting ("Good
  Evening") is worked out from the clock on the server and again in the browser
  (`DashboardClient.tsx:516`), so they disagree late at night and React logs error #418; older than A1.

**Design system v2 step 2 — colour ✅ LIVE 2026-12-16** (Ryan: "Yes, build step 2" with D3–D5 as
recommended, then "Yes, go live"). Pushed `008693c9..7db83589` (Vercel success; the live stylesheet
carries the new values). App over the air from a clean copy at `7db83589` (no `*`), runtime 1.3.0: iOS
group `3d1faa16`, Android group `814bee3a`.
- **Grey text (D3):** slate light `#7B87A8` → `#5F6A8A` (3.58 → 5.36:1 on white, 4.74 on tiles), both
  platforms; the email grey follows (a test ties it to the palette; nothing sent).
- **Blue words (D4):** new `primaryText` (`#2B57D9` light, `#7FA4FF` dark). ⚠ Dark differs from the plan's
  "today's blue": `#5B8AFF` is 4.22:1 on its own chip. 149 website and 84 app small-text uses moved; the
  wordmark, brand spans, big two-tone titles and big numbers keep the bright brand blue.
- **Form dots and tiers (D5):** light-mode shades that pass 3:1 on tiles (exact `#A98718`, W+GD `#259D32`,
  winner `#0090DD`), `tierNone` for the no-pick dot (was the silver border colour), `*Text` shades for tier
  words, hot/cold streak shades, and the same for Showdown's W/T/L dots (`duelWon`, `duelTied`). Dark keeps
  the bright values. Cards and the app's leaderboard legend no longer hard-code the old colours.
- **Also:** level words (`goldText`, `skyText`, `levelTextColor` on both), the award dot's icon on gold in
  dark mode.
- **Guard** `lib/design/__tests__/textColour.guard.test.ts`. 309 test files pass. Checked on the website
  (light), iPhone simulator (light) and Android emulator (dark).
- **Found, not fixed (next colour item):** status colours as WORDS still fail in light — green points
  ("+100"), amber bonus totals, red text: ~25 places in the app, ~235 on the website.

**Design system v2 step 2b — status words ✅ LIVE 2026-12-16** (Ryan: "Yes, build step 2b", then "Yes, go
live"). Pushed `7db83589..f7f0ca7b` (Vercel success; the live stylesheet has `--sp-red-text` and the four word
classes). App over the air from a clean copy at `f7f0ca7b` (no `*`), runtime 1.3.0: iOS group `b6c45621`,
Android group `f5a44df0`.
- Green, amber, gold and red used as WORDS now take their readable shades: new `redText` (`#D01212` light,
  `#F87171` dark), with `greenText`, `amberText`, `goldText`. Website 275 places, app 221 (points, bonuses,
  statuses, chips, error lines, destructive buttons).
- Kept bright on purpose: website pages on an always-dark band (landing hero, Showdown band and reveal,
  branded landing, demo, TV); in the app the dark Next Kickoff card, away-team colours, table-zone bars,
  level rings and icon tints. App dark mode is unchanged (the word shades equal the dark colours).
- Guard `textColour.guard.test.ts` extended. 309 test files pass. Checked website (light) and iPhone (light).
- ⚠ The guard sees direct patterns only; a new helper that returns a bright status colour for words needs a
  human eye at review.

**Design system v2 step 3 (foundations) + accessibility A5 (Reduce Motion) — ✅ LIVE 2026-12-16** (Ryan:
"Yes, build both" with D6–D12 and A-b as recommended, then "Yes, go live"). Pushed `f7f0ca7b..6d4fd0d2`
(Vercel success; the live stylesheet has the tint, motion and 4px-corner rules and the Reduce Motion rule).
App over the air from a clean copy at `6d4fd0d2` (no `*`), runtime 1.3.0: iOS group `26ec8f0e`, Android
group `f817b979`.
- **Step 3, nothing moved on screen:** one type scale on both (10 · 11 · 12 · 13 · 14 · 16 · 18 · 20 · 24,
  display 28/32; the website's `text-10` … `text-24`); spacing 6 and 10 joined the scale; a 4px corner;
  four tint strengths; three speeds and two curves; a `glow()` for the app's coloured shadows. The website's
  `rounded-xl/-md/-full` became `rounded-chip/-inset/-pill` (288, same sizes). Guards `typeScale.guard`
  (the website's type styles now tested against the app's) and `foundations.guard` (mirrors, and ratchets
  that let raw sizes, tints and speeds only go down). D7, D8, D11, D12 apply in step 6.
- **A5:** with Reduce Motion on, the website lands every animation at its end (spinners keep turning) and
  the Showdown reveal keeps its beats as fades (no tunnel motion, zoom or flash); the app's sheets stop
  sliding, pulses and press bounces stop, menus appear at once, and the walkout keeps its clues and haptics
  on time without the dolly, rise, shake or flare. Guard `lib/__tests__/reduceMotion.guard.test.ts`.
- ⚠ **Reduce Motion not yet seen on a device:** the simulator has no switch for it and the Mac's setting was
  not changed. Check on a phone or Mac with Accessibility → Motion → Reduce Motion, in a Showdown reveal.

### 2026-12-13 — what's left of the data doc's recommendations, in one place

> **Ryan, 2026-12-13:** keep these in mind from this document, and **now do another full review of the
> codebase.** The review's findings are checked against this list, so known items aren't reported
> twice. Each fix is its own yes.
>
> **The review's map: `drafts/2026-12-13_full_code_review.md`.** It has 159 findings from 11
> reviewers, each with file and line. There are 5 🔴 to fix first, all checked:
> - anyone can read every pool's join code;
> - league admins can read open picks;
> - Last Man Standing leaves early joiners out of round 1;
> - Banter shows picks-only points in Showdown;
> - deleted accounts stay on the email list.
>
> **The fix plan: `drafts/2026-12-15_five_red_fixes_plan.md`** (order: views → admin picks →
> email list → Banter → Last Man Standing; each ship step its own yes).
> - ✅ **Fix 1 LIVE 2026-12-15 — the join codes are closed.** Migration **210** dropped
>   `v_pools_overview`, `v_leaderboard`, `v_matches` and `v_shadow_worker_runs`, which nothing
>   used. Verified:
>   - a signed-out read of each now returns 404 (PGRST205);
>   - Supabase's security advisor has no ERROR-level lint left;
>   - `v_tournament_podium` (already `security_invoker`) is untouched.
>
>   Pushed as `ff129d2b` (SQL only, no website change). Each view's definition is kept in the
>   file's DOWN section.
> - ✅ **Fix 2 LIVE 2026-12-15 — a league pool admin waits for the reveal.** Migration **211**
>   dropped the policy "Pool admins can view all league predictions" (050, no lock condition).
>   - **Rolled-back proof first,** counts only, as DDWRW6SU's admin (the only live league pool
>     with rival picks). Before → after:
>     - rival open-week picks: 20 → 0;
>     - all rival picks: 1,100 → 0;
>     - own picks: 100 → 100.
>   - **Same read on the live database after applying:** 0 · 0 · 100.
>   - **What remains:** the four own-entry policies.
>   - **Untouched,** because both go through the admin client: the server's after-lock reveal
>     and the super admin's support read.
>
>   Pushed as `99330401`.
> - ✅ **Fix 3 LIVE 2026-12-15 — a deleted account leaves the email list.** `29e10458` (deploy Ready):
>   - `removeContactFromResend` now deletes the whole Resend contact by email
>     (`contacts.remove({ email })`, no deprecated `audienceId`).
>   - `/api/account/delete` (website and app):
>     - reads `users.email` before the deletes;
>     - after the `users` row and the sign-in account are gone, removes that address, and the
>       sign-in email when it differs;
>     - a Resend failure is logged and never blocks the deletion.
>   - Tested with a mocked client; no real Resend call yet. It covers deletions from now on.
>   - ✅ **Accounts deleted before the fix, CLEANED 2026-12-15** (Ryan: "Count them", then
>     "Remove the 45"):
>     - **The count:** 45 Resend contacts matched no account, by `users.email` or by sign-in
>       email. They were checked by md5 inside the database, twice; no address was shown. All 45
>       were in General and subscribed, created April–June 2026.
>     - **The removal:** 45 removed, 0 errors. The script removed only contacts on the verified
>       hash list, and would refuse to run unless exactly 45 matched.
>     - **After:** Resend holds 4,818 contacts (General 4,817). The 4,817 matching a member are
>       unchanged, and 0 have no account. Nothing was sent.
> - ✅ **Fix 4 LIVE 2026-12-15 — Banter's Showdown standings show the leaderboard's total.**
>   `a4935894`:
>   - **Website:** Banter's sidebar and "Drop Standings" read `buildBanterScoreMap()` (picks + duel
>     points through `seasonTotalPoints`).
>   - **Server:** the league leaderboard rows gain a `duel_points` field beside `total_points`.
>   - **App:** both "Share standings" buttons use `standingsTop5()`. The app half of the same bug
>     was found 2026-12-15.
>   - **Checked on DDWRW6SU:** all 12 rows now read in rank order (3 were out of order before);
>     #1 is 8,400 = 4,900 + 3,500.
>   - The two standings posts already in Banter keep their old numbers (members' chat history).
>   - **App update published 2026-12-15:** iOS `e52d1d33`, Android `ae9f49b5` (runtime 1.3.0,
>     `a4935894`, no `*`, `standingsTop5` in each bundle). Website deploy Ready first.
> - ✅ **Fix 5 LIVE 2026-12-15 — a member who joins before the round's first lock plays that round.**
>   - **The rule (Ryan):** a member who joins before the pool's picks lock for a round's first
>     matchweek is in that round and can pick. One who joins after that lock (1 hour before the
>     first kickoff) waits for the next round.
>   - **Migration 212 applied:**
>     - an AFTER INSERT trigger on `pool_entries` adds the entry to the open round if its first
>       matchweek hasn't locked;
>     - `enforce_lms_pick_before_lock` refuses an entry with no survivor row (live md5 `f5781e83`
>       = file).
>   - **Rolled-back proof first:**
>     - the old function stored a non-survivor's pick (the bug);
>     - after 212, a join before the lock (4JH7JB9G) was added to the round;
>     - a join after the lock (K3EAYX42) was not, and its pick was refused;
>     - a survivor's pick still landed.
>   - **Website:** "You join the next round" replaces the club grid. Pushed as `1b7d2e91`
>     (deploy Ready 02:13 UTC 16 Dec).
>   - ✅ **68CH7AS2 round 1 REPAIRED 2026-12-15** (Ryan: "Apply the 68CH7AS2 repair"), using
>     `scripts/repair-68CH7AS2-lms-round-1.sql`, after a dry run with the same result:
>     - the two left-out members now have survivor rows (out in MW5, sharing the round);
>     - their MW5 picks are settled `eliminated`;
>     - rounds_won: 050764a6 2→2 · 48cb54b0 0→1 · b26d55dc 3→4;
>     - no notice queued.
>
> **All five 🔴 from the second review are fixed and live (2026-12-15)**, including the Resend
> clean-up of accounts deleted before fix 3.
>
> **Next (Ryan, 2026-12-15: "🟠 fixes first", before the design polish):**
> `drafts/2026-12-15_four_orange_fixes_plan.md`. Four security and fairness 🟠:
> 1. the old repair function anyone can run;
> 2. Last Man Standing picks changed after the lock;
> 3. three open redirects (login, sign-up and the auth callback, not one);
> 4. "deadline changed" notices any admin can repeat.
>
> - ✅ **Fix 1 LIVE 2026-12-15:** migration 213 took EXECUTE on `league_score_missed_fixtures` away from
>   PUBLIC, anon and authenticated.
>   - A signed-out RPC call now gets 401 (42501).
>   - `postgres` and `service_role` keep it. Pushed as `8eb6947b`.
>   - **Noted, not changed:** six more read-only `league_*` SECURITY DEFINER functions are still
>     anon-executable. They are listed in 213's header, for a separate review.
> - ✅ **Fix 2 LIVE 2026-12-15:** migration 214.
>   - **What changed:**
>     - the LMS FOR ALL write policy became INSERT + UPDATE (no DELETE);
>     - a guard keeps `result` / `settled_at` / `fixture_id` engine-only;
>     - live guard md5 `74466b2c` = file.
>   - **Rolled-back proof first,** as a K3EAYX42 member's session:
>     - before 214, the member could rewrite a locked pick's result and delete it (the bug);
>     - after 214, both are refused;
>     - a new open-week pick saves with the engine columns empty, even when the member sent them;
>     - changing a pick by upsert still works;
>     - the settle step still writes results.
>   - Pushed as `1b7cc689`.
> - ✅ **Fix 3 LIVE 2026-12-15:** `39bfd4fc` (deploy Ready). Sign-in, sign-up and `/auth/callback` now go through
>   `lib/safeRedirect.ts`: a same-site path, or `/dashboard`.
>   - The callback no longer builds `${origin}${next}`.
>   - **Checked locally, signed out:** the login page's Sign up link drops `https://evil…` and
>     `//evil…`, and keeps `/pools/…`.
>   - **Not checked:** a real end-to-end sign-in.
> - ✅ **Fix 4 LIVE 2026-12-15:** migration 215 added `pools.prediction_deadline_announced` (NULL on
>   all 645 pools).
>   - **What `/api/notifications/deadline-changed` does now:**
>     - it announces the STORED deadline, and the body must agree within a minute;
>     - it refuses league, archived and past-deadline pools;
>     - it sends once per deadline value, claimed by a compare-and-set before sending.
>   - Tested with 9 route cases; nothing real sent. Pushed as `4f22c9f7`.
>
> **All four 🟠 security/fairness fixes are done.**
>
> **Next — polish, Ryan's way (2026-12-15):** "The polish plan are going to [be] minor changes
> throughout the app that I share with you." So polish is a series of specific small changes Ryan
> shares. Each one is checked, built in a clean worktree, shown to him, and shipped on its own yes.
> The design review's structural "system v2" list stays in `drafts/2026-12-13_design_system_review.md`
> for reference.
>
> After these comes the design review's "system v2" polish plan.
>
> ✅ **Found on the way, FIXED 2026-12-15** (Ryan: "Fix that record"):
> - **The problem:** Supabase's admin user list failed at page 44 ("Database error finding
>   users").
> - **The cause:** one `auth.users` row (`a8ab643b`, created 2026-05-20, never signed in) had
>   NULL `confirmation_token` / `recovery_token` / `email_change_token_new` / `email_change`. It
>   probably also blocked that person's sign-in; not confirmed in Supabase's docs.
> - **The fix:** those four were set to `''`, the value every other row holds. It was guarded to
>   exactly one row, and nothing else on the row changed.
> - **Checked:** the admin list now reads all 49 pages, 4,837 users = the table total.
>
> Ten of the twelve recommendations are live; their entries are under *Recently shipped*. Plan:
> `drafts/2026-12-09_finishing_the_open_recommendations_plan.md`.
>
> **Waiting on a gate**
> - **Rec 2: the last five tables leave the change feed (migrations 205 + 207).** On 13 Dec the gate
>   looked met:
>   - `realtime.subscription` was empty;
>   - 24 h of Realtime logs showed sessions connecting with no change-feed subscriptions.
>
>   App launches can't be measured: `eas update:insights` shows 0–2 devices per update. Needs a yes to
>   prepare, then another to apply. Details: *Members, Needs-you items and matches leave the change
>   feed* and *Chat leaves the change feed*.
> - **Rec 10: a fixture update goes out once per season (203).** From Mon 14 Dec, compare the weekend's
>   season and per-pool send counts. If they match, a settings write turns
>   `league_fixture_broadcast_per_pool` off (its own yes). Weeks later, a cleanup migration removes the
>   per-pool loop.
>
> **Owed checks**
> - A real signed-in pool page and app leaderboard call since steps 6–7 of item 9.
> - A real signed-in website Profile.
> - Both need logs further back than the Vercel CLI's last 50 rows. The Vercel connector can search
>   further once Ryan approves its team access.
>
> **Not on GitHub**
> - Local `master` is 93 commits ahead of `origin/master`. 21 of them carry code. They include:
>   - the files for migrations 193–200 (all applied in production; GitHub has none of them);
>   - 193's code half, `ce8b73ea` ("a cleared pick is deleted, not scored"), never deployed;
>   - October's notification and league-notice work (`bbc3e60e` to `99381bc1`).
> - Some may have reached production under another hash: check each before picking it out. Never push
>   `master` wholesale.
>
> **Not started**
> - Xcode Cloud's "OfficePools" workflow fails on every push. It doesn't affect the website.
> - Neither platform counts league picks in "Predictions" or shows league Prediction History.
> - Found on the way, from the plan:
>   - League Banter ignores taps (Showdown picks), so it has no crowd split.
>   - The tester gate never sees the app's API calls; it reads cookies only.
>   - The website's unread count includes deleted messages and blocked members' messages. The app
>     leaves them out.
>   - League `/live` reads score rows on World Cup pools that nothing uses, every 30 s per viewer.
>   - The World Cup part of the fixture sync still runs every minute.
>   - A removed member still receives the pool's chat channel until their token refreshes.
> - Four more found with the badges work, listed in *The stored badges are the real badges* (XP from a
>   partial read, Top Dog's +100 XP, 46 entries' stored XP, backfilled unlock dates).

### 2026-10-04, late — the "unpushed" notes, checked against production

> Scope: every note in this document that said something was unpushed, not deployed or "in code
> only". Checked against git (local `master` = `origin/master` = `2265c5d9`, and `origin/Development`
> has nothing `master` lacks), the Vercel production deployment list, the EAS `production` branch
> (`eas update:list` and `update:view`), and read-only production reads: `sync_settings`, the
> `crew_invites` columns, three unauthenticated route probes, and
> `scripts/verify-league-stranded-fixtures.ts`. **I could not read `supabase_migrations` or `cron`**,
> so migration applies and cron jobs stay as their building sessions reported them. Each stale note is
> corrected in place, with this date.

**Since last update**

- **Nothing in this document waits on a push any more.** Vercel production
  `dpl_B3ZDxGLYtvAWR1B1WzF7XqMhoTMG` is READY at `2265c5d9` and aliased to sportpool.io, with no alias
  error. **The app is a separate channel.** The newest production OTA is from `8dc59ea3`
  (2026-10-04, 19:44Z iOS and 19:46Z Android, runtime 1.3.0). Anything committed after that reaches
  phones only with the next OTA.
- **When each "unpushed" item actually reached production.** The date is the first production
  deployment whose commit contains it.

  | Item | Commit | Web live since | The other halves |
  |---|---|---|---|
  | R22's guard, R1's archive, and everything on 2026-09-02's `Development` (the RN league reads, Showdown, LMS) | `6aa2831`, `8c42d1d`, `c98a037` | 2026-09-11 13:54Z (`dpl_BJoPWXP6…`, `14ce29e7`) | App: in every runtime-1.2.0 OTA, from 2026-09-28 02:27Z (`ee168d1c`) |
  | R30's stray-by-id | `fc23239` | 2026-09-27 20:33Z (`dpl_9bCps3qT…`, `1db25140`) | Server only: `/api/cron/sync-fixtures`, `league-reconcile`, `league-standings` |
  | R30's second fix, **not recorded here until now** | `2c06229c` | 2026-10-01 10:36Z (`dpl_HMxXCPMq…`, `31588dc0`) | Server only |
  | R32 (151) and R34 (152) | `6c51140c`, `bd7a7bb5` | 2026-10-03 02:35Z (`dpl_6uSca5oE…`, `406f644d`) | The fix is the database, applied 2026-10-02 per the fixing sessions. The push changed nothing for either |
  | Crews: P4, P5, steps 4–8, 8a, 8b, the R36 fix, the invite catch-up | `b31dcf10` … `cbced41a`, `42579aca`, `f105488b` | 2026-10-03 02:35Z (`dpl_6uSca5oE…`) | App: OTA from `406f644d` on both platforms, 02:41Z and 02:43Z (runtime 1.2.0). Notice switch on since 15:06Z |
  | Banter report + block (photos step 3.1) | `b03e294e` | 2026-10-03 23:16Z (`dpl_BnCy3JJB…`, `2e144f67`) | App: only the runtime-1.3.0 OTAs of 2026-10-04. The last 1.2.0 OTA (`7004821c`) predates it |
  | Showdown's draw fix and copy | `fdc1ba73`, `11ae5f9a` | 2026-10-04 22:52Z (`dpl_GNdVmRRj…`) | App copy: **not OTA'd** (**R38**) |
  | Showdown's odd-pool empty state | `1975b699` | 2026-10-04 23:11Z (`dpl_B3ZDxGLY…`) | Web only. The app has no copy of that line |

- **Checked in production this pass.** `/api/crews` and `/api/cron/crew-notices` answer 401, and
  `/crew-invite` answers 200. `crew_invites.token_hash` and `crew_invites.notified_at` exist (155 and
  156). `sync_settings.crew_notices_enabled` is `true`, set 2026-10-03 15:06:04Z. The stranded-fixtures
  verifier passes in all five leagues, with 0 stranded and 0 unreconciled moves.

**Now:** not re-ranked this pass. The first two items of the 2026-10-02 list are done: the Crews ship
(2026-10-03), and keeping the token in the fragment (`c79df712`, deployed with the ship). What is still
deploy-shaped:
1. **The R38 OTA.** The app's four Showdown copy surfaces still describe a draw that no longer exists.
   That is misleading copy, live, so it leads. ⚠ Publish only from a clean tree. `git status` shows
   another session's uncommitted edits under `mobile/`, and `eas update` bundles the working tree.
2. **R37's wizard item.** It is still blocked by the same uncommitted edits.

**Risk moves:**
- **R21: 🔴 → ✅ closed.** The risk was the gap between the code and production, and the gap is zero.
  It closed on 2026-09-11, reopened to 109 commits by 2026-09-19, closed again on 2026-09-27, and is
  zero today. Two things it does **not** close. Migrations 119, 120, 123–126, 128 and 129 are still
  individually unattested, and I can't query `schema_migrations` from here. And a migration that was
  written but never applied is a different failure from R21's: 138 was one (found 2026-10-04), and no
  deploy catches it.
- **R30: 🟠 → 🟡.** Both fixes are live: stray-by-id since 2026-09-27, and since 2026-10-01 a catch-up
  with no age floor and a reconcile that corrects a fixture the feed says was played elsewhere.
  Production shows 0 stranded fixtures today. **It is not closed, for two reasons.** The first
  deployed fix did not stop the second strand: five La Liga matchweek-7 fixtures sat unscored for 11
  days, found on 2026-10-01 from a screenshot. And nothing alarms on this class. The verifier is run
  by hand.
- **R15: 🟢 → ✅ closed.** Its own row said it stays until deployed. The hoist is in the 2026-07-31
  production deployment (`4877aae1`, the oldest I listed), and it is still at `HEAD`.
- **R1, R22 and R36 stay ✅,** but they are now closed on production, not in code only: R1 and R22
  since 2026-09-11, and R36 since 2026-10-03. **R32 and R34** are unchanged. Only their "not pushed"
  note was stale.
- **Counts:** 🔴 2 → **1**, 🟠 13 → **12**, 🟡 12 → **13**, 🟢 2 → **1**, closed 9 → **11**.

**Drift:**
- **R30's second strand (2026-10-01) was never recorded here.** It is now on the row.
- **The Crews ship (2026-10-03) was never recorded here.** Plan §7 records it (`6f604248`). Nor was
  the work around it: migration 157 (disband and restore, `0abb9088`, in the ship), link-a-pool
  (`12c4da4a`, `0ab51672`) and migration 163 (an answered invite forgets its address, `0f8a7fd1`,
  2026-10-04). The ship's facts are recorded above. The rest is **not reviewed** here.
- **R8 may be stale the other way.** This document says the feedback survey is unsent. A session note
  dated 2026-09-07 records it as sent, with 104 responses from 22–30 Jul. **Unverified:** I have no
  Tally access here, so R8 and its 🔥 Now item are unchanged.
- `SPORTPOOL_PROGRAMME 2.md` is still untracked in the repo root.

**Needs Ryan:** nothing new, and the count stays at 23. R21's *"timing call"* was a deploy call, and by
this document's precedent deploy calls are not counted. The R38 OTA is also a deploy call.

### 2026-10-02, 22:31 — R36 decided and fixed in code, unsent invites catch up, step 8 done; only the ship is left

> Scope: from `1bd9c6a8` to `81323706`, six commits. `42579aca` is the one-time-link fix (25 files),
> `f105488b` is the invite catch-up, `cbced41a` is step 8, and `d89a3181`, `be58ed1e` and `81323706`
> are the plan. I read the token,
> send, catch-up, link page, routes and claim in full, and ran the full suite and the type-check on
> `HEAD`. **Ryan's two calls reached me through the building session's briefs. I did not see either
> myself.** Production facts are the building session's and were not re-queried. The uncommitted work
> the late-night pass saw is the 155 fix, now committed.

**Since last update**

- **R36 is decided (Ryan, 2026-10-02): an email invite is claimed by a one-time link, never by its
  address.** He chose this over turning on *Confirm email* product-wide, and over dropping no-account
  email invites for now. *Relayed by the building session and recorded in plan §5 and §8b
  (`d89a3181`).* Recorded under *Decision 1 → Amended 2026-10-02*.
- **Built in `42579aca`, local and unpushed at the time.** *(2026-10-04: on production since
  2026-10-03 02:35Z, `dpl_6uSca5oE…`.)* **Verified in the tree:**
  - **The token** is 32 random bytes, and only its SHA-256 is stored (`lib/crews/inviteToken.ts:13-20`).
    It is armed in the same conditional update that marks the invite as sent, and only while the
    invite is still to an address (`lib/crews/notify.ts:367-377`). The link is
    `/crew-invite#<token>` (`:45`).
  - **The page:** `/crew-invite` is public, because it doesn't match `/crews`
    (`lib/supabase/middleware.ts:10`). Opening it answers nothing. Reading the invite and answering it
    are both POSTs (`app/api/crews/invites/link/route.ts`, `app/api/crews/invites/claim/route.ts`).
  - **The claim** is one conditional update that hands the invite over, answers it and clears the
    token (`lib/crews/store.ts:555-568`), so a link works once. The inviter can't take their own
    invite, and a forwarded link can't bring back someone a captain removed (`lib/crews/rules.ts:184`,
    `store.ts:551-552`).
  - **Address matching is gone.** `claimEmailInvites`, `claimInvitesFor` and `email_confirmed_at`
    appear nowhere in `app`, `lib`, `components`, `mobile` or `scripts`. The only mention is 155's
    header (grep).
  - **"Only the pool's admins see these names"**, on web and in the app
    (`components/crews/PoolCrew.tsx:71`, `mobile/components/crews/PoolCrewLine.tsx:88`). The
    late-night drift note closes.
- **Unsent invites now catch up (`f105488b`, migration 156). My late-night finding is resolved.**
  Verified in the tree:
  - Every invite send is claimed first, through `crew_invites.notified_at`, the same way seat notices
    are (`notify.ts:357-377`). So the moment of adding and the cron can both try, and exactly one
    sends.
  - `runCrewNotices` now sends every open invite that nobody has sent, oldest first, up to 200 a tick
    (`notify.ts:321-333`).
  - An invite made while the switch is off therefore goes out on the first cron run after the switch
    is on, and so does its link. Closing a crew revokes its open invites (`store.ts:291-297`), so the
    catch-up can't send one for a dead crew.
  - **Still by design:** a claimed send that then fails is logged and not retried (`notify.ts:392-400`),
    the same rule as seats (*"one missed beats two"*). An address invite in that state can't be
    claimed until a captain withdraws it and adds the address again.
  - *Building session, not re-checked:* 156 is applied to production (the column and the partial
    index `crew_invites_unsent`, confirmed by query).
- **Ryan approved the changed email sentence (2026-10-02).** It reads *"Use the button below to sign
  up and you'll find the invite waiting — tap Join once and you're in."* (`notify.ts:167`). It replaced
  *"Sign up with this email address…"*, which would have been false. *Relayed by the building session;
  recorded in plan §8b (`be58ed1e`).*
- **Plan §7 step 9 now includes the cron and the switch**
  (`drafts/2026-10-02_crews_plan.md:450-464`). Since 156, turning the switch on no longer has to race
  the deploy. The programme's ship list now matches the plan (*Crews → Status*).
- **Step 8 is done (`cbced41a`, 22:31).** `mobile/app/crews-concept.tsx` is deleted, along with its
  `Stack.Screen` in `mobile/app/_layout.tsx` and its dev row in `mobile/app/(tabs)/profile.tsx`.
  Nothing under `mobile/app`, `mobile/components` or `mobile/lib` still refers to it (grep). Plan §7
  marks it done (`81323706`).
- **Tests, run this pass:** the full web suite, 175 files, 2,696 pass and 7 skipped, including 8 new
  in `lib/crews/__tests__/notifySend.test.ts`. `tsc` gives the **R29** baseline only. The mobile tests
  pass 654, with 1 skipped (`npx vitest run mobile`). The mobile `tsc` gives 12 errors, none in a crew
  file. The building session calls 12 the baseline; I did not trace it.
- *Building session, not re-checked:*
  - Migration **155** is applied to production. The column, the CHECK
    `crew_invites_token_only_for_email` and the unique index `crew_invites_token` were confirmed by
    query.
  - `scripts/verify-crews-store.ts` passed 53/53 live on production as test accounts. That includes
    the link checks and the catch-up. It ran with the mailer's key removed, so nothing could reach an
    inbox. The cron part runs only when nothing else in production is waiting to be sent.
  - Production `crews`, `crew_invites` and `crew_members` are back to 0 rows.

**Now:**
1. **Step 9, the ship, on Ryan's say-so.** It is the only Crews step left, and nothing on the Crews
   side waits on a decision any more.
2. **Keep the token in the fragment on the sign-up path** (*Risk moves*). It is small, and it is the
   fix's own stated property.
3. **Read `seats_held` in both create flows.** It is silent, and unlikely.

*Rule applied: silent wrong data first, then blast radius × likelihood ÷ effort. Items 2 and 3 are
close, and both are low-likelihood.* **R35** still doesn't outrank the ship, and its trace is still
owed.

**Risk moves:**
- **R36: 🟡 → ✅ fixed in code, not deployed.** It was never live. No crew route is on production, and
  the fix goes out in the same push as the feature. Like R1 and R22, it is closed in code only. It
  becomes closed on production when the API deploys, with 155 and 156 already applied. *(2026-10-04:
  it did, on 2026-10-03 02:35Z, so R36 is closed on production. Residual 1 below was fixed before that
  deploy, in `c79df712`.)* Two residuals are recorded on the row and not numbered:
  - **The token leaves the fragment on the sign-up path.** When the reader is signed out, the page's
    *Sign up* and *Log in* links put `/crew-invite#<token>`, URL-encoded, into a `redirectTo` query
    parameter (`app/crew-invite/CrewInvite.tsx:87, :103, :108`).
    - So for the reader this page mostly serves, someone with no account yet, the token does reach
      the server in the `/signup` or `/login` request. It is also in the address of a page that
      loads Google Tag Manager (`app/layout.tsx:117-118`).
    - That contradicts the design note in plan §8b and the brief: *"never sent to a server … out of
      access logs and the page-view data Google Tag Manager collects."*
    - The exposure ends at the claim, which clears the token, and using it needs log or analytics
      access. Whether the GTM container records the query string is **unverified**.
  - **An invite to an address that already has an account still goes to that account**
    (`lib/crews/store.ts:428`). With confirmation off, whoever registered the address first gets the
    invite card. Plan §8b calls this platform-wide rather than a Crews hole, since a password reset
    still goes to the real inbox. That is the building session's reasoning. **No call from Ryan is
    recorded on it.**
- Counts: 🟡 from 11 to **10**, and closed from 8 to **9**.

**Drift:**
- ✅ **Resolved: unsent invites now catch up** (156, above). The late-night note that the switch had
  to be on at deploy no longer holds.
- **Carried from the late-night pass, still true at `HEAD`:**
  - The create route's `seats_held` is read by no client.
  - *Go Plus* is missing on both surfaces.
  - *"Private — crew pools always are"* becomes false once three privacy levels exist.
  - The preview line and the email's first line are tied together by a test
    (`lib/crews/__tests__/notify.test.ts:98-101`), not by shared code (`notify.ts:166`, `:182`).
- **Two of Ryan's calls are recorded second-hand:** the one-time link and the sentence. Both came
  through the building session, and both are also in the plan. That matches how the step 7 *"Copy
  approved"* was recorded.

**Needs Ryan:**
- ~~**Pushing.** A push is a deploy, and it is your say-so. `master` is 44 ahead after this commit.~~
  ✅ *Pushed; on production since 2026-10-03 02:35Z (noted 2026-10-04).*
- **R36, residual 2, only if you want to rule on it:** an invite to an address that already has an
  account goes to that account, whoever registered it. Plan §8b treats this as platform-wide.
- **`SPORTPOOL_PROGRAMME 2.md`** is still there. Untouched.

### 2026-10-02, late night — Crews web day two (8b) built, and R36 is confirmed; nothing pushed

> Scope: Crews only, from my last cut (`5a1b6ec4`, 21:46) to `16e9637c` (22:03), two commits:
> `050c0b57` (8b) and `16e9637c` (the plan). I read `050c0b57` in full and checked each claim in
> the brief against the tree. The tracked tree was clean when I started, so tests, the type-check and
> lint ran in place on the committed code. Production facts come from the building session and were
> **not** re-queried. I had no production access.
>
> ⚠ **R36 work began in the working tree during this pass, uncommitted.** By 22:19 it touched 17
> tracked files, including the Crews plan. It also added `lib/crews/inviteToken.ts` and its test,
> `app/api/crews/invites/claim/`, `app/api/crews/invites/link/`, `app/crew-invite/` and
> `lib/migrations/155_an_invite_is_claimed_by_its_link.sql` (22:08). **None of it is in this record**,
> except two lines that claim Ryan's call: one in 155's header and one in the uncommitted plan §5.
> Both are under *Drift* and *Needs Ryan*. Every citation below is to `HEAD` (`16e9637c`), not the
> working tree.

**Since last update**

- **8b, web day two, is built (`050c0b57`). None of it is pushed.** `master` is 36 ahead of
  `origin/master` (`53bef13e`) before this commit (verified). What remains for Crews: **R36's fix**,
  **step 8** (delete the concept screen) and **step 9** (ship). Verified in the tree:
  - **Create wizard** (`components/pools/CreatePoolModal.tsx` + `components/crews/CreatePoolCrew.tsx`):
    - The Crew row shows only to someone in a crew (`CreatePoolCrew.tsx:70`).
    - In roster review, Done is disabled while too many are ticked (`RosterReviewModal.tsx:120`).
    - The *Already playing this* confirm runs on Next (`CreatePoolModal.tsx:568`) and on the step
      header (`:835`). Those are the only two ways onto Settings.
    - Settings shows a locked *Private* card for a crew pool (`:1357`).
    - The request sends `is_private: isPrivate || !!crew.crewId` with `crew_id` and `seat_user_ids`
      (`:677-679`).
    - The server refuses a public crew pool and an over-cap seat list before it writes anything
      (`app/api/pools/create/route.ts:82-113`, from step 4).
  - **Profile → Crews** (`components/crews/MyCrewsTab.tsx`). `?tab=crews` works as a link, because
    the valid tabs are derived from `TAB_CONFIG` (`app/profile/ProfilePage.tsx:229-230`).
  - **Crew page captain controls** (`app/crews/[crew_id]/CrewPage.tsx`):
    - Rename (`:120`, PATCH at `:361`).
    - A *Pick a co-captain* nudge (`:143`), shown to the captain while there is no co-captain and
      more than one member.
    - A member menu with *Make co-captain* and *Remove*.
    - *Add people* (`components/crews/AddPeopleModal.tsx`).
    - *INVITED · WAITING* with *Withdraw* (`:302`, DELETE at `:314`).
    - Every route the page calls exists with that method.
    - The *"controls are in the app for now"* line is gone. The breadcrumb, and the last member's
      Leave, now go to `/profile?tab=crews` (`:90`, `:471`).
  - **Pool page:** *"Part of …"* and the saved-spot count on Info, and *SPOTS SAVED* names on the
    admin Members tab (`components/crews/PoolCrew.tsx`). The server returns 404 to a non-member of the
    pool (`lib/crews/read.ts:517`). It sends names only to a viewer whose role is `admin`
    (`:530-531`). That is plan §9 #5.
  - **The invite preview:** `notify.invitePreview` now calls `words.invitePreviewText`
    (`lib/crews/notify.ts:171-172`). The captain's preview names them the way the sender does: full
    name, else username (`app/crews/[crew_id]/page.tsx:44`; `notify.ts:327`).
  - **The `/dashboard` button's reason is corrected** in the comment (`notify.ts:114-119`) and in
    plan §8a. Last pass's drift note closes.
  - **Tests, run this pass on `HEAD`:**
    - `lib/crews`, `lib/activity` and `lib/pools`: 14 files, **239** tests, all pass. That is 233 plus
      6 new in `words.test.ts`.
    - `lib/__tests__/privateByDefault.guard.test.ts`: 6/6.
    - `npx tsc --noEmit -p .`: the 3 **R29** `FormData.get` errors only.
    - `eslint` on the 18 changed files: 10 errors, and `git blame` puts every one on a line from an
      older commit. None is from `050c0b57`.
  - *Building session, not re-checked:* checked on localhost on Ryan's account with nothing written,
    and every crew-only state on a fixture harness that was then deleted.
- **R36 is confirmed. *Confirm email* is off in production.** *Building session's read-only query on
  `auth.users`, provider `email`; not re-queried by me:* 4,825 accounts, 0 with `email_confirmed_at`
  null. 4,820 were confirmed within 5 seconds of `created_at`, and 5 later. All 16 sign-ups in the
  last 60 days were confirmed within 5 seconds. So `email_confirmed_at` proves nothing about who owns
  an address. The fix is Ryan's call, and **no call is recorded** (see *Drift*).

**Now:**
1. ~~**R36's fix: Ryan's call, before the ship.** This is the only open Crews item that is a decision,
   and code for one direction is already being written without a recorded call.~~ ✅ Decided (the
   one-time link) and built at 22:22 (*2026-10-02, 22:31*).
2. **Step 9, the ship, on Ryan's say-so.** The notices switch and the cron have to be in it, in the
   right place (*Drift*: an invite made while the switch is off is never emailed).
3. **Step 8**, deleting the concept screen. It takes minutes and goes with the ship. ✅ *Done at 22:31
   (`cbced41a`).*

*Rule applied: silent wrong data first. Nothing here is live, because nothing is deployed. R36 comes
first because it gates the ship and only Ryan can make the call.* **R35** still doesn't outrank
these, and its trace is still owed.

**Risk moves:**
- **R36: provisional → confirmed. The level stays 🟡.** What changed is certainty, not reach or
  likelihood: the claimant still has to know the address and that an invite is waiting.
  - **New: the notices switch does not contain R36.** A claim reads only the account's address and
    `email_confirmed_at` (`lib/crews/store.ts:484-488`, `lib/crews/http.ts:45`). It never checks
    whether an email went out.
  - So shipping the API with `crew_notices_enabled` off still ships R36. In that state, the address's
    owner gets no email, and someone else can still claim the invite.
- No other risk moved.

**Drift:**
- ✅ *Resolved at 22:22: the building session relayed Ryan's call, and it is recorded.* ~~**A decision
  is claimed in a code comment and is not recorded.**~~ The uncommitted
  `lib/migrations/155_an_invite_is_claimed_by_its_link.sql` (22:08) opens with *"Ryan's call,
  2026-10-02 (R36)"*. It builds direction **(b)**: an email invite is claimed by a one-time link in
  the email, not by a matching address.
  - The uncommitted edit to plan §5 says the same: *"Ryan chose this over turning on
    confirmation."*
  - The brief for this pass says the fix is still awaiting Ryan's decision. So R36 is recorded as
    **open, with no call**.
  - Whether 155 has been applied to production is **unverified**.
- **An invite made while the switch is off is never emailed, and it cannot be resent.** ✅ *Resolved at
  22:28 by migration 156 (`f105488b`): unsent invites now catch up on the cron. See 2026-10-02,
  22:31.*
  - `sendInviteNotice` returns at once when the switch is off (`notify.ts:312`). It is best-effort
    and never retried (`:306-310`), and the cron sends seat notices only.
  - A second invite to the same address is blocked as *already invited* and still answers *"Invite
    sent"*, with no row and no email (`store.ts:436-442`).
  - Meanwhile the web tells the captain *"We'll send them one email"*, then *"Invite sent to …"*
    (`AddPeopleModal.tsx:139-142, :64`).
  - Seat notices recover once the switch flips, because the cron picks up any open seat that hasn't
    had its notice. Invites don't. **So the switch has to be on by the time the API goes live.**
  - Plan §7 step 7 calls the switch and the cron *"deploy steps"*
    (`drafts/2026-10-02_crews_plan.md:431-433`). Step 9's ordered list (`:448-455`) includes neither.
    The brief for this pass does.
- **`seats_held` is returned, and nothing reads it.** If holding the seats fails, the create route
  logs it and reports it only in its response (`app/api/pools/create/route.ts:461-466, :550`).
  Neither the web wizard nor the app reads that field (grep, whole tree). The pool would then exist
  as a crew pool with no saved spots, and the starter would see *"Pool created!"*. It is one insert,
  so all or nothing, and unlikely. Not raised as a risk.
- **"Private — crew pools always are"** is in both clients (`CreatePoolModal.tsx:1357`,
  `mobile/app/create-pool.tsx:1192`). It is right for today's single boolean and today's labels. Under
  amended Decision 5, a crew pool defaults to *Invite link* and may also be strict *Private*. So the
  sentence becomes **false**, not just mislabelled, when *Pool privacy: three levels* lands. Added to
  that item.
- ✅ *Fixed in `42579aca`: "Only the pool's admins see these names".* ~~**"Only you see these names,
  as the pool's admin"**~~ (`PoolCrew.tsx:71`, `mobile/components/crews/PoolCrewLine.tsx:88`). The server sends the names to every pool member
  whose role is `admin` (`read.ts:530`), and a pool can have several. This is a wording problem, not a
  leak.
- **"Single owner of the invite's first line" is narrower than it sounds.** `words.invitePreviewText`
  owns the *preview*. The email's own first line is still written inline in `inviteToEmailCopy`
  (`notify.ts:155`). What holds the two together is a test with fixed strings
  (`lib/crews/__tests__/notify.test.ts:85-88`), not shared code. It holds today.
- **Decision 7's *Go Plus* is missing on both surfaces now.** Plan §9 #7 says *"Go Plus or choose who
  gets the spots"*. The web's roster review offers only the second, like the app's
  (`mobile/components/crews/RosterReviewSheet.tsx:11`). This is missing, not wrong, so it ranks below
  everything above.
- **The plan's 8b estimate was overtaken.** About 3½ days at plan time; it was committed at 22:03, the
  same evening. *Built* means committed, unit-tested and seen on localhost. It does not mean seen
  working against a deployed API.

**Needs Ryan:**
- ✅ *Answered at 22:22: (b), the one-time link (Ryan, relayed).* ~~**R36: which fix?**~~
  - **(a)** Turn on *Confirm email*. That is product-wide, and both sign-up flows would need a
    *check your email* state they don't have.
  - **(b)** Claim only through the invite email's own link. That is what the uncommitted 155 builds.
    155's header and the uncommitted plan both say it is your call. **If you made that call, say so
    and it gets recorded as decided. The record has none.**
  - Either way, leaving the switch off does not contain it.
- **The ship's order: the notices switch on by the time the API is live.** Otherwise email invites
  made in the gap are dead. Pushing is a deploy, and it is your say-so. `master` is 37 ahead after
  this commit.
- **`SPORTPOOL_PROGRAMME 2.md`** is still there. Untouched.

### 2026-10-02, night — Crews built through the web slice; nothing pushed, nothing deployed

> Scope: Crews only, from my last cut (`dcc4f7ef`, 20:48) to `5a1b6ec4` (21:46), 17 commits. I read
> the 8a commit in full and checked every claim in the brief against the tree. For steps 4–7 I
> checked that the files and gates exist and ran the tests. I did **not** review them line by line
> against the decisions. Production facts come from the building session and were **not**
> re-queried. I had no production access.
>
> ⚠ **8b started in the working tree while this pass ran, uncommitted.** It includes a Profile → Crews
> tab, Add people, captain controls on the crew page and the pool-page crew line, in 8 modified and 8
> new files at 21:53. **This record is cut at `5a1b6ec4`. None of that is in it.** Every citation
> below is to the committed tree, and the tests and type-check were re-run on an export of
> `5a1b6ec4`, not on the working tree.

**Since last update**

- **Crews steps 4–7 and the web slice (8a) are built. None of it is pushed, so none of it is
  deployed.** `origin/master` is still `53bef13e` (1 Oct), and `master` was 33 ahead before this
  commit (verified). What remains: **8b** (web, day two), **step 8** (delete the concept screen) and
  **step 9** (ship).
- **8a, the web slice (`fc536f65`), verified in the tree:**
  - **Dashboard *Needs you* strip:** `components/crews/CrewNeedsStrip.tsx`, wired at
    `app/dashboard/page.tsx:65-77, :831` and `app/dashboard/DashboardClient.tsx:589-590`. A crew failure
    returns `[]`, so it cannot take the dashboard down. Buttons map to routes in
    `lib/crews/needActions.ts`, which is pure and has 8 tests.
  - **Save dialog:** `components/crews/SaveCrewModal.tsx:103` says, before Save, that the pool goes
    private and leaves Discover. The app's sheet says the same
    (`mobile/components/crews/SaveCrewSheet.tsx:167`). That closes last pass's note.
  - **Crew page:** `app/crews/[crew_id]/page.tsx` + `CrewPage.tsx`. `readCrew` returns null, which
    gives a 404, for a never-member, a removed member, a closed crew and a bad id
    (`lib/crews/read.ts:311, :319`). ⚠ That is not quite *"anyone not in the crew"*: a member who
    **left** still sees the page, so they can Rejoin. This is the plan's design (§8a), not a defect.
    Captains and co-captains get a line saying their controls are in the app for now
    (`CrewPage.tsx:201-202`).
  - **`/crews` is a protected route** (`lib/supabase/middleware.ts:10`).
  - **Words:** `lib/crews/words.ts` mirrors `mobile/lib/crews.ts`. `lib/crews/__tests__/words.test.ts`
    imports both and runs them on the same inputs.
  - **Email invites are claimed before Needs you is read:** on the dashboard
    (`app/dashboard/page.tsx:71-72`) and in the Activity route
    (`app/api/users/[user_id]/activity/route.ts:973-975`). The Activity claim runs only for the
    caller's own feed and only with `crews=1`. A claim needs `email_confirmed_at`
    (`lib/crews/http.ts:45`, `lib/crews/store.ts:488`). See **R36**.
  - **The invite-to-account email's button goes to `/dashboard`** (`lib/crews/notify.ts:136`), with a
    test. The wording is unchanged. See *Drift* for its stated reason.
  - **Tests, run this pass on an export of `5a1b6ec4`:** `lib/crews`, `lib/activity` and
    `lib/pools`: 14 files, 233 tests, all pass. `npx tsc --noEmit -p .`, run without `timeout`, gives
    the same 3 `FormData.get` errors (**R29**) and none in Crews files. A fourth error came from my
    export leaving out `public/`, not from the code.
  - *Building session, not re-checked:* verified on localhost against Ryan's real dashboard (two real
    *Keep this group together?* cards; the dialog was opened and cancelled) and on a fixture harness,
    deleted afterwards.
- **Step 7's wording is approved by Ryan** (*"Copy approved"*, 2026-10-02). This is recorded from plan
  §7 step 7 (committed `5a1b6ec4`). I did not see the approval myself.
  - **The switch fails closed.** With no `crew_notices_enabled` row, nothing sends
    (`lib/crews/notify.ts:208-212`), and no migration writes that row. `/api/cron/crew-notices`
    skips while the switch is off (`app/api/cron/crew-notices/route.ts:23`). The cron is in neither
    `vercel.json` nor any repo migration. **Production `sync_settings` and `pg_cron` were not
    checked** (R19's rule: name both mechanisms).
- **8b's *"web sign-up claims email invites"* is done by 8a in practice.** Web sign-up lands on
  `/dashboard` (`app/signup/SignupForm.tsx:25, :127`), the auth callback defaults there
  (`app/auth/callback/route.ts:7`), and the dashboard claims. Plan §8b item 2 already says so. It
  inherits **R36**.
- **Steps 4–7, between my cut and 8a (12 commits).** Recorded from the plan and the commits, and
  spot-checked:
  - **Step 4 finished:** reads `1c086ab6`, routes `bd85c53c`, and pool creation for a crew plus
    account deletion `dd12ce9a`. There are 11 route files under `app/api/crews/`, plus
    `crew-prompt/dismiss` and `GET /api/pools/[pool_id]/crew` (step 6). *Building session:*
    `scripts/verify-crews-store.ts` passed 34/34 live on production.
  - **Step 5:** crew cards in Needs you, `93eb3ead` + `b3220834`. **Changed from the plan:** it uses a
    capability flag (`v=2&crews=1`, `route.ts:204`), not v3. *Building session:* 37/37 live.
  - **Step 6:** the RN screens, in five commits (`af488e40`, `35533da4`, `576622d8`, `cdfc1307`,
    `c19f167c`). `mobile/app/profile/crews/index.tsx` and `[id].tsx` exist. **Nobody has seen them
    work on a phone:** the app reads the production API, which doesn't have these routes yet (plan §7
    step 6). *Go Plus* inside the create flow was not built.
  - **Step 7:** the notices, `6cec6f1c`, switched off (above).
  - The concept screen is now tracked (`99c193ba`), and it stays behind `__DEV__`
    (`mobile/app/(tabs)/profile.tsx:294`).

**Now:**
1. ~~**The R36 check, before shipping.** One look at the production auth setting decides whether the
   ship carries a guard that checks nothing. It takes a minute, and it has to come first, because the
   ship is what makes R36 reachable.~~ ✅ Checked the same night: off. R36 is confirmed, and its fix
   is now the open call (*2026-10-02, late night*).
2. **Step 9, the ship, on Ryan's say-so.** 8a must go with the RN release (Decision 8), and it is
   built. Step 8 goes with it.
3. ~~**8b, day two:** about 3½ days by the plan, and already under way, uncommitted (see the cut note).
   Until it lands, the only way a web user reaches their crew page is a Needs-you card. There is no
   list and no pool-page link.~~ ✅ Committed at 22:03 (`050c0b57`).

**R35** still doesn't outrank these, and its trace is still owed. *Rule applied: silent wrong data
first. Nothing here is live silent wrongness. R36 goes first because it is the cheapest and must
precede the ship, not because it is severe.*

**Risk moves:**
- **R36 opened 🟡 (provisional):** an email invite may be claimable by whoever registers the address
  first. It is provisional because the deciding fact is a production setting I can't read.
- **R7** is unchanged. Nothing is deployed, so no user can make a crew yet.

**Drift:**
- **The stated reason for 8a's email-button change is contradicted by the code.** The commit, the
  comment (`lib/crews/notify.ts:115-117`) and plan §8a all say the site root *"is the marketing page
  even when signed in"*. But the proxy redirects any signed-in visitor at `/` to `/dashboard`
  (`lib/supabase/middleware.ts:13, :86-90`, called from `proxy.ts`). So signed-in recipients already
  landed on the dashboard. The change still helps a **signed-out** recipient, who now goes through
  login and back to `/dashboard` instead of the marketing page. The change is right; its reason is
  wrong. ✅ *Corrected in `050c0b57`: the comment and plan §8a now give the signed-out reason.*
- **Three of last pass's drift notes are closed by the code:**
  - Account deletion now leaves every crew first, with captain succession, and refuses to delete if
    that fails (`app/api/account/delete/route.ts:67-78`, `dd12ce9a`). Verified in code, not run.
  - Both save sheets say the pool goes private (above).
  - The plan no longer contradicts itself on the TypeScript mirror
    (`drafts/2026-10-02_crews_plan.md:354-355` now says it was dropped).
- **The user-lookup route, which last pass said to review first.** `app/api/users/lookup/route.ts`
  matches exactly, ignoring case: an `ilike` with `%`, `_` and `\` escaped
  (`lib/crews/store.ts:374-381`). It returns at most 5 rows, excludes the caller and never looks up an
  email. It returns username, full name and avatar fields, and it has no rate limit. Whether that is
  more than a signed-in client can already read depends on the `users` SELECT policies, and no repo
  migration defines those. Not checked. Nothing raised.
- **The plan's effort estimate was overtaken.** RN steps 4–7 (about 12½ of the plan's ~15 days) and
  the ~1½-day web slice were committed in one evening (20:43–21:46). *Built* here means committed,
  with unit tests passing, and for the web, seen on localhost. It does not mean seen working end to
  end, because the RN screens cannot reach their API until it deploys *(it deployed 2026-10-03)*. The plan's remaining sizes
  (8b ~3½ days, steps 8–10 ~½ day) are not re-sized here.

**Needs Ryan:**
- ~~**Is *Confirm email* on for production Supabase Auth?** (Dashboard → Authentication → Sign In /
  Providers → Email.) If it is off, **R36** is real and should be settled before the ship. If it is
  on, R36 closes. The code points to off: neither sign-up flow handles a sign-up that returns no
  session. A fact to check, not a product decision.~~ ✅ **Answered: off** (building session's
  production query). The fix is now the open call (*2026-10-02, late night → Needs Ryan*).
- ~~**Pushing.** `master` is 34 ahead after this commit. A push is a deploy, and step 9's order is in
  the plan.~~ ✅ *Pushed; on production since 2026-10-03 02:35Z (noted 2026-10-04).*
- **`SPORTPOOL_PROGRAMME 2.md`** is still there. Untouched.

### 2026-10-02 — Crews: nine decisions recorded, a 🔴 found on the way, and the build started

> Scope: recording Ryan's 2026-10-02 Crews decisions, nothing else. Code claims were checked in the
> tree. The production numbers come from the planning session and were not re-queried here. Nothing
> else in this document was re-audited.
>
> **Updated later the same day:** Ryan settled the four contradictions this block first surfaced
> (`drafts/2026-10-02_crews_plan.md` §11, committed `2d848086`). They are recorded below and in their
> sections. Nothing was re-opened.
>
> **Updated again, the same evening:** **R32 is fixed** (migration 151) and **R34 is opened**. I read
> the migration, the verify script and the commit in the tree. The production facts come from the
> fixing session and were **not** re-queried here.
>
> **Updated later that night:** **R34 is fixed** (migration 152), R32's proof is corrected, and
> **R35** is opened from what 152 left out. I read the migration, both verify scripts and commit
> `bd7a7bb5` in the tree, and checked every `pool_entries` writer against the allow-list. The
> production facts come from the fixing session and were **not** re-queried here.
>
> **Updated at the end of the day: the Crews build has started.** Crews P2–P5 and plan step 3, the
> schema, landed in four commits: `b31dcf10`, `859625ae`, `bc02a1b0` and `20d4740f`. All four are
> local on `master` and **not pushed** *(2026-10-04: all four on production since 2026-10-03 02:35Z)*.
> Both migrations are **live on production**. I read every file
> the four commits touch. I re-ran their three test files (3 files, 26 tests, all pass) and the web
> type-check in the tree. The production facts are **reported by the building session** and were
> **not** re-queried here: both applies, the 643-pool checks, the dry runs and the `prosrc` match.
>
> Step 4 then began in two more commits while this pass ran (`163fd3af`, `dcc4f7ef`). For those I
> read the `joinPool` change and the save path in `lib/crews/store.ts`, and I ran their tests. I did
> **not** review them against the decisions. **The record is cut at `dcc4f7ef` (20:48).**

**Since last update**

- **Crews is in progress. P1–P5 and plan step 3 (the schema) are done, and step 4, `lib/crews/` plus
  the API routes, is under way.** **No user can reach any of it.** No API route exists, and the one
  live hook fires only for a pool with a crew, which no pool has. The plan marks P1–P5 and step 3
  done (`drafts/2026-10-02_crews_plan.md` §3 and §7).
  - ⚠ **Step 4 landed in two commits while this pass was running, which is outside the brief I was
    given.** **This record is cut at `dcc4f7ef` (20:48).** Anything after that is not in it.
  - ⚠ **Already past the cut when I finished:** `1c086ab6` (20:51, `lib/crews/read.ts`, every read)
    and `bd85c53c` (20:54, **the API routes**: 12 under `app/api/crews/` and
    `app/api/pools/[pool_id]/crew-prompt/dismiss`, plus a new **`app/api/users/lookup`**). So
    *"no API route exists"* below is true **at the cut only**. None of it is recorded, reviewed or
    pushed. The next pass should start there, and look at the user-lookup route first, because it
    touches what one account can learn about another.
  - `163fd3af` (20:43): `lib/crews/rules.ts` holds every Crews rule as a pure function, with 31
    tests.
  - `dcc4f7ef` (20:48): `lib/crews/store.ts` holds every crew write, on the admin client, with 32
    tests against an in-memory fake. `joinPool` now makes a player of a crew's pool a crew member
    (exits stick) and takes their held seat (`lib/pools/join.ts`, `if (pool.crew_id)`, loaded
    lazily). 2 more join tests.
  - I ran `lib/crews` and `lib/pools`: 135 tests pass. **I did not review the rules or the store
    against the decisions.** Only `lib/pools/join.ts` imports the store (verified).
    `app/api/crews/` and `app/crews/` do not exist.
- **P5, `b31dcf10`:** `lib/activity/version.ts` adds `activityApiVersion()`. The Activity route's
  gate is now `activityApiVersion(search.get('v')) >= 2`
  (`app/api/users/[user_id]/activity/route.ts:194`, verified). It was `=== '2'`, which would have
  sent a v3 build the v1 response, with no Needs you, links or paging. 4 tests.
- **P4, `859625ae`:** `lib/pools/join.ts` holds `joinPool()`, the single join path. It covers the
  lookup, join-ability, the SP010 tier cap, restoring a returning member's entries, the first entry
  and the Showdown schedule. `POST /api/pools/join` is now a 41-line wrapper
  (`app/api/pools/join/route.ts`, verified). The commit reports behaviour unchanged. One thing did
  change: the username lookup moved from the session client to the admin client (same data, per the
  commit). 10 tests.
- **P2 + P3, `bc02a1b0`: migration `153_a_pool_knows_when_it_locks_and_ends`, applied 2026-10-02**
  (building session). It adds `pool_first_lock_at(pool)` and `pool_finished_at(pool)`, derived and
  never stored. They are **server-only**: execute is revoked from `anon` and `authenticated` and
  granted to `service_role` (`153:112-115`, verified).
  - *Checked against all 643 pools (building session):* every pool has a first lock, and World Cup
    fixed-deadline pools match `prediction_deadline`. No league pool uses the season-end value. All
    three LMS pools lock in their engine's round-1 matchweek, and chosen start weeks are honoured.
    *Finished* is exactly "World Cup done, leagues running".
  - **R33 is worked around for Crews, not fixed.** `pool_finished_at` reads `league_standings_final`
    for a league (`153:99-101`), so Crews no longer need `status = 'completed'`. League pools still
    never reach it.
  - *Finding, historical only:* 28 finished progressive World Cup pools have a stale
    `prediction_deadline`. Admins moved the round deadline that the round route actually enforces.
  - **Deliberate change from the plan: no TypeScript mirror.** The SQL functions are the single
    owner. No TypeScript file calls either function yet (verified).
- **Step 3, `20d4740f`: migration `154_a_crew_is_who_played`, applied as `20261002233759`**
  (building session).
  - Four **deny-all** tables: `crews`, `crew_members`, `crew_seats` and `crew_invites`. RLS is on,
    with zero policies, and grants are revoked from `anon` and `authenticated` (`154:177-182`,
    verified).
  - `pools` gains `crew_id` and `crew_prompt_dismissed_at`.
  - CHECK `pools_crew_pool_is_private`: a crew pool must have `is_private IS TRUE`
    (`154:132-133`). The check uses `IS TRUE` because the column is nullable.
  - Trigger `guard_pool_crew_id`: only a trusted writer may set `crew_id`, only once, and only from
    NULL, on INSERT or UPDATE (`154:141-174`). It covers INSERT because the `pools` INSERT policy
    checks only `admin_user_id`.
  - *Building session:* 16/16 dry-run checks, a live re-check, the guard body byte-identical, and
    `verify-select-columns` OK. All 643 pools keep `crew_id` NULL.
  - *This pass:* the four tables are in `lib/league/__tests__/denyAllTables.guard.test.ts`, and the
    test passes.
- **Process correction: a type-check that never ran was reported as clean.** Earlier today the
  building session said P4 and P5 had **"zero web type errors"**. That came from a command wrapped in
  `timeout`, which does not exist on this Mac. I confirmed this pass that neither `timeout` nor
  `gtimeout` is installed. So the command failed before `tsc` started, and its silence read as a
  pass. **Re-run properly:** `npx tsc --noEmit -p .` gives exactly 3 errors. All three are
  `FormData.get` in `app/api/admin/branded-pools/upload-logo/route.ts:13-15`. That file is
  pre-existing (last changed `37c84284`), the four commits don't touch it, and the errors are the
  **R29** build failure. I re-ran it this pass and got the same 3 errors, and none in the changed
  files. It is the same failure shape as the survey dry run that would have reported 146 recipients as
  success: **a check that cannot fail looks like a check that passed.**
- `master` is now **15** commits ahead of `origin/master` at the cut-off (verified).

*Earlier on 2026-10-02:*

- **R32 fixed: migration `151_a_member_cannot_crown_themselves`, applied to production**
  (`schema_migrations` 20261002214554; commit `6c51140c`, local and not pushed at the time, on
  production since 2026-10-03 02:35Z). It was proven on
  production before the fix, in a rolled-back transaction. `scripts/verify-pool-member-guard.sql`
  passes 8/8 on production, and the live `prosrc` is byte-identical to the file. **Whether anyone
  used the hole before today is unknown:** 70 admin rows across 48 pools are not the pool's creator,
  and nothing records who promoted whom. **Crews P1 is done**, so the Crews schema becomes
  ~~**migration 152**~~ **migration 153**, because 152 went to R34's fix later that night
  (`drafts/2026-10-02_crews_plan.md`, updated again in `bd7a7bb5`). *(It landed as **154**, because
  153 went to P2 + P3. See above.)*
- **R34 opened 🔴: a member can rewrite their own `pool_entries` row**, including score inputs, fee
  and retirement. It is the same shape as R32, and nobody has probed or exploited it. See the drift
  item below: the reported impact was partly wrong.
- **R34 fixed later that night: migration `152_a_member_cannot_score_themselves`, applied to
  production** (`schema_migrations` 20261002231437; commit `bd7a7bb5`, local and not pushed; `master`
  is 8 commits ahead of `origin/master`. *2026-10-04: on production since 2026-10-03 02:35Z, and the
  gap is zero*). It is an allow-list trigger on INSERT and UPDATE, built from
  an audit of every writer. `scripts/verify-pool-entry-guard.sql` passes 17/17 on production, rolled
  back, with a non-super pool admin. The live `prosrc` is byte-identical to the file.
  **No evidence it was used:** every non-zero adjustment (164) matches the `point_adjustments` log,
  and every stored total equals its parts. **The device-clock tiebreak is closed too**, with no app
  release: the server now stamps `predictions_submitted_at`.
- **R32's proof is corrected.** Its first production run picked a pool admin who was also a super
  admin, so the pool-admin scenario passed for the wrong reason. The script now requires a non-super
  admin, and it was re-run 8/8 against 151 on 2026-10-02.

- **Decisions 1, 2 and 3 amended (Ryan).** Each amendment sits beneath the original, which stays
  visible. *Crew-departure semantics* has moved out of *Still open*.
- **Crews planned, not started:** `drafts/2026-10-02_crews_plan.md`. RN goes first, with a thin web
  slice in the same release. See *Multi-sport → Crews*.
- **The World Cup was played on the web.** Only 16 of 4,841 users have ever registered a push token,
  and 2 of the 253 admins of finished World Cup groups. **No email campaign to those admins**, by
  Ryan's decision.
- **The four contradictions, settled (Ryan, later the same day):**
  - ***Friends list* is retired.** It is struck through, not deleted. Crews do its job.
  - **Decision 5 keeps three privacy levels:** Public · Invite link · Private. The strict one,
    *Private* (request to join), becomes its own backlog item, *Pool privacy: three levels*. It is
    planned, not started, and is not part of the Crews build.
  - **Crew + Season is closed.** Crews sit beside pools (`pools.crew_id`), and a pool is a season.
    *Migration path* is struck from *Still open*, and *Data-model abstraction* is updated.
  - **The invite email names the captain:** once, previewed, from SportPool. It is recorded as a
    clarification of Decision 2, not an exception to it.

**Now:** ~~**R32** comes before the Crews build. It is security work, it is open on every pool
today, and it is Crews' own first prerequisite.~~ ✅ Done the same day.
~~**R34** now comes before the Crews build, under the ranking rule that silent wrong data outranks
anything merely missing. It is open to every member and it reaches the score. It is **not** a Crews
prerequisite, so Crews P2–P5 are not blocked by it. They are next.~~ ✅ Done that night (152).
~~**Crews P2–P5 are next.**~~ ✅ Done, with step 3 (the schema), by the end of the day.
**Crews step 4 is next, and has started: `lib/crews/` plus the API routes.** **R35** still does
not outrank it, for the same reason as before. Its deadline case is dormant until the next deadline-shaped competition. If
anyone traces that a late entry can save picks, that is silent wrong data, and R35 moves ahead of
Crews. Step 4 is also where two schema notes below become live (*Drift*). Both should be settled in
step 4, before any route can write a crew row. *Rule applied: silent wrong data first. Nothing open in
this area is live silent wrongness yet, so the build order stands.*
✅ *Superseded the same night: steps 4–7 and 8a were built. See the block above.*

**Risk moves:**
- **End of day:** no risk opened, closed or re-levelled. **R33** annotated: 153 gives Crews their own
  season-end signal, but league pools still never reach `completed`, so R33 stays 🟡 and open.
  **R7** annotated: the Crews schema and its writes exist, but no user can reach them, so *"crews with
  two or more pools"* is still not countable.

*Earlier on 2026-10-02:*
- **R32** opened 🔴: any pool member can self-promote to admin.
- **R33** opened 🟡: league pools never finish.
- **R7** annotated: Crews would make it countable. Its baseline window closed unmeasured.
- **R32** annotated later the same day, with no change of level. The join route's bare-`pool_id` door
  is a second way into a private pool, and R32's fix does not close it. Ryan has put that door into
  *Pool privacy: three levels*.
- **R32** 🔴 → ✅ **closed** that evening: 151 applied, 8/8 on production. The join route's door is
  still open and still belongs to *Pool privacy: three levels*.
- **R34** opened 🔴: a member can edit their own `pool_entries` row. Its note also records a
  separate, lower-severity defect: super-admin role and membership actions run on the session
  client and silently do nothing.
- **R34** 🔴 → ✅ **closed** later that night: 152 applied, 17/17 on production. Ryan decided not to
  review 12 positive self-adjustments (+887) by non-creator admins. That is recorded as a decision,
  not an open action.
- **R35** opened 🟡 (provisional): the RN app adds entries directly, which skips the deadline and
  max-entries checks. The deadline half is reachable from the shipped app's Add Entry button.
- **R32** annotated: its first proof was invalid for the pool-admin path. It was re-run 8/8 with a
  non-super admin, and the level is unchanged (closed).

**Drift, end of day (newest first):**
- **This document half-recorded Ryan's four settlements, and claimed it had recorded all of them.**
  The update above says they were *"recorded below and in their sections"*. In the tracked markdown,
  most of them were not:
  - Decision 5 had no amendment, and Decision 3's amendment still said *"Surfaced, not resolved"*.
  - *Migration path* still sat in *Still open* as open, and *Data-model abstraction* still said
    *"Surfaced, not resolved"*.
  - *Crews → Where this cuts across* still asked Ryan to rule on four things he had ruled on.

  The commit that claimed to record them, `c4622ef7`, never contained those edits (checked against
  its tree). The fuller text survives in two places. One is an untracked duplicate,
  `SPORTPOOL_PROGRAMME 2.md` (17:05), which looks like an iCloud conflict copy. The other is the
  HTML, which had all of them, so **the view and the source disagreed**. **Restored this pass** from
  plan §11 (committed `2d848086`), re-verified line by line. Nothing was re-opened and nothing new
  was decided. The duplicate file is untouched. See *Needs Ryan*.
- **P4 moved the join route's bare-`pool_id` door. It did not close it.** The lookup now lives in
  `lib/pools/join.ts:43-56`: the admin client, looked up by `pool_id` or `pool_code`. The route
  reaches it at `app/api/pools/join/route.ts:22-26`. There is still no `is_private` check
  (verified). **Its reach grew at 20:48:** since `dcc4f7ef`, a join into a crew pool also makes the
  joiner a crew member. So once crew pools exist, a bare `pool_id` gets someone into the crew as well
  as the pool, without the code. That is dormant until the first crew pool. The upside is that P4
  made `joinPool` the single place to close the door. The `route.ts:27-33` references are stale.
  They are updated on *Pool privacy: three levels*, the live item. R32 is closed, so its reference
  stays as the record of what was true then.
- **The Crews plan contradicts itself about the TypeScript mirror.** §3 says there is none. §7 step 2
  still says *"SQL + TypeScript mirror, tested against each other on real pools"*
  (`drafts/2026-10-02_crews_plan.md:354-355`). The code agrees with §3. The plan is not my file, so
  this is flagged, not fixed. ✅ *Later that night: the plan now says the mirror was dropped.*
- **Two schema notes for step 4. Neither is live yet, because no user can reach a crew write.** This
  is my reading of `154`. Neither was tested.
  - **Account deletion skips captain succession.** `app/api/account/delete/route.ts:168-169` deletes
    the `users` row, and `crew_members.user_id` is `ON DELETE CASCADE` (`154:48`). So a captain who
    deletes their account simply vanishes. Decision 1's succession rule (*captaincy passes to the
    longest-standing member*) now exists in `lib/crews/rules.ts` (`163fd3af`), and *leave* applies
    it in `lib/crews/store.ts` (`dcc4f7ef`). But a cascade calls neither. The plan, the rules and the
    store never mention account deletion (searched all three). The partial unique index allows a
    crew with **zero** captains (`154:61-62`). This is the "exit erases" shape that Gate A2 / R12
    already names, arriving at a new table. ✅ *Closed in code later that night (`dd12ce9a`):
    deletion leaves every crew first, and refuses if that fails
    (`app/api/account/delete/route.ts:67-78`). Not run. On production since 2026-10-03 (noted
    2026-10-04).*
  - **A crew with a season cannot be hard-deleted.** `pools.crew_id` is `ON DELETE SET NULL`
    (`154:126`). But Postgres runs referential actions as ordinary updates that fire the referencing
    table's triggers, and `guard_pool_crew_id` refuses any change away from a non-NULL `crew_id`
    (`154:160-161`). That fits the design (crews are *closed*, never deleted, `154:36-38`), but the
    FK clause will never succeed. Whoever writes a support-side delete will hit an error.
- **Saving a pool as a crew makes it Invite link.** `lib/crews/store.ts` sets `is_private: true` in
  the same update that sets `crew_id` (`dcc4f7ef`). That is what Decision 3 (amended) and 154's CHECK
  require, so it is **not** a contradiction. But the building session reports that **84 finished
  World Cup groups are public**, and for their admins, saving delists the pool from Discover. The
  save sheet (plan step 6 / web 8a) should say so in plain words. That is a note for the UI, not a
  decision for Ryan. ✅ *Both sheets now say so (`components/crews/SaveCrewModal.tsx:103`,
  `mobile/components/crews/SaveCrewSheet.tsx:167`).*
- **Migration 154 cites "Decision 6" and "decision 9"** (`154:16`, `:36`, `:129`). It means the
  plan's §9 questions #6 and #9. In this document, Decision 6 is *Scoring*, and the never-Public rule
  lives under *Decision 3 → Amended*. This is cosmetic, but it is a traceability trap.

**Drift, earlier on 2026-10-02:** the three drift items first listed here (*Friends list*, Decision
5's privacy levels, Crew + Season) were all settled the same day. One new finding came out of
recording them:
- **The web invite link itself uses the bare-`pool_id` path.**
  `app/join/[pool_code]/JoinPoolClient.tsx:53` posts `{ pool_id }`, not the code. RN and the web
  Join modal post `pool_code`. So closing the gap by refusing `pool_id` for non-public pools would
  break every web invite link, unless that page moves to the code first. Verified this pass. Recorded
  under *Pool privacy: three levels*, not resolved.
- **R34's impact, as reported, was partly wrong.** The report said World Cup leaderboards read
  `pool_entries.scored_total_points`, so a tampered total would stick. Since the read-path cutover,
  pools on `shadow_read_enabled_pools` take their totals from `shadow_entry_totals`
  (`lib/scoring/readSource.ts:286-301`). The leaderboard path for a self-written number runs through
  **`point_adjustment`** instead. `shadow_finalize_totals` adds it to the total members see
  (`lib/migrations/035_shadow_wire_bracket_picker.sql:66, :115`). A rewritten `scored_total_points`
  shows only where `pool_entries` is read directly. Both are recorded on R34. The level doesn't
  change.
- **The `pool_entries` grant audit was promised a month ago and never recorded.** Migration 122
  (2026-08-31) and migration 136 (2026-09-06) each say the table-wide `authenticated` grant *"is
  wider than this feature needs and a separate audit is open on it."* No item or risk in this
  document carried that audit, so the concern sat in two SQL comments until R32's fix found it again.
  It is now R34.
- **R32's "8/8 verified" was true, but one scenario passed for the wrong reason.** The first run's
  pool admin was also a super admin, and super admins pass 151 by design. This document recorded the
  pool-admin path as proven when it wasn't. It is proven now (non-super admin, 8/8, pool
  `cc9692e3…`). Corrected on R32.
- **My own R34 note was probably wrong about super-admin `pool_entries` writes.** It said no
  super-admin policy exists on `pool_entries`, so seven super-admin writes do nothing. But
  `lib/migrations/044_archived_pools_read_only.sql:147` records a live *"Super admins can manage
  entries"* `FOR ALL` policy, left in place on purpose. No repo migration creates it, which is why the
  search missed it. If it is live, those writes land. The `pool_members` half of that defect stands.
  Corrected on R34, and not checked live.

The full list is under *Multi-sport → Crews → Where this cuts across*.

**Needs Ryan:**
- **`SPORTPOOL_PROGRAMME 2.md`: delete it or keep it.** It is an untracked, superseded copy of this
  document. Its only unique content was the settlement text, now restored here. Left in place, it
  will eventually be read as the programme. It is not mine to delete.
- ~~**Pushing.** `master` was 15 ahead at the cut, and 17 by 20:54: the Crews plan and its build
  commits, R32, R34, and the programme updates. Both Crews migrations are already live, and they do not wait on a deploy. The
  code halves of P4 and P5 reach users only when you push.~~ ✅ *2026-10-04: pushed. All of it is on
  production since 2026-10-03 02:35Z.*
- ~~take the R32 fix.~~ ✅ Done 2026-10-02 (151).
- ~~**Take R34's writer audit plus the allow-list fix, and say when.**~~ ✅ Done 2026-10-02 (152).

### 2026-09-19 — League ingestion: the crons are finally scheduled, and the first drain found a strand and a replay

> Scope: the league ingestion area only. Every claim below was checked against git, the working tree,
> the test file and read-only production queries this evening. Where production state could not be
> read from here it says so. **The rest of this section is 2026-09-02 text and has drifted — see
> *Drift*.**

**Since last update — verified**

- ✅ **Migration 135 scheduled the four league crons** — reported applied to production tonight via
  Supabase MCP. `cron.job` itself is not reachable from this session (the `cron` schema is not
  exposed to PostgREST), so the apply is **Ryan's report, not my read**. But two of the four are
  **corroborated from the data**: `league_score_events` went from a 223-event backlog to **0
  pending of 243** at **21:52–21:54 UTC**, events created `22:00:01` were claimed `22:02:01` and
  events created `22:19:52` claimed `22:20:01` (an even-minute `*/2` cadence — `league-outbox`);
  and `matchweek_opened` + `lock_reminder` rows appeared at exactly `22:00:01` (the hourly
  `league-notices`). `league-standings` (Mon 06:00) and `league-reconcile` (03:00 daily) **cannot
  have had a scheduled firing yet** — first ones due 2026-09-20 03:00 and 2026-09-21 06:00.
  Precondition in the file's own header (routes deployed, 401 not 404) holds: all four
  `/api/cron/league-*` answer **401** tonight.
- ✅ **Root cause of the missing La Liga matchweek-5 results, verified in code and data.** Providers
  publish a TBD placeholder kickoff (La Liga: Sunday 15:00Z) and move the game later. The live sync
  (`lib/integrations/apiFootball/syncLeagueFixtures.ts`) and its hourly catch-up both build the
  provider request from the **stored** kickoff, and the daily reconcile reads only kickoffs **ahead**
  of the live window (`reconcileLeagueSchedule.ts:127`, `.gt('kickoff_at', now + SYNC_WINDOW_MS)`)
  — so once the placeholder date had passed, a game played *before* it was unreachable by every arm,
  every tick, at `ok: true`. Production tonight: **235** fixtures carry a moved kickoff, **111** to an
  earlier date; **206 of them were stamped in the 21:xx UTC hour** of the hand-run
  `scripts/run-league-reconcile.ts --apply` (Ryan's figure of 202 is consistent; I cannot reproduce
  the exact split from stored columns). 35 of La Liga's 45 moved rows had the Sunday-15:00Z original.
- ✅ **The seven stranded fixtures are recovered** — all seven carry `completed_at = 2026-09-19
  22:19:46Z`: Osasuna–Espanyol, Racing–Alavés, Real Madrid–Rayo, Sevilla–Valencia, Athletic–Elche
  (all stored 13 Sep 15:00Z, played 11–12 Sep), Lazio–AC Milan (stored 13 Sep 18:45Z, played 12 Sep),
  Monaco–Lens (stored 19 Sep 15:00Z, played 18 Sep). ⚠ Six of them sat **7 days**, not 6; Monaco–Lens
  sat **1**. Standings `fetched_at` for La Liga, Serie A and Ligue 1 are all `22:19:5x` — refreshed.
  One La Liga fixture remains past-kickoff and uncompleted (`1570389`, 16 Sep) and is genuinely
  `postponed`, not stranded.
- ✅ **Commit `fc23239`** (local, **unpushed**, not deployed; *2026-10-04: on production since
  2026-09-27 20:33Z*) — step 3b in the sync asks for a stray
  the day feed did not carry **by fixture id** (`getFixturesByIds`, `client.ts:242`;
  `syncLeagueFixtures.ts:600-643`); the run note gains `stray_by_id=fetched/asked`
  (`syncLeagueFixtures.ts:1433`); tests **V3.13–V3.15** exist and the file passes **60/60**.
  **Commit `6eb14e4`** — `scripts/run-league-sync.ts` had been dead at import since `a3c3e19`
  (2026-09-02) put `server-only` into `lib/league/season.ts`; `scripts/lib/no-server-only.cjs`
  resolves it to an empty module. Verified: the reconcile script never imported that chain, which is
  why it could run tonight while the sync script could not.

**Now**

1. ~~**Push + deploy `fc23239`** — until then the scheduled sync runs the *old* arm and the next
   placeholder-before-kickoff game strands again, silently. Silent-wrongness rule; one provider move
   away. **R30.**~~ ✅ *Deployed 2026-09-27. It stranded once more anyway, and a second fix followed on
   2026-10-01 (**R30**).*
2. **Decide what the outbox does with a stale event** — the first drain **replayed 38
   `matchweek_completed` events from MW2–MW4 (oldest 19 days)** because `league-outbox/route.ts`
   has no age guard. The allowlist (`notify.ts:110`, pickem + showdown only) limited it to **7
   pools / 20 events / ≤104 emails to ≤16 distinct users**, mostly the UX test pools; *Premier League
   2026/2027 Pool* (3 members) looks real. Whether Resend delivered them is **unverified** (no send
   log table; the Vercel log was not readable from here). **R31.**
3. **Watch the first scheduled `league-reconcile` (2026-09-20 03:00 UTC) and `league-standings`
   (2026-09-21 06:00)** — they are scheduled on report, not on evidence, until they fire.

**Risk moves** — **R30** opened 🟠 (strand fix built, unpushed). **R31** opened 🟡 (stale-event
replay; incident recorded). The *"no league cron is scheduled"* finding, which underpinned the 🔴
rows at *Nothing reminds anyone to pick* and *The outbox is never drained*, is **closed** — both
rows updated below. **R25**'s "other half" (a scheduled standings refresh) has landed; row annotated,
not rewritten. **R21** is not re-levelled here, but see *Drift*.

**Drift**

- **R21 is stale in the load-bearing way.** This section and the register still say production is
  `6dc5710` (24 Aug), 225 commits behind. `origin/master` is **`a8dee7f` (12 Sep)** and the four
  league routes answer 401 in production — the deploy the register calls "not attempted" happened.
  The *current* gap is **109 commits unpushed** (tonight, including `fc23239`). A full re-audit of
  R21 and the *Ship what is built* project is owed; **not done in this pass**. *(Done 2026-10-04: the
  gap closed on 2026-09-27 and is zero today, and R21 is closed.)*
- The sentence *"`league-notices` is undeployed and therefore unschedulable"* (Pick'em season table)
  and *"`cron.job` holds no league job of any kind"* (engine audit) were true on 2026-09-02 and are
  false tonight; both annotated in place.
- Migration 135's own header says *"confirmed against production `cron.job` on 2026-09-05: 17 jobs,
  none of them a league cron"* — that was a fresh check that the 2026-09-02 text never recorded.

**Needs Ryan**

- ~~Push `fc23239` + `6eb14e4` (and the other 107) — pushing `master` is a production deploy; only he
  does it.~~ ✅ *Pushed; on production since 2026-09-27 20:33Z.*
- **R31:** should the outbox drop, or mark-without-sending, any notification event older than N
  hours? Today it sends. The disclosure gate is fine with *"we tell you how you did when a matchweek
  finishes"*; it is not fine with *"…three weeks later, in a batch."*

**The World Cup is closed. The programme is now a Premier League programme**, and its shape has
changed since the 2026-08-28 audit: what was then a backend with no front end is now a substantially
finished product — Showdown as a one-page arena with a sealed draw and a walkout reveal, duel points
feeding the season leaderboard, Last Man Standing, Table mode, avatars, banter as its own surface,
and a live engine that scores while a game is being played. **1,244 tests pass** across 92 files, up
from 625 on 2026-08-28 — and those 92 include `mobile/` **for the first time**.

**The phone can now see the football — 2026-09-02, verified.** All three mobile match surfaces read
the `matches` table, and a league fixture is not in it and never will be. So Results rendered *"No
Matches"* while holding a 380-fixture season, Home rendered *"0 matches today"* on a ten-game
Saturday, and a tap rendered *"Match not found"*. **One cause, three confident blanks, none of which
raised an error.** A new `GET /api/users/[user_id]/fixtures` closes all three; Ryan confirmed it
rendering on his device in the Expo dev app. See *📱 The RN league build*. ⚠ **It is a read-only
surface by decision** — picking on a phone is still not built for any of the four league modes
(*Decision 14*), and none of it is deployed (**R21**). *(2026-10-04: deployed 2026-09-11.)*

~~**None of it is in production, and that is now the single largest risk in this document.**~~
*(2026-10-04: this paragraph is the 2026-09-02 record. It has been in production since 2026-09-11,
and R21 is closed.)*
`origin/master` is still **`6dc5710`, 24 August**. `Development` is **225 commits ahead** — the
2026-08-28 audit said 32 — and roughly **thirty migrations have been applied to the shared production
database** past the code that is serving members. Two live Premier League pools are being run by real
people against the 24 August app. This is not a backlog item; it is a state the product is in every
minute it stays there. See **R21**.

**Two 🔴 risks closed in code since this section was last written, and the register had not caught
up:**

- **R1 — *Delete Pool*.** The button is **gone from both surfaces** (`app/pools/[pool_id]/admin/
  SettingsTab.tsx:1297`, `mobile/components/pool-detail/SettingsTab.tsx:128`), replaced by a
  reversible archive: migrations **040/041/044**, routes `/api/pools/[id]/archive` and `/restore`.
- **R12 — membership exit.** Soft delete exists: `pool_entries.retired_at` (migrations **056/057**),
  `lib/entries/retire.ts`, **35 references** across the tree and two guard tests. Leaving a pool
  detaches the entry rather than cascading 21 tables.

**What survived of them was narrower and still 🔴** — tracked as **R22**, and ✅ **fixed the same
day** (`6aa2831`). `app/api/account/delete/route.ts` deleted match scores, bonus scores, predictions,
group predictions, special predictions, player scores, entries and memberships, and only then asked
*"do you still administer a pool?"*, returning 400 if so. **The 400 came after the destruction**: a
pool admin who tried to delete their account kept the account and lost everything, everywhere,
irreversibly. The guard is now the first thing the route does. ⚠ **Two residuals stay open** — the
check-then-act is not transactional, and this door still **hard-deletes rather than retiring**, so
`retired_at` does not defend it. That second one is **Gate A2**, which asks whether account deletion
needs a different answer from the other three doors, and it is still unanswered.

**Two more 🔴 are open and both are consequences of the deploy gap rather than of the code:**

- **R23 — the league read path is the product's cost.** A review on 2026-08-31
  (`drafts/2026-08-31_league_read_path_and_cost_review.md`) measured it before it carries load and
  listed seven fixes. ✅ **Items 1–3 landed 2026-09-02** (`6aa2831`) — the three that silently produce
  *wrong data*: the two unbounded duel reads, the Node aggregation (now **migration 130**, ✅ applied and
  verified in production 2026-09-02), and the second scoring engine in the browser.
  ⬜ Items 4–7, all of them cost rather than correctness, are open — and 4–5 are the substance of the
  RN read contract, so they want designing once rather than patching twice.
- **R24 — the React Native app could not read league data at all.** 🟡 **HALF CLOSED 2026-09-02.** The
  premise still holds — mobile is direct-to-PostgREST for ~110 table reads, and migration 050's four
  engine tables are **deny-all**, so a mobile read of them returns an empty array with `error: null`.
  What changed is that mobile now goes through server routes for the league: `GET /api/users/:id/
  fixtures` (the calendar, all three match surfaces) and `/api/users/:id/home-scoring` (the pool
  card's points, rank and level, `readLeagueCardFacts` server-side). ⬜ **What is still not built:**
  any league *pool* screen on a phone — and note `mobile/lib/useLeaguePool.ts` was **deleted** in the
  2026-09-02 revert, so `/api/pools/:id/league` currently has **no second-surface consumer at all**.
  See *📱 The RN league build — how far away* below.

Behind these sit the 🟠s carried forward, including the one Ryan knowingly accepted (empty-bracket
bonus inflation, ~243k pts) on condition it be fixed *before the next competition* — **the next
competition is running now, so that condition is not merely due, it has passed.** A league has no
group standings, so nothing is being inflated today; the condition survives to the next cup.

## Premier League 2026/27 — LIVE, on current code (deploy gap closed; heading corrected 2026-10-04)

> ⚠️ **Corrected 2026-10-04: the deploy this section calls for happened.** The 2026-09-02
> `Development` tip (`c98a037`) has been on production since **2026-09-11 13:54Z**
> (`dpl_BJoPWXP6…`, `14ce29e7`). A second gap of 109 commits had built up by 2026-09-19 and closed on
> 2026-09-27. Today local `master` = `origin/master` = production (`2265c5d9`). **R21 is closed.** The
> two blocks below are the dated record of the gap, not its current state.
>
> The heading said **DEPLOYED AND LIVE** until 2026-08-28, then *"32 commits behind"*. **As of
> 2026-09-02 it is 225 commits behind** and the number has been growing for nine days without a
> single production deploy. What members are using is the 24 Aug app: Pick'em at Scores depth, no
> mode wizard, no notifications, no Showdown, no Table mode, no Last Man Standing. Read the
> 2026-09-02 block first — the ✅s further down describe the branch, not production.

### 🔴 AUDIT 2026-09-02 — the deploy gap is now the product risk *(✅ deployed 2026-09-11; see above)*

Re-run against git and the working tree. **Nothing in the 2026-08-28 audit below has been deployed;
what has changed is how much is waiting.**

| | 2026-08-28 | 2026-09-02 |
|---|---|---|
| `origin/master` | `6dc5710` (24 Aug) | **`6dc5710` (24 Aug) — unmoved** |
| `origin/Development` → dev.sportpool.io | — | `c98a037` (2 Sep) |
| Commits ahead of production | 32 | **225** |
| Highest migration in the repo | 118 (unapplied) | **129** |
| Tests | 625 | **1,244 across 92 files, all green** (re-run 2026-09-02; 92 includes `mobile/` for the first time) |
| `readSource` league stubs | 5 `leagueNotImplemented` arms | **3** — two are now real arms |

**Why this is worse than a delayed release.** The database and the code are diverging in the
*dangerous* direction and have been for nine days. Migrations are being applied to production —
**121 pays a duel 500 points; the deployed `DuelsTab` classifies anything that is not exactly 3 or 1
as a LOSS** (`drafts/2026-08-31_showdown_duel_points_plan.md` §9 raised this before matchweek 2
settled). Migration **110 dropped** `pools.league_table_revealed_at`, its index and two functions.
Every one of these is a live instance of the failure recorded in *DROP COLUMN outage + the column
guard*: deployed code and applied schema disagreeing, at HTTP 200, with nothing in a log.

✅ **The migrations HAVE run — corrected against the Premier League Build Board, probed in production
2026-09-02.** That pass confirmed 099's reminder stamp, 105's `original_kickoff_at`, 110's
`DROP COLUMN` having taken effect, 115's fixture on the LMS pick, and 127's
`league_first_sealed_matchweek` answering for both live Showdown pools. 111, 116, 117, 118, 121 and
122 additionally carry apply records in their own files or plans.

⚠ **That is five probes spanning 099–127, not a per-migration verification.** 119, 120, 123, 124,
125, 126, 128 and 129 are not individually attested anywhere this repo can see. **Do not read the
absence of a record as "not applied" — that assumption is exactly what produced R19**, and do not
read these five probes as covering all eleven either. Before the deploy, hash `prosrc` for every
function 119–129 replaces, the way 105/106 were checked.

~~**The one thing to do next is a production deploy**, and it is not a routine one: 225 commits, a
schema that has moved underneath the code, and two live pools with real members. It needs a written
order the way the R13 release did.~~ ✅ *Deployed 2026-09-11 13:54Z. Whether the `prosrc` hashes for
119–129 were taken first is not recorded here.*

### 🔴 AUDIT 2026-08-28 — the Pick'em season, verified against production

Asked by Ryan: *"finish up the Pick'em logic and flow for the season."* This block is what the audit
found. **It corrects the ✅s below it**, which describe the branch on this machine rather than what
members are using. Full working: `drafts/2026-08-28_pickem_season_audit.md`.

**The one fact everything else follows from: the web app is 32 commits behind.** *(**225** as of
2026-09-02 — see the block above; the rest of this section is kept as the dated 2026-08-28 record.)*
`origin/master` is
`6dc5710` (24 Aug). The database has moved ~40 migrations past it. Everything from the league UI/UX
pass onward — the mode wizard, the matchweek stepper, Results-depth screens, the league table tab,
the weekly reveal, Showdown, Last Man Standing, Table mode, and **both cron routes** — exists only
locally. 625 tests pass on that branch; none of it is serving a member.

**Where the season actually is.** Not one Pick'em point has ever been scored — `league_match_scores`
is empty. Matchweek 1 finished (10/10, snapshotted 25 Aug) before anybody picked. **All 240 picks are
for matchweek 2**, which locks 2026-08-28 19:00 UTC — about five hours after this audit ran. That
weekend is the first time the scoring
path meets a real member's pick.

| Finding | State |
|---|---|
| **Nothing reminds anyone to pick.** The four deployed push crons contain no league code; `league-notices` is undeployed and therefore unschedulable. For a 38-week season the weekly nudge *is* the product | ✅ **CLOSED 2026-09-19** — route deployed (401), `league-notices` scheduled hourly by migration **135**; first run at `22:00:01` UTC queued `matchweek_opened` + `lock_reminder`, drained at `22:02:01`. Was 🔴 open |
| **The outbox is never drained.** 9 `matchweek_completed` events unclaimed since 25 Aug. Producer works, consumer does not exist in production ⇒ no "results are in", no cache invalidation after scoring | ✅ **CLOSED 2026-09-19** — `league-outbox` scheduled `*/2` by **135**; 0 pending of 243 at 21:54 UTC and holding. ⚠ The first drain **replayed 38 stale `matchweek_completed` events (MW2–MW4)** to 7 pickem/showdown pools — **R31**. Was 🔴 open |
| ✅ **FIXED 2026-09-02** (`d9a74bd`) — all three copy sites now derive `depth !== 'results'`, which agrees with the engine (066), and `leagueDepthPolarity.guard.test.ts` fails the build if the losing form returns. It was found by writing that guard, not by looking. `app/api/pools/create/route.ts` is exempt by name: it normalises an incoming *request* with an explicit fallback and never sees a stored NULL. ⛔ **Still needs the deploy to reach anyone.** Was: **NULL `league_depth` is described as Results and scored as Scores.** Both real pools carry NULL mode+depth, because the deployed create route predates migration 077. The engine's fall-through is deliberate (066 — NULL takes the Scores ladder) and the picker and leaderboard agree (`=== 'results'`); three copy sites invert it — `lib/leagueModeInfo.ts:57`, `LeagueHowToPlayTab.tsx:50`, `LeagueScoringRulesTab.tsx:381`. On deploy those members are told *"call each match Home, Draw or Away, every fixture is worth the same"* while entering scorelines paid at 100/75/50. Their Scoring Rules tab also hides the fixture card (`depth !== null`) | 🔴 → ✅ code, ⛔ undeployed |
| **A Pick'em season has no end.** `openMatchweekId` returns null after matchweek 38 and that is all of it — no completion, no winner, no final standing, no wrap-up; `pools.status` stays `'open'` for ever. The season-end snapshot that exists belongs to Table mode alone | 🔴 open, unplanned |
| Form tab / XP / badges blocked for league — three stubbed `readSource` arms, which is why the outbox deliberately skips XP | 🟠 known |
| ~~Mobile has no league code at all~~ → ✅ **the match surface is fixed 2026-09-02** (`8c42d1d`): Results, Home and match detail read `/api/users/:id/fixtures`, confirmed on Ryan's device. ⬜ **Still no league *pool* screen, and picking is deferred by *Decision 14*.** ~~⛔ Undeployed~~ ✅ *2026-10-04: the route is on production since 2026-09-11, and the match surface is in every runtime-1.2.0 OTA from 2026-09-28* | 🟠 → 🟡 |
| No reconciler | 🟠 known |

⚠ **The copy defect is the same class as `leagueModeCopy.guard.test.ts`, one level down and uncovered.**
That guard asserts no surface describes a league pool out of the bracket copy; nothing asserts the
copy layer's depth polarity matches the engine's.

**Two live pools created by real users on 26 Aug** — `7WZ7RZGW` and `ZQMCEP2W` — carry NULL
`league_mode`/`league_depth`. Their picks are scorelines and the engine scores them on the Scores
ladder, so they are internally consistent; nobody chose Scores, and Decision 9 makes Results the
recommendation. Both columns are still settable: `trg_league_depth_immutable` fires only when the old
value is non-NULL.


**The 2026-07-30 assessment below this block is superseded.** It said the season was "not reachable":
league scoring and bonuses did not exist, matchweek deadlines did not exist, the sync cron was
single-tenant on three env globals, and migration 024 was committed but unapplied. All of that has
changed, and 024's approach was itself abandoned.

**What is live in production right now:**

| | State |
|---|---|
| Season data | ✅ Premier League 2026/27 imported — 20 clubs, 38 matchweeks, **380 fixtures** |
| Fixture sync | ✅ Running **every minute**. Nine matchweek-1 results ingested automatically |
| Pool creation | ✅ A member can create a Premier League pool from the wizard. **One real pool exists**, created by a user |
| Predictions | ✅ Picks save to `league_predictions`; a locked matchweek is refused and reported |
| Scoring | ✅ `league_score_fixture` — flat prices, idempotent, corrections take points back |
| Leaderboard | ✅ Reads `league_entry_totals` through the existing components |
| Mobile | ⚠️ **Picker still offers the Premier League and the ended World Cup.** Fix written and committed (`150ab5e` + `050043d`) — needs an **OTA**, not new work |
| Browser check | ⚠️ **Nobody has clicked through it in a browser.** Every verification so far is a script or a database probe |

**How it was built.** Not the sixteen-phase plan. L0–L3 shipped from
`drafts/2026-08-22_premier_league_backend_design_v3_1.md`; then on 2026-08-22 Ryan called the
remaining phases (L4→L13, ~30–35 working days before anything was visible) and had them re-planned as
a **vertical slice** — `drafts/2026-08-22_league_vertical_slice.md`. S1–S4 delivered create → pick →
score → leaderboard in a day.

**The decision that made that possible:** a league pool keeps a **populated `tournament_id`** with
`league_season_id` alongside it, rather than v3.1's exactly-one XOR. The XOR would have required a
50-site type sweep (34 of them raw selects the compiler cannot catch). Production had already run the
both-populated shape for a week without incident.

**What was deliberately deferred, and where it returns** — full list in the slice plan's §5:

- the exactly-one XOR, the mode CHECK, the deadline CHECK, both `DROP NOT NULL`s → **full L4**
- the 50-site `CompetitionRef` type sweep → **full L4**
- six of seven containment selectors → structural today; the 7th (`lite_recalc_entry`) **shipped** as
  migration **054a**, having been found never to have shipped at L0 despite the plan recording it as
  done
- notifications, admin/ops, side-effect drain, analytics/XP/badges → L8–L12
- **one load-bearing constraint holds the containment together:** the league write path must never set
  `pool_entries.has_submitted_predictions` or `.point_adjustment`. Those two columns are the only
  doors by which a league entry can reach the World Cup scoring selectors. It is asserted by test, not
  by comment.

⚠️ **Do not add a second league competition before the XOR ships.** With one league the blast radius
of the two competition columns disagreeing is one row; with two it is a real hazard.

**What is NOT built:** Decision 9's mode grid. What ships today is **Pick'em at Scores depth** only —
no Results depth, no Showdown, no Last Man Standing, no Final Table. See *Modes and scoring* below.

> ⚠ **Superseded 2026-08-28.** All four modes and both depths are now **built and migrated** —
> Results depth (064–066), Showdown (083–085, 095, 100), Last Man Standing (086–088, 097), Table
> mode (077–082, 089–093). What is true is narrower and worse: **none of it is deployed.** See the
> audit block at the top of this section.

---

### 📐 Sub-plan: League pools, end to end — `drafts/2026-08-24_league_pools_full_plan.md`

Added 2026-08-24 on Ryan's instruction: audit what shipped, review it against Decision 9's grid, and
plan **league pools as a product line** — Premier League first, then La Liga, Bundesliga, Serie A,
Ligue 1. Scope boundary throughout: **nothing touches the World Cup.** The plan is the detail; the
four things it found that this document did not record are here.

🔴 **The one real user pool does not work, and the ✅s above overstate the position.** Verified
against production 2026-08-24:

✅ **The backfill is DONE — applied to production 2026-08-24**, rollback in
`drafts/2026-08-24_ptqpz797_backfill_rollback.sql`. It had to move **two** columns, not one: the
pool's `prediction_deadline` was **2026-08-21, already past**, and `league_pickem` is not
`progressive`, so `computeReveal` ([revealGate.ts:72](lib/predictions/revealGate.ts)) falls to the
pool-wide deadline gate and returns `scope: 'all'` — **every member's entire entry visible to every
other member, all season.** Inert only while `league_predictions` was empty; live the moment the
backfill made picking work. The deadline is now the season's last kickoff (2027-05-30), byte-identical
to what `create/route.ts` gives a correctly-created league pool. Verified after: 0 league pools with a
NULL season · 20 clubs / 38 matchweeks / 380 fixtures now visible · scoring filter matches · reveal
gate closed · **0 `pool_entries` WC doors touched** · 0 stray `predictions` rows. ⏳ **Two things
still need Ryan:** the pool is **still archived** (`archived_at` 2026-08-22 — hidden from every list,
so nobody can reach it), and its **38 stale `pool_round_states`** rows remain. Neither is a repair.
⚠ Separately: migration 044 predates the league tables, so **`league_predictions` has no archive gate
in its RLS** — archiving does not actually stop a league pick.

The original finding, kept for the record:

- Pool `PTQPZ797` — the real one, **3 members**, created 2026-08-16 — has **`league_season_id = NULL`**
  because it predates migration 054b. *Every* league branch is gated on that column
  (`page.tsx:139`, `predictions/route.ts:161,260`, and `league_score_fixture`'s
  `AND po.league_season_id = v_season`), so it renders the World Cup path against a placeholder
  tournament with **0 matches and 0 teams**: its three members see an empty pool, a pick would land in
  `predictions` rather than `league_predictions`, and it could not score. The ✅ pool is
  `9XJ8Q5KT`, created by the slice verification on 2026-08-24. One `UPDATE` plus a cleanup — phase L-A.
- **`league_predictions` holds 0 rows database-wide.** Every ✅ above was verified by script or SQL
  probe; **nobody has ever made a pick through the UI.** The *"nobody has clicked through it in a
  browser"* caveat is the cause and this is its consequence.
  > ✅ **Closed 2026-08-28.** `league_predictions` holds **240 rows**, all for matchweek 2, made
  > 25–26 Aug — including by two members who found the product on their own. Humans have now picked
  > through the UI. What has *not* happened is any of it being **scored**: matchweek 1 finished
  > before the first pick existed, so `league_match_scores` is still empty.

🟠 **Four gaps behind the ✅s**, each a thing the status table implies works:

1. **League ranks are never computed** — nothing writes `league_entry_totals.final_rank` /
   `.previous_final_rank`. No rank number, no movement arrows.
2. **The realtime leaderboard does not fire for a league** — `broadcast_pool_leaderboard` is attached
   to `shadow_entry_totals` only. Migration 050's column naming was chosen so the trigger *"is
   inherited unchanged"*; **the trigger was never created on `league_entry_totals`.** This breaks the
   live-standings guarantee.
3. **The outbox has no producer or consumer** — `league_score_events` is empty; XP, badges, result
   pushes and cache invalidation do not happen for a league pool.
4. **Five `readSource` readers return empty by design** (`leagueNotImplemented`, `readSource.ts:267`),
   so the Form tab, XP breakdown and badges are blank. And **mobile has zero league code** — the
   committed `150ab5e`/`050043d` only *hides* the competition from the picker.

Plus: `app/competitions.ts` still says *"Coming soon"* with a stale comment asserting a league pool
cannot score.

🆕 **Full Table Prediction — a new mode Ryan asked for 2026-08-24.** Rank all 20 clubs before the
season locks; set for the whole season; shown live against the real table. ⚠ **This contradicts
Decision 9**, which defines Final Table as *"champion, top four, relegation — **not twenty positions
nobody has an opinion about**"*. The objection was about the *ask*, not the storage, and the plan
resolves it rather than overturning the decision: **store the full ordering always, make what gets
paid for a setting** — profile `full_table` (positional, distance-decayed, plus headline bonuses) is
Ryan's request, profile `headline_only` is Decision 9's Final Table exactly. One mechanic, one input
screen, two price profiles. Scores into `bonus_points`, so it is rung 4 of the canonical cascade for
free and needs no new tiebreak code. **The lock is a pool-level fact** — the first kickoff of the
first matchweek still open when the pool was created — which is what answers *"or whenever a person
opens a pool"* while keeping every member of a pool on the same deadline.

**The order, and what it costs.** L-A fix the live pool (0.5d) → L-B ranks, realtime, outbox,
analytics arms (3–4d) → **L-C Results depth (2–3d)** → L-D league settings + a real table (2d) →
L-E Full Table (3–4d) → then notifications, mobile, admin/ops, a second league, Showdown, LMS.
**A real Premier League product is L-A + L-B + L-C ≈ 6–8 days**; with Full Table, 11–14; the full
grid ~40.

⚠ **L-C is the highest-value single item.** Decision 9 made Results the pre-selected recommendation
because 10 fixtures × 38 matchweeks in scorelines is **760 numeric decisions** — *"a month of World
Cup scorelines is a burst; ten months of them is homework"*. Shipping Scores-only inverted that
recommendation, and it is inverted in production **right now**, for the whole season.

⚠ **The "do not add a second league before the XOR" blocker has a cheaper remedy.** The hazard is the
two competition columns *disagreeing*, not their both being populated — so a **consistency trigger**
(assert `league_season_id`'s season and `tournament_id`'s row resolve to the same provider/league/
season triple) buys the same safety without the XOR's 50-site `CompetitionRef` sweep. That would
unblock La Liga et al. and demote the XOR to cleanup. **R16 (`advance-teams` unscoped reads) still
must land first** — that one is unchanged.

**Seven open calls for Ryan** are listed in the plan's §6, including whether Full Table scores live
or banks at season end, the size of its slice, and what `predictions_submitted_at` means across 38
matchweeks (rung 5 of the cascade has no league definition today, and `league_finalize_ranks` needs
one before L-B ships).

⚠️ **An eighth, added 2026-08-25:** whether members should be asked to *submit* at all. Raised by Ryan
from this flow — the league already derives submission from the picks, the other two modes make it a
button that locks the member out early. It carries the `predictions_submitted_at` question above with
it, because a deadline everyone is auto-submitted at flattens rung 5. Tracked as *Submitting an entry
is a step that shouldn't exist* in **🔥 Now**.

---

### The 2026-07-30 assessment (superseded, kept for the record)

The next milestone is the **Premier League 2026/27 season, mid-August**, and on the foundations
recorded here it is **not reachable**: league scoring and bonuses don't exist, matchweek deadlines
and auto round-opening don't exist (Decision 7 calls the latter *"a prerequisite, not polish"*), the
sync cron is still single-tenant on three env globals, and migration 024 is **committed but not
applied** — the importer and 024 have been on `origin/master` since `b80395e`, so what is holding a
league pool out of existence is production's CHECK constraints, not the repo (corrected 2026-07-30).
Almost none of that is blocked on capacity — the **sequencing
is blocked on six decisions only Ryan can make**: what "archive" means now that migration 025b
constrains `pools.status` to `('open','completed')`; **what leaving a pool should do to a member's
history**, now that we know it purges it; which engine should score the EPL (the flags are now known
and they moved — prod scoring is still on **and** shadow is the read source for all 623 pools, so
both engines compute and members read shadow; what remains is the choice, not the uncertainty);
whether EPL scope shrinks or the date moves; **what "live" has to mean**, since the
stated goal says *real-time leaderboard* and a recorded principle says *minute-cadence is
sufficient*; whether the post-tournament survey still goes out now that it is past its own time
box; and — new on 2026-07-30 — **whether the analytics-sweep cron stays registered** (**R19**), since
it is running every minute in `pg_cron` against a decision that says it must not be.

A system-design section was added 2026-07-26 from two research workflows, and it turned up one thing
that belonged in this summary: **the ledger did not reconcile to itself** — 29 of 4,985 entries showed
a total their own line items didn't support. ✅ **Re-run 2026-07-30: 0 mismatched of 4,981 entries, 0
carrying points with no line items** (**R17** closed). The number is fixed; **the mechanism is not** —
there is still no continuous reconciliation check, so this was found by asking and its recurrence
would be found the same way. One standing caveat on everything above: **fourteen groups of claims here
depend on production state and cannot be verified from code** — the 2026-07-30 audit resolved six of
them outright, the rest are still listed in the register, and unverified is not done.

**Added 2026-07-26 (performance session), updated 2026-07-30.** A site-wide performance pass measured
where the database actually spends its time and, in the process, found another instance of the failure
mode above: `entry_xp_state.total_xp` / `.current_level` had **two writers computing different
quantities**, so the level shown on `/pools` and `/dashboard` was whichever path last touched the row.
✅ **Landed and prod-verified 2026-07-30** — migration 026 is applied, 4,980 rows carry the ratchet and
**0 violate it** (**R13** closed). The `match_conduct` scoping (**13 of 14** whole-table reads, four of
them inside scoring engines, where PostgREST's silent 1,000-row cap becomes wrong bonuses the moment a
second competition exists) is on `origin/master`; **R16**, the deliberate `advance-teams` blocker, is
not, and must clear before a second competition is ingested. The session also introduced one regression
of its own — full-pool analytics on the scoring path (**R15**) — raised by this register, confirmed
against the code by Ryan and fixed the same day. **What the 2026-07-30 audit found in the same area is
new and open:** the analytics-sweep cron that Ryan decided *must not be registered* **is registered and
firing every minute** — in **pg_cron**, not `vercel.json`, which is why the register believed otherwise
— writing the very columns R13 just closed (**R19**). It is benign only because no competition is
running.

**Last updated: 2026-09-02** — full review against the working tree, git and the migration set, at
Ryan's request. What changed:
· **Later the same day — two of the risks this pass opened were fixed** (`6aa2831`, on Ryan's
instruction). **R22** the account-delete ordering, with a negative-tested guard. **R23 items 1–3**,
the three read-path defects that silently produce wrong data: `readPoolDuels` paged,
`readMatchweekPoints` moved into SQL as **migration 130**, and the browser's second scoring engine
removed from `buildDuelTable`. Two things were found on the way — the duel recap page discarded the
error from the read every number on it derives from, and the deny-all guard could not see an RPC.
✅ **Migration 130 was then applied to production and verified against real data.** Both risks
**close on deploy, not on the commit**. *(2026-10-04: `6aa2831` is on production since 2026-09-11.)*
· **Three more migrations applied the same day, all proved in rolled-back transactions on the live
season before applying, all drift-checked after.** **131** — Table mode's score never responded to a
goal; a diffed, statement-level trigger pair on `league_standings` unfroze it (**R25**), and both
frozen pools moved in test, one 760 → 940. **132** — Last Man Standing settled a week late; it now
judges at each final whistle while the round still closes at matchweek end, because judging
progressively without that gate crowns a winner whose club plays Monday. **133** — **R26**, found
while testing 132 and bigger than it: a matchweek never snapshotted on the whistle that completed
it, because trigger name order puts the window refresher after the scorer, so Showdown settlement,
LMS closure, the `matchweek_completed` outbox event and the movement arrows were all late by one
write. **All four modes now match the flow Ryan set out**, and Decisions 11–13 record the three
rulings behind them.
· **M1's season contract, M2 and the mobile half of M3, 2026-09-02.** `lib/league/season.ts` caches
the season per SEASON (165.7 kB shared by 13 pools on the PL), invalidated off the sync's own
`changed` array; `GET /api/pools/:id/league` is the RN entry point; `@tanstack/react-query` is in the
mobile app with `AppState` wired to `focusManager`. ⚠ **The M3 measurement reframed that gate**:
writes on replicated tables are **96.5% two tables** — `user_presence` **63.6%** and `pool_entries`
**32.9%** — so the biggest single realtime item is **web presence** (**new R27**), which M3 as scoped
never covered, and three replicated tables have **no consumer at all** for 0.1% between them.
· **Two decisions settled and one fix applied, 2026-09-02 (later).** **Decision 11 — a league table
is a full-time table**: `/standings` is full-time, so Table mode's bonus waits for the whistle while
the leaderboard still moves on the goal; the live overlay is deferred, not rejected. **Decision 12 —
one read, two surfaces**: the league read contract is shared rather than patched per surface, because
RN cannot read league data without it and the web's 175 kB per-request season read gets fixed in the
same move. And **migration 131 applied** — a diffed, statement-level trigger pair on
`league_standings` that unfreezes Table mode (**R25** 🔴 → 🟡).
· **Engine audit, same day, against production** — Ryan asked whether every scoring engine is in
Supabase like the shadow ones and whether each moves on a goal. **Neither is yes.** Six of ten are
DB-native; the Node engine, the analytics/XP writer and the browser's bracket-picker are not. The
league is genuinely goal-driven in the database (trigger → fixture → snapshot → duels + LMS); the
World Cup is Node plus a minute-cadence reconciler. **New 🔴 R25: Table mode's score never responds
to a goal** — `league_after_standings_change` exists and is wired to nothing, so the only writer in
production is the member's own save, and two pools past their deadline are frozen. Full working under
*Scoring engines → Engine audit*.
· ***Where this stands* rewritten.** Its three-🔴 framing rested on *"this product has no soft-delete
anywhere"*, which is **false**: `pool_entries.retired_at` (056/057) and `lib/entries/retire.ts` ship
with 35 references and two guard tests, and *Delete Pool* is gone from **both** surfaces (040/041/044
+ archive/restore routes). **R1 and R12 are corrected from 🔴 to closed/🟠.**
· **Four risks opened.** **R21** the deploy gap (`origin/master` unmoved since 24 Aug, now **225**
commits and ~30 migrations behind, with **121 applied while the deployed `DuelsTab` still reads the
old 3/1 scale**) · **R22** account deletion destroying everything at `:36–85` before checking pool
ownership at `:94` — carved out of R1, which is otherwise closed, and the cheapest 🔴 in the register
· **R23** the league read path, from `drafts/2026-08-31_league_read_path_and_cost_review.md`, whose
seven items were **all re-verified as still open** · **R24** the RN app cannot *read* league data —
mobile is direct-to-PostgREST and migration 050's four engine tables are deny-all.
· **New section *📱 The RN league build — how far away***, answering Ryan's question directly: the
distance is a read API, not screens; four gates M0–M3; and a mistake-by-mistake check against the
World Cup's measured cost table — `SELECT *` and `postgres_changes` **genuinely avoided**, embeddings
and client-side computation **repeated**.
· **New ✅ *Showdown, end to end*** — ~150 commits over four days that this document had no entry for.
· **Counts refreshed:** tests 625 → **1,178 across 82 files**; migrations 118 → **129**; `readSource`
league stubs 5 → **3**; the modes grid now carries per-migration apply status, **marked unknown where
it is unknown**.
· **A 2026-09-02 delivery order** added above the 2026-07-26 one, which is superseded and kept.
· ⚠️ **Provenance:** this pass had **no production access**. Everything above is verified against
code, git and migrations; every claim about what is *applied* or *deployed* is inherited from the
files that record it and is marked where it is not.

**Previously updated:** 2026-07-25 · Renamed from `ROADMAP.md`; absorbed the product-decision record from
the multi-sport planning session (8 settled decisions, now under *Project: Multi-sport platform*).
· **2026-07-12:** full audit against the codebase — completed items moved to per-section **✅
Completed** tables; PARTIAL items annotated with what the code actually shows; post-deadline
prediction lock **shipped** (DB trigger), XL→Medium downgrade **done**, tie-break OTA **published**.
· **2026-07-19:** added *Boost banter engagement*, grounded in an organic banter-usage analysis
(~1,383 real messages / ~315 people; ~7% of members post, ~67% of feed is auto share-cards).
· **2026-07-26:** opened the **🚨 Risk register** (below, R1–R11) from a fresh audit against code,
migrations and git. Four targeted corrections came out of it, each because the document contradicted
a risk: the shadow **read-path cutover and its rollback** were unrecorded, the **podium remediation**
(~324k pts, 524 pools) was missing entirely, the feedback survey's "blocked on a deploy" line was
stale, and *Delete Pool* named only the web door — **mobile has a second one**. Other drift found in
that audit is listed but deliberately not yet actioned; see the end of the register. Also added
*Where this stands* (above) and *Order of deliveries — proposed* (after the register); the latter is
a recommendation derived from what this document already records, **not a plan Ryan has agreed**.
· **2026-07-26 (later):** added **R12** — every membership-exit path permanently purges the entry
through a **21-table cascade**, with no soft-delete anywhere. R1 was scoped to pool destruction and
the two are cross-linked under *The destruction class*. New **Gate A2** (what leaving should do to a
member's history) is open and unanswered.
· **2026-07-26 (system design):** added *🏗️ System design* from two research workflows — the goal
restated as four testable properties (P1–P4), seven production-verified findings, six ⬜ unmeasured
analysis claims kept explicitly separate from them, a proposed direction, and a *"Not yet — and the
trigger"* table. Produced **R17** (the ledger doesn't reconcile — 29 entries, 149,525 pts over) and
**R18** (the parity alarm writes into a table nothing reads), and answered the factual half of
**Gate B**. New **Gate D** (what "live" has to mean) is open.
· **2026-07-26 (performance session):** recorded the site-wide performance + caching pass and the
**`entry_xp_state` two-writer bug** it surfaced. New section *⚡ Performance & caching*, new 🔥 Now
item *XP has two writers*, four new risks **R13–R16**, five decisions Ryan settled this session, and
corrections to *Leaderboard precompute*, *Bounded reads*, and *Kickoff write spike*. ~~Everything
from that session is local and uncommitted — nothing is applied to prod~~ — ⚠️ **that line was wrong
by 2026-07-29 and contradicted this document's own *⚡ Performance & caching* section**: migrations
026/038, the analytics backfill, the C1 fix, the shadow read widening and the leaderboard broadcast
trigger were applied to prod, and steps 2/3/7 shipped on `origin/master`. Corrected 2026-07-30.
· **2026-07-30 (audit vs prod + code):** second full audit — every claim checked against the live
database (`ujthamlehjyubbzxbnes`) or the working tree, nothing inherited from drafts. **Three risks
closed, prod-verified:** **R17** (ledger reconciles — 0 of 4,981), **R4** (shadow podium — migrations
027/028 applied, bonuses at full strength), **R13** (XP ratchet — 026 applied, 0 violations). **One
opened: R19** — the analytics sweep is registered and firing in **pg_cron**, contrary to the decision
recorded under R13, behind a route header that still says "DRAFT, NOT YET REGISTERED"; **needs Ryan's
ruling**. **Two claims corrected in the dangerous direction:** R2's "migration 024 staying uncommitted
is the only thing holding the door shut" — 024 and the importer are **tracked on `origin/master`**;
the real catch is the **prod CHECK constraints** — and R2's mechanism, which is **gate first, price
second**, and lives in the shadow SQL as well as `lib/scoring/*`. **R18** rewritten (the alarm is not
firing all day; `shadow_detect_diffs` is a current-state table and its current verdict is **0**
mismatches), **Gate B** re-answered (shadow is now the read source for all 623 pools), and the
**Node-engine retirement gates** re-stated — **1 and 2 cleared**, 3 and 4 carried forward unverified,
**5 and 6 added** (no reader for `shadow_score_diffs`; bracket-picker still scoring in the browser).
Counts refreshed, line references corrected, and four document-integrity defects fixed. ⚠️ **`SPORTPOOL_PROGRAMME.html` was deliberately not regenerated
in this pass at Ryan's instruction — it is stale as of 2026-07-26 and still renders R13/R15/R16 as
unlanded.**

## Projects in this programme

| Project | What it is | Status |
|---|---|---|
| **Ship what is built** | ~~225 commits and ~30 migrations sit between `Development` and production, and the schema has moved past the deployed code. **The largest single item in the programme, and it is not a build.**~~ ✅ **Corrected 2026-10-04: shipped.** The 2026-09-02 `Development` tip went to production on 2026-09-11; a second gap of 109 commits closed on 2026-09-27; local `master` = `origin/master` = production (`2265c5d9`) today. Still open beside it: migrations 119, 120, 123–126, 128 and 129 are individually unattested, and the app ships separately, by OTA | ✅ **Done** (**R21** closed 2026-10-04) |
| **Multi-sport platform** | Generalise the single World Cup product into a reusable multi-competition platform. Product decisions settled 2026-07-25. **Migration 111 (a pool names one competition) is the first foundation applied**; La Liga is planned (`drafts/2026-08-28_la_liga_plan.md`) and unstarted. **2026-10-02:** Decisions 1, 2, 3 and 5 amended, and Decision 2 clarified (Ryan). ~~**Crews planned, not started**~~ **Crews in progress** (`drafts/2026-10-02_crews_plan.md`, ~15 days RN + ~1½ web in the same release + ~3½ web day two). Its prerequisite P1 (**R32**) was ✅ **fixed the same day** (migration 151). The same-class **R34** (`pool_entries`, not a Crews prerequisite) was ✅ **fixed that night** as migration 152. **By the end of the day, P2–P5 and the Crews schema were done:** migration 153 (first lock, finished) and migration ~~152~~ ~~153~~ **154** (the schema), both live on production per the building session. ~~Step 4 (`lib/crews/` + routes) has started.~~ **Late that night, steps 4–7 and the web slice (8a) were built, up to `5a1b6ec4`. All of it is local and unpushed**, so nothing is user-visible. ~~8b, step 8 and the ship remain, and **R36** should be checked before the ship.~~ **8b (web, day two) followed at 22:03 (`050c0b57`), also unpushed.** ~~What remains: **R36's fix** (confirmed: *Confirm email* is off in production; Ryan's call, none recorded), step 8 and the ship.~~ **At 22:22, R36 was decided by Ryan (the one-time link) and fixed in code (`42579aca`, migration 155 applied per the building session). At 22:28, unsent invites were made to catch up (`f105488b`, migration 156). At 22:31, step 8 deleted the concept screen (`cbced41a`). All unpushed.** ~~What remains: the ship (step 9).~~ ✅ **Shipped 2026-10-03** *(corrected 2026-10-04)*: web on production 02:35Z, OTA on both platforms 02:41Z and 02:43Z (runtime 1.2.0), and the notice switch on at 15:06Z. Later 2026-10-03 work (disband, migration 157; link-a-pool) is recorded in the plan and not reviewed here. **Pool privacy: three levels** planned as its own item, not started. | 🔵 Designing · Crews ✅ shipped 2026-10-03 (web, app OTA, notices on) |
| **Showdown / EPL launch** | H2H duels, persistent rivalries, and the first league season. ⚠️ **Status corrected 2026-09-02: this is BUILT, not designing** — four modes, sealed draw, walkout reveal, duel points on the season leaderboard, recap. ~~It is undeployed, not unbuilt.~~ ⚠️ **Status corrected 2026-10-04: it is live.** The Showdown wizard is on `origin/master`, and a real pool, *Prem 2026/27 Showdown* (3 members), has been in production since 2026-09-25. **2026-10-04: the draw now waits for the pool** (Ryan; *Decision 15 → Amended 2026-10-04*). Migrations **164** and **165** are applied to production; I checked read-only that `league_duels.drawn_at` exists, 45 duels are stamped, and 165's backfill holds. **Pushed and deployed later on 2026-10-04, on Ryan's approval.** `origin/master` is `11ae5f9a`, and Vercel production `dpl_GNdVmRRjNuWLiwKJUrBMfPc3aB7R` is READY at that sha and aliased to sportpool.io. *(Since then, 23:11Z: production is `2265c5d9`, `dpl_B3ZDxGLY…`, which also carries the odd-pool empty-state fix `1975b699`.)* So the create route (`fdc1ba73`) now matches 164/165, and **R37**'s no-duel case is closed. The copy fix (`11ae5f9a`, Ryan's disclosure sentence) is live on the web, and in Pool Info on both surfaces (**R38**). Still owed: an OTA for the app's four bundled copy surfaces (**R38**), and the wizard showing each start week's draw time, without which a late creation is moved a week and not told so at creation (**R37**, now 🟡, blocked). That wizard item is the only Showdown build item left: Ryan dropped the new Duel-tab states (2026-10-04, relayed). See *Showdown, end to end → 2026-10-04*. | 🟡 **Live** · the draw fix is deployed; app copy waits on an OTA (**R38**); wizard residual (**R37**) |
| **The RN league build** | Bring the Expo app to parity with the league product. ⚠️ **Status corrected 2026-09-02: started, and the read half is the part that moved.** The gate was always a read API rather than screens — mobile is direct-to-PostgREST and four league engine tables are deny-all (**R24**). Two server routes now carry the league to the phone: `/api/users/:id/fixtures` (all three match surfaces — Results, Home, match detail) and `/api/users/:id/home-scoring` (the pool card). **Picking is not built for any mode, by decision** (*Decision 14*), and no league *pool* screen exists. | 🟡 **Read half live** — ~~⛔ undeployed~~ the routes on production since 2026-09-11, and in every runtime-1.2.0 OTA from 2026-09-28 (corrected 2026-10-04) — see *📱 The RN league build* |
| **Scale & scoring integrity** | Shadow engine, leaderboard precompute, IO reduction, scoring correctness. | 🟢 In flight |
| **Performance & caching** | Stop over-fetching, stop recomputing, then cache what's left — web + mobile. Opened 2026-07-26; **steps 2, 3 and most of 7 shipped 2026-07-29** (payload 7,721 kB → 457 kB, `/live` delta, analytics read flip); steps 1, 4, 5, 6, 8–11 open. ⚠️ **A second front opened 2026-08-31**: the league read path has its own review and **none of its seven items are done** (**R23**). | 🟢 In flight |
| **World Cup wind-down** | Residual bugs, feedback surveys, knockout ops. ⚠️ Still carries the un-sent feedback survey (**R8**), now ~6 weeks past its own time box. | 🟡 Closing out |
| **Live match & rich football data** | Squads, line-ups, events, player pages. | ⚪ Not started |
| **Monetisation & cosmetics** | Sponsored pools, premium analytics, avatar IAP. | ⚪ Gated |

Each backlog item has four fields:

- **Is** — what it is, in plain English.
- **Touches** — the code / systems / tables it involves.
- **Effort** — rough order-of-magnitude estimate (not a commitment).
- **Done when** — the end goal and how we verify it.

**Legend** — Categories: `Bug` · `Scoring` · `Feature` · `Design` · `Mobile` · `Infra` · `Multi-sport` · `Ops`
Status: 🔥 active/hurting now · 🔒 blocked · ⏳ waiting on your timing call · ✅ done (verified in code 2026-07-12)

### The disclosure gate

Any mechanic that touches notifications, rewards, or social pressure must pass one question before
it ships:

> **Would it still work if you wrote its actual mechanism in a one-sentence tooltip?**
>
> *"We pre-built next season with your 14 members so you only have to confirm"* — passes.
> *"We hold your score back a day so you come back"* — fails.

Dark patterns are covert by definition. If explaining it kills it, it was manipulation. The full
five-gate version is under *Project: Multi-sport platform → Decision 8*.

---

## 🚨 Risk register

> Standing reference, not an appendix. Opened 2026-07-26 from a full audit of this document against
> the code, migrations and git history. Every risk carries: **what · blast radius · trigger ·
> mitigation status · whether Ryan has already called it**, plus the backlog item it maps onto so the
> register and the backlog can't drift apart. **A risk Ryan has knowingly accepted stays here, marked
> accepted — it is not closed.**

**Levels** — 🔴 **Critical:** live now, currently destroying data, corrupting results or misleading
users · 🟠 **High:** one user action away, or certain to bite on a known date · 🟡 **Medium:**
degrades quality or trust, no data loss · 🟢 **Low:** cosmetic, or deferred by explicit decision.

**Ranking rule used here and in status updates:** anything that *silently produces wrong data*
outranks anything that is merely missing; after that, `(blast radius × likelihood) ÷ effort`. Silent
wrongness is this codebase's recurring failure mode — zero-scoring leagues, a truncated email
segment, a 20× rescale, phantom bonuses, predictions destroyed by a delete.

> **R1 and R12 share one root cause: there is no soft-delete anywhere in this product.** Every exit
> path is a hard `DELETE`, and `pool_entries` carries **21 `ON DELETE CASCADE` children**, so removing
> a single row destroys the entry, every original prediction, every derived score, and the badge
> history. They are listed separately because they have different actors, different triggers,
> different mitigations and different evidence: R1 has a documented incident count, R12 has **none at
> all**. Merging them would let R1's evidence vouch for R12's, or R12's unknown dilute R1's. See
> *The destruction class* below the table.

| # | Risk | Level | Blast radius | Trigger | Mitigation status | Ryan's call | Backlog item |
|---|---|---|---|---|---|---|---|
| **R1** | ✅ **CLOSED IN CODE 2026-09-02 — the button is gone from both surfaces. On production since 2026-09-11** *(corrected 2026-10-04)*. Was: `app/pools/[pool_id]/admin/SettingsTab.tsx` ran five un-transactional PostgREST deletes from the browser against an asymmetric RLS pair, and `mobile/components/pool-detail/SettingsTab.tsx:223` was a second, separate door. **Both are now removed and replaced by a reversible archive** — web `SettingsTab.tsx:1297` and mobile `SettingsTab.tsx:128` each carry the comment recording the removal; migrations **040** `pool_archive_columns`, **041** `pool_archive_policies`, **044** `archived_pools_read_only`; routes `/api/pools/[id]/archive` and `/restore`. ⚠ **This row does NOT cover account deletion.** The third bullet of the old item — the account-delete route destroying everything before it checks pool ownership — is **still live** and is now **R22** | 🔴 → ✅ (with **R22** carved out) | Was 6 pools / 41 entries destroyed, 458–535 pools one tap away. Now zero reachable through this door | — | **Archive shipped.** ⚠ Closed on the **code**, not on a production query: this session had no prod access, and the archive path is on `Development`, not `origin/master` (**R21**). ✅ *2026-10-04: the archive path is on production since 2026-09-11 (`dpl_BJoPWXP6…`), and the app's half shipped by OTA (*"archive replaces Delete Pool"*, runtime 1.0.0). Still no production query of the archive itself.* The 24 Aug production build is the one that matters, and it predates none of 040/041/044 — those are database-side and applied | **Decision honoured** — *archive, not delete* (2026-07-25) is what shipped | *"Delete Pool" destroys every member's predictions* (🔥 Now) — item to be retired, see **R22** |
| **R17** | ✅ **CLOSED 2026-07-30 — prod-verified. The ledger reconciles.** Was: 29 of 4,985 entries with `scored_total_points ≠ Σmatch_scores + Σbonus_scores + point_adjustment` — 26 over by 149,525 pts, 3 under by 4,975, 3 carrying points with no line items; max delta 9,825 (V1, 2026-07-26). **Re-ran the identical check 2026-07-30: 0 mismatched of 4,981 entries, 0 over, 0 under, 0 carrying points with no line items.** No decision was needed and none was recorded — the shadow C1 fix and the 164 verified point adjustments of 2026-07-29 are the likeliest cause, but **that attribution is inference, not evidence** | 🟠 → ✅ | Was 29 entries / ~154,500 pts. **Now zero** | — | ⚠️ **Closed on the data, not on the mechanism.** There is still **no continuous reconciliation check**: this was found by asking, fixed as a side effect, and confirmed by asking again. If it drifts a third time nothing will say so | **New — no call made.** The open question this leaves is whether P1's *"checked continuously"* invariant gets built | **None yet.** **P1** is satisfied today and unmonitored |
| **R18** | **The parity alarm detects into a table nothing reads.** `shadow_detect_diffs()` runs every 15 min (jobid 21, 192 runs/48 h, all succeeding) and writes `shadow_score_diffs` — and **nothing in `app/`, `lib/` or `mobile/` reads that table**; the only readers are `drafts/*.sql`. ⚠️ **Rewritten 2026-07-30 — the alarming half of the original framing was wrong.** `shadow_detect_diffs` **DELETEs then re-INSERTs** `diff_kind='entry_total_mismatch'` on every run, so for that kind it is a **current-state table, not an append-only log** — the row count *is* the verdict. **Today's verdict is 0 mismatches: prod and shadow agree exactly on totals.** The 431 rows present are fossils of two kinds the function does not manage — `only_in_live` (341) and `value_mismatch` (90) — all stamped **2026-07-02**, none newer than that, 0 in the last 24 h. The earlier "849 rows, 418 in the last 24 h" reading (V2) counted a re-written table as an accumulating one | 🟠 | **Not "discrepancies nobody is receiving"** — there are none right now. The exposure is the **next** one: whenever totals do diverge, the only thing that notices is a table with no reader, no alert and no admin surface. Compounded by the alarm's known blind spot — it compares **totals only** and cannot see rank drift (Node-retirement gate 1) | The next real divergence. Nothing surfaces it | **None.** Detection exists; consumption doesn't. Building a reader is unblocked and small | **New — no call made** | *Shadow scoring engine*. Violates **P3** |
| **R12** | ✅ **LARGELY CLOSED IN CODE 2026-09-02 — soft delete exists.** Was: every membership exit ended in a hard delete cascading 21 tables, with *"no soft-delete anywhere (0 `deleted_at`/`is_deleted` references)"*. **That is no longer true.** `pool_entries.retired_at` ships in migrations **056** `soft_delete_entries` and **057** `retired_entries_stop_scoring`, with `lib/entries/retire.ts` owning both directions (retire is idempotent — `.is('retired_at', null)` so a second call never rewrites the first stamp) and **35 references** across `lib/`, `app/` and `mobile/`, guarded by `lib/entries/__tests__/retire.test.ts` and `retired-filter-guard.test.ts`. Leaving a pool now **detaches** the entry | 🔴 → 🟠 | Was: structurally every member who has ever left, across 623 pools, uncounted. Now bounded to the residual below | The residual, not the original | ⚠ **Two residuals, both verified 2026-09-02.** **(a)** `lib/scoring/recalculate.ts` and `lib/auto-submit.ts` contain **zero** `retired_at` references, so a retired **World Cup** entry is still scored and still auto-submitted — 057 stops the *league* engine, not the Node one. **(b)** The filter is deliberately narrow: only `lib/poolData.ts:199` and `league_score_fixture` carry it, and widening it is not a free change. **(c)** Door 3, account deletion, is untouched — **R22** | **Direction honoured.** Ryan's 2026-07-26 position (entries should not be purged on exit) is what shipped. **Gate A2 is answered by the implementation**: soft-delete the entry, keep it out of the leaderboard | *Entry soft delete (056/057)*; residual (a) needs an item |
| **R2** | **A league pool scores zero, silently — two bugs, gate first.** ⚠️ **Mechanism corrected 2026-07-30 by tracing a `regular_season` fixture through the *live* `shadow_score_match`; the earlier "the price lookup, not just the gate" had the causality backwards.** **(1) The team-matching gate is what zeroes it:** not group stage → not progressive mode → teams *are* set (a league fixture has real teams from day one) → so it compares predicted teams from `shadow_entry_bracket`, which has **no rows** for a league → `teams_match = false` → `WHEN stage <> 'group' AND NOT teams_match THEN 'miss'` → **0 points**. **(2) Behind that the prices are wrong anyway:** `CASE WHEN m.stage='group' THEN group_exact_score ELSE knockout_exact_score END` bills every league fixture at **knockout** rates. ⚠️ **It is in the SQL, not only in Node.** Shadow: gate `drafts/2026-07-17_shadow_phaseA_1_widen_match_scores.sql:145`, price `:91`. Node: gate `lib/scoring/core.ts:142` (fed by `checkKnockoutTeamsMatch` at `:88`, with `full.ts:88` / `progressive.ts:105` sourcing teams from a WC-shaped `knockoutTeamMap`), price `core.ts:153-155`. Bonuses iterate 12 hardcoded groups (`lib/tournament.ts:137`), so a league pool has no bonus path either. ✅ **Prospective, not live:** zero `stage='regular_season'` rows in prod (V6, re-confirmed 2026-07-30) — **level unchanged**, because the trigger is one `tournaments` row away | 🔴 | **100% of points** in every EPL pool; scoring trust in the flagship next season. Currently **0 pools affected** | Creating an EPL `tournaments` row — **both create-pool wizards list tournaments unfiltered** (`components/pools/CreatePoolModal.tsx:107`, `mobile/app/create-pool.tsx:144`), so the row alone makes league pools creatable | ⚠️ **Mitigation restated 2026-07-30 — the previous entry was false in the dangerous direction.** It read *"migration 024 staying uncommitted is the only thing holding the door shut"*. **024 is not uncommitted:** `lib/migrations/024_multi_competition_league_support.sql`, `lib/integrations/apiFootball/importLeagueSeason.ts` and `scripts/import-league-season.ts` are **tracked on `origin/master`** (swept in by `b80395e`). **The real catch is the production CHECK constraints:** `tournaments_tournament_type_check` still allows only `('world_cup','euros','copa_america')` and `matches_stage_check` still has no `regular_season`, so **the database rejects a league tournament regardless of what is in the repo** (024 confirmed **not applied**, 2026-07-30). That is a safety catch, not a plan — and it is one `ALTER TABLE` from gone | Recognised in the item; not scoped or scheduled | *League ingestion (Premier League)* (Multi-sport → Foundational) |
| **R3** | **Three scoring default sets disagree; "Reset to defaults" rescales a live pool ~20×.** create = `group_exact_score: 100`, reset button = `5`, `bonus_champion_correct` stays `1000` | 🟠 | Any of **623 live pools**; one click turns 103 fixtures into decoration. Reset ladder is also non-monotonic (SF < QF) | An admin presses **Reset to defaults** on a live pool | None | **Decided 2026-07-25** (100/75/50 canonical, delete the dead bonuses, fix the ladder) — unimplemented, ~half a day | *Scoring config is internally inconsistent* (🔥 Now); Decision 6 |
| **R4** | ✅ **CLOSED 2026-07-30 — prod-verified. Shadow's podium now uses the derived view.** Was: prod *derives* the podium from completed matches (`lib/podium.ts`) while the shadow bonus SQL still `JOIN`ed `tournament_awards` — the same root cause prod paid ~324k points to fix. **Migrations 027 `tournament_podium_view` (20260727155217) and 028 `shadow_podium_use_view` (20260727160124) are both applied**, and podium bonuses are stored at full strength: `champion_correct` 837 entries / 729,270 pts · `second_place_correct` 738 / 42,740 · `third_place_correct` 167 / 7,470 | 🟠 → ✅ | Was **669 rows / ~324,375 pts** across ~73 pools; 50 changed rank, 13 changed their #1. Now zero | — | ⚠️ **The "latent, not live" reasoning recorded on 2026-07-26 was obsolete in the *opposite* direction and should be read as a warning, not a comfort.** By 2026-07-29 shadow was the read source for **all 623 pools**, so this divergence would have been **live for every member**, not latent. It isn't, only because it was fixed first — two days before the read widening, not because of it | No call recorded; none now needed | *Shadow scoring engine*; *Podium bonus remediation* (✅ Recently shipped). Clears **Node-retirement gate 2** |
| **R5** | **EPL mid-August is not reachable on current foundations.** Missing: league scoring + bonuses (R2, **in two engines**), matchweek deadlines, **auto round-opening — zero code**, multi-tenant sync (`sync-fixtures/route.ts:67-70` still reads three env globals `API_FOOTBALL_TOURNAMENT_ID` / `_LEAGUE_ID` / `_SEASON`), and **applying migration 024** — the importer itself is already committed (corrected 2026-07-30) | 🟠 | The entire next-season target; Showdown sits behind it | The fixture list, mid-Aug — a fixed external date | None applied | Needs a **scope-or-date** call. Decision 7 already calls auto round-opening "a prerequisite, not polish" — 38 matchweeks × every pool, manually, is not viable | *Showdown / EPL launch* project; *Sync cron is single-tenant*; Decision 7 |
| **R6** | **Empty-bracket bonus inflation.** An unpredicted group falls through to the FIFA-ranking tiebreaker, so seeded order ≈ reality and near-zero predictors collect the bonuses | 🟠 | **~243,000 pts across 155 entries**; a near-zero predictor earns ~77% of a full predictor's bonus with ~2% of their match points. Retro-fixing demotes ~155 real people (~87 pools move) | Any competition with group standings | None — no "did they predict it" gate in `calculateGroupStandingsBonuses` (re-verified 2026-07-26) | **Accepted / deferred 2026-07-21**, on the condition "fix before the next competition" — **that condition is now due** | *Empty-bracket bonus inflation* |
| **R7** | **Admin churn is unmeasured.** `/api/admin/stats` has counts (pool admins, avg pool size, deleted accounts) but **no cohort or retention series** | 🟠 | The best-identified growth lever: preventing 20% of admin churn ≈ **+722 players** (Decision 7's table). Not silent-wrongness class — ranks below R1–R3 | Dated, not action-driven: the clean baseline is the **WC→EPL transition**, which is happening now and closes at EPL start. ⚠ **2026-10-02:** that window has **closed unmeasured**, because EPL started in August | None built. ⚠ **2026-10-02:** Crews would make the primary metric (*repeat commissioners*) **countable for the first time**, as *"crews with two or more pools"* (`drafts/2026-10-02_crews_plan.md` §1). ~~Crews are **planned, not started**~~ **Crews are in progress** (end of 2026-10-02): the tables exist (migration 154, live per the building session) and `lib/crews/store.ts` writes them, but no user can reach a write yet, so nothing is measured and this row stays open at its level | Decision 7 says "instrument admin retention"; nothing exists | Decision 7; *Enhanced super-admin stats*; *Crews* (Multi-sport) |
| **R8** | **The feedback survey is past its own time box, and was held on a blocker that has cleared.** All four fixes are on `origin/master` as of 2026-07-25 | 🟡 | 477 admins + 3,652 players; response quality decays with distance from the final (16 Jul) | Already triggered — the stated window was "~1 week of the final", i.e. ~23 Jul | Code fixes verified in the repo; **deploy status is prod state, unverified** | Send-or-drop is Ryan's | *Post-tournament feedback surveys — send them* (🔥 Now) |
| **R9** | **Repo lives in iCloud-synced `~/Documents`.** Now **18** duplicate artifacts on disk, including `.git/index 2` through `.git/index 7` | 🟡 | Local only — **but** it can flip a byte in tracked source, which can then be committed and pushed | Any build or git operation while iCloud syncs | Workaround only (clean `npm ci` in a throwaway worktree; scan `git diff` for null bytes) | Known; ~1 hour to move the repo — not done. ⚠ **Scope corrected 2026-09-02:** the `upload-logo` FormData build failure long attributed to this row is **not** iCloud — it is the root `tsconfig.json` pulling `mobile/**` into the web type program (**R29**). What *is* still this row: `.next/types/routes.d 3.ts` is in the program today and produces five duplicate-identifier errors | *iCloud corrupts the local checkout* (🧹 Housekeeping); **R29** |
| **R10** | **The archive decision conflicts with the shipped schema.** Migration 025b constrains `pools.status` to `('open','completed')`, so an `archived` state is impossible without another migration; today's "Archive Pool" button just sets `completed` | 🟡 | Blocks "a reversible archive that keeps history" as specified — the replacement R1 depends on | Implementing the archive decision | None — needs either a migration or a ruling that archive *means* `completed` | Unrecognised conflict; needs a ruling before R1's proper fix is built | Decision 7 *"Archive, not delete"*; *"Delete Pool" destroys…* |
| **R13** | ✅ **CLOSED in prod 2026-07-30 — verified.** Was: `entry_xp_state` had two writers with two different formulas (`lib/push/badges.ts` wrote `Σ match_scores.total_points + badgeXP`; `lib/analytics/entryAnalytics.ts` writes `computeFullXPBreakdown` XP), both measured against the same `LEVELS` thresholds, last-writer-wins. **Migration 026 `entry_xp_highest_level` is applied (20260729010101); 4,980 rows carry the ratchet and 0 violate it** (`highest_level_reached < current_level`), all 623 pools backfilled, parity clean 331/331 | 🟠 → ✅ | Was 187 of 331 sampled entries mismatched, split perfectly by mode; the correction moved **697 entries up and 0 down** on the real run. Now zero | — | Landed: `badges.ts` consumes the shared value, 026 applied, reseed run, parity re-checked | **Decided 2026-07-26 and honoured in code:** levels never demote (ratchet via `everReachedLevel`); `total_xp` stays honest. ⚠️ **The third clause of that decision — *"do not register the analytics-sweep cron"* — is being violated in production right now. See R19.** | *XP has two writers* (🔥 Now) |
| **R19** | ✅ **RESOLVED 2026-12-08: the decision is honoured.** Ryan approved pausing the sweep ("Approve all four"), and migration 198 set the `analytics-sweep` job to inactive. The job and route are kept; the resume statement is in 198's header. See *⏱ The idle work stops and the logs are capped*. Was: **The analytics sweep is registered and firing every minute, contrary to the decision that it must not be.** ⚠️ **New 2026-07-30.** R13 settled *"do not register the analytics-sweep cron — a second writer is what caused this"*, and this register's basis for believing it wasn't registered was that **`vercel.json` is `{}`**. `vercel.json` **is** `{}` — **registration happened in `pg_cron`, not Vercel**: jobid **15** `analytics-sweep`, schedule `* * * * *`, `active = true`, **2,880 successful runs in 48 h**, POSTing to `sportpool.io/api/cron/analytics-sweep`; `analytics_sweep_enabled = true`; `analytics_last_run_at = 2026-07-30T01:14`. The route calls `writePoolEntryAnalytics`, which writes **`total_xp`, `current_level` and `highest_level_reached`** (`lib/analytics/entryAnalytics.ts:247-249`, upsert `:273`) — the exact columns R13 just closed. **And the route header is stale in the load-bearing way:** `app/api/cron/analytics-sweep/route.ts:1-23` still reads *"DRAFT, NOT YET REGISTERED OR ENABLED"*, *"NOT in vercel.json yet — even deployed, it will not fire until registered"* and *"Writes ONLY entry_xp_state analytics columns"*. **All three are false.** This is precisely the **R15** failure mode: a stale STATUS header is *why* the regression was tolerable to add | 🟠 | **Benign today, and worth saying why:** both writers now share one XP definition, the ratchet holds (0 violations), and the sweep is event-driven off `pool_entries.last_rank_update` — so between competitions it no-ops (**0 `entry_xp_state` rows touched in 24 h**; newest `analytics_updated_at` 2026-07-29 01:06). **It stops being benign at EPL kickoff**, when scoring resumes and it begins writing every minute against a second competition, as a second writer on the columns of a risk this register has just closed | **A dated trigger: EPL kickoff, mid-August** — or any competition that resumes scoring and starts moving `pool_entries.last_rank_update` | **None.** The kill switch exists (`sync_settings.analytics_sweep_enabled`) and is **on**. Note it is also entangled with **Node-retirement gate 4**: the sweep detects work off `pool_entries.last_rank_update`, a column **only the Node engine writes** | ⏳ **NEEDS RYAN — two options, deliberately not chosen here.** **(a) Reverse the decision** and make the sweep the intended owner — then R13's decision text, this route's header and the *Leaderboard precompute* item's writer note all have to be rewritten to match, and gate 4's detector has to move to `shadow_entry_totals.updated_at`. **(b) Deactivate jobid 15 and set `analytics_sweep_enabled = false`** — scoring stays sole owner, as decided. **Either way the stale header is a fix in its own right** and doesn't wait on the ruling | *XP has two writers* (🔥 Now); *Leaderboard precompute*; Node-retirement gate 4 |
| **R14** | **The XP correction's rollout order is load-bearing — now a release constraint, not a code defect.** If `lib/push/badges.ts` deploys **before** migration 026 is applied, its `entry_xp_state` upsert names `highest_level_reached`, which won't exist, and PostgREST rejects the **entire** upsert. ~~The result is never error-checked~~ — **fixed 2026-07-26** (verified): the error is captured, logged loudly, and the function **returns before pushing**, because the snapshot is the diff basis for "what's new" — if it didn't persist, the next run re-derives the same badges and levels as new and pushes them again. Silence is the safe failure. The remaining half is unchanged: if the fix deploys and `scripts/reseed-entry-xp.ts` is **not** run, the first recalc sees the corrected level exceed the stored one and announces it | 🟠 | Now: badge/level pushes go **silent** for every scored pool until 026 is applied — visible in logs, no user-facing wrongness. Still: **~817 level-up pushes** in one burst if the reseed is skipped — a notification event with no sporting cause, which fails the disclosure gate on its face | A `git push` to `master` — **that is a production deploy** — in the wrong order | **Code now fails safe** (`lib/push/badges.ts`, error checked + early return). **Order is still the mitigation** for the rest: apply 026 → deploy → run the reseed **immediately** → re-run `scripts/verify-analytics-parity.ts`. `scripts/reseed-entry-xp.ts:22` states the same order | **Open — Ryan's timing call.** Needs a window where the deploy and the reseed run back to back | *XP has two writers* (🔥 Now) |
| **R15** | ✅ **CLOSED 2026-10-04 — deployed.** The hoist is in the production deployment of 2026-07-31 (`dpl_2RUcX568…`, `4877aae1`, the oldest one I listed; `lib/analytics/entryAnalytics.ts:201, :223` at that sha), and it is still at `HEAD` (`:208`, `:230`). This row said it stays until deployed. ~~**FIXED IN CODE 2026-07-26; the hoist is now on `origin/master`** (`computeCrowdConsensus` at `lib/analytics/entryAnalytics.ts:201`, `applyCrowdOverlay` at `:223`, checked 2026-07-30 — *whether that commit is deployed on Vercel is still prod state and unverified*).~~ **The performance work had put full-pool analytics on the scoring path.** `lib/push/badges.ts:156` calls `computePoolEntryAnalytics` for the whole pool on every badge run, and badge runs fire from `lib/scoring/recalculate.ts:93` and `:322` on every recalc. That helper called `computeCrowdPredictions` **once per entry** — the exact O(entries × predictions) loop this same session hoisted out of three other call sites, left un-hoisted in the fourth. **Now hoisted** (`lib/analytics/entryAnalytics.ts:201` consensus once, `:223` overlay per entry), matching the other three | 🟠 → 🟢 → ✅ (deployed) | Was: 192 entries × 13,385 predictions ≈ **2.6M iterations per recalc** on the largest pool, net-new, on the path with a documented kickoff CPU spike behind it. Now O(n + m); the full-pool prediction pull remains and is inherent to the design | Would have fired on the **first live matchday of the next competition**. Never reached production — the regression and its fix are both in the same unlanded change | **Fixed and verified in code.** The file header, which *claimed* the hoist while the code below did the opposite, is corrected; its STATUS now reads *"LIVE, ON THE SCORING PATH — treat added work here as scoring-path cost"* instead of *"DRAFT, not imported by any live code path"* — the more durable half of the fix | **New — fixed, no decision needed.** Stays on the register until deployed. ✅ *Deployed by 2026-07-31; closed 2026-10-04* | *⚡ Performance & caching*; *Kickoff write spike* |
| **R16** | **Cross-competition unscoped reads — one deliberate blocker, plus the audit scripts.** `app/api/admin/advance-teams/route.ts:56` reads `matches`, `teams` **and** `match_conduct` tournament-wide with no scope and no pagination. Unscoped `matches` means the advancement cascade would resolve knockout placeholders **across competitions**; unscoped conduct is capped at 1,000 rows. Left unfixed on purpose (blocker comment in-file) because scoping it means threading a tournament id through the cascade — a design change, not a query change. Separately, four `scripts/*.ts` still read the whole conduct table, including `scripts/audit-bonuses.ts:78` — **the recurring end-of-competition bonus audit is itself subject to the truncation it exists to catch** | 🟠 | Wrong advancement and wrong conduct tiebreaks across competitions; a bonus audit that silently passes on partial data. Conduct today = 206 rows; PL 2026/27 adds ~760 → 966; the competition after that crosses 1,000 | Ingesting a **second competition** — the EPL, mid-August. A fixed external date | **13 of 14 app call sites fixed** via `lib/matchConduct.ts` (scoped through the `match_conduct → matches` FK, paginated). ⚠️ **"Uncommitted" is stale — `lib/matchConduct.ts` is on `origin/master`** (`db4daf3`, checked 2026-07-30); *whether all 13 call sites went with it was not re-verified*. What is **confirmed still unscoped** is `advance-teams` — `route.ts:62` matches, `:63` teams, `:65` match_conduct, all tournament-wide, blocker comment at `:55` — plus the four `scripts/*.ts` | **New — no call made.** Must precede league ingestion (3d in the delivery order) | *⚡ Performance & caching*; *League ingestion*; **R2**, **R5** |
| **R20** | ✅ **RESOLVED IN SHADOW 2026-08-15 — full re-score run.** Migration 042 removed `knockout_*` as a *second, parallel base* in the Node engine and folded the group→knockout ratio into the stage multipliers; the shadow engine was never updated, so it read `knockout_*` as a base **and** applied the folded multiplier, double-counting. Fixed in the function by **046d**; the **stored rows** were the remaining half and have now been re-scored — all 104 World Cup matches through `shadow_score_match`, then `shadow_finalize_totals`. Shadow is no longer half on one formula and half on another | 🟠 → 🟢 (shadow) / 🟠 (prod) | **Measured against a full pre-change snapshot.** 286,872 rows: `score_type` changed on **0** — no member's exact/GD/winner/miss judgement moved. `base_points` changed on 21,304 and `multiplier` on 55,036, but `total_points` on only **855**, which is exactly what 042's fold was designed to achieve. Net **+11,453** across **7 pools / 126 entries**. Ranks: **52 entries in 4 pools** moved, and **no pool's winner changed** (0 gained, 0 lost). Every affected pool has a per-tier ratio that differs between exact and winner (2.00 vs 1.67, 3.00 vs 1.00, 6.00 vs 2.00 …) — precisely 042's documented *"sixteen pools whose ratio differed per tier and could not be preserved exactly"* | Discharged. The remaining trigger is a **prod** recalc of the 7 affected pools, which would converge them | **Reversible:** `backup_shadow_match_scores_pre_r20` and `backup_shadow_entry_totals_pre_r20` hold the exact pre-change rows. Drop them once this is accepted | ⏳ **One consequence needs a call.** Option 1 was chosen knowing it *"widens the shadow↔Node gap until Node is also re-scored"*, and it did: the diff alarm went from **66 to 126** mismatched entries across 6 pools. Members are unaffected — `readSource` serves shadow for all 623 pools — but the monitor meant to catch future problems now sits permanently red. ⚠ **Do NOT clear it with `recalculatePool`:** that fires `fanOutResultPushes` and `detectAndPushBadgesForPool`, which would push badge/level notifications to members of finished pools — a notification with no sporting cause, failing the disclosure gate on its face. The safe fix is a targeted write of `pool_entries.scored_total_points` from shadow for those 126 entries. **✅ DECIDED 2026-12-04 (Ryan): *"Do not change the scores or positions of those pools."*** Read conservatively: no re-score, no `recalculatePool` and no targeted write, in either engine, for the 7 pools. The standings members see now are final. Re-measured that day (PPMD WC 2026, from the two backup tables): shadow's #1 is the **same entry before and after** this re-score, so R20 did not change the winner. It did reorder places 2–5. Node had a different #1 on 20 Jul (shadow's #1 was Node's #5). That gap dates from the late-July switch of reads to shadow, not from 042. Consequence accepted: the parity alarm stays red on these entries until it is taught to skip finished pools | *League platform plan*; *Shadow scoring engine*; migration 042 |
| **R11** | **Dead scoring knobs are editable on mobile.** `bonus_best_player_correct` / `bonus_top_scorer_correct` are read by zero scoring code | 🟢 | A mobile admin can set a value that can never pay out; members see it in the pool's rules | Any admin opening mobile scoring config | Web is honest (greyed *"Coming Soon"*); **mobile is not** (`mobile/app/pool/[id]/scoring-config.tsx:442`) | Covered by the Decision-6 deletion, unimplemented | *Scoring config is internally inconsistent*, defect 4 |
| **R21** | ✅ **CLOSED 2026-10-04 — the gap is zero.** Local `master` = `origin/master` = `2265c5d9`, `origin/Development` has nothing `master` lacks, and Vercel production `dpl_B3ZDxGLYtvAWR1B1WzF7XqMhoTMG` is READY at that sha and aliased to sportpool.io. The history: the 2026-09-02 `Development` tip (`c98a037`) reached production on **2026-09-11 13:54Z** (`dpl_BJoPWXP6…`), so the 225-commit gap below closed then. A new gap of 109 commits was open by 2026-09-19, and closed on **2026-09-27 20:33Z** (`dpl_9bCps3qT…`). **What this does not close:** 119, 120, 123–126, 128 and 129 are still individually unattested (I can't read `schema_migrations` from here). And a migration written but never applied is a different failure that no deploy catches: 138 was one, found 2026-10-04. **The app is a separate channel**, gated by OTA, and is tracked per item (**R38**). ~~⚠ **STALE AS WRITTEN — noted 2026-09-19, not re-levelled.** `origin/master` is **`a8dee7f` (12 Sep)**, not `6dc5710`; all four `/api/cron/league-*` routes answer **401** in production (present, gated), which is the deployment proof migration 135's header defines. The gap today is **109 commits unpushed** on local `master`, including the R30 fix. Everything after this sentence describes 2026-09-02; a full re-audit of this row and *Ship what is built* is owed. **Production is 225 commits and ~30 migrations behind the code, and the gap is nine days old.** ⚠️ **New 2026-09-02.** `origin/master` = `6dc5710` (24 Aug), unmoved; `origin/Development` = `c98a037` (2 Sep). Migrations have been applied to the **shared** production database past the deployed code — **121 makes a duel worth 500 while the deployed `DuelsTab` treats anything that is not 3 or 1 as a LOSS**, and **110 DROPPED** `pools.league_table_revealed_at` plus two functions. This is the exact shape of the 2026-08-22 outage recorded under *DROP COLUMN outage + the column guard*: schema and code disagreeing at HTTP 200~~ *(the 2026-09-02 and 2026-09-19 record, kept)* | 🔴 → ✅ | *Was:* **Everything.** Two real Premier League pools with real members are running the 24 Aug app: Scores depth they did not choose, no wizard, no notifications, no Showdown/LMS/Table, and a duel scoreline that will read as a defeat to whoever won. Every ✅ in this document below the Premier League heading describes code no member can reach | **Already triggered**, and compounding daily. It resolves only by deploying. ✅ *Resolved by deploying, 2026-09-11 and again 2026-09-27* | ✅ **Deployed** *(2026-10-04: see the first cell)*. ~~**None.** No deploy has been attempted.~~ ⚠ The migrations **have** run — the Premier League Build Board probed production 2026-09-02 and confirmed 099, 105, 110, 115 and 127. **But that is five probes spanning 099–127, not eleven verifications**: 119, 120, 123–126, 128 and 129 are individually unattested, and *absence of a record is not evidence of non-application* (that inference is what produced **R19**). Hash `prosrc` before the deploy | ✅ **Taken** — `master` was pushed and deployed on 2026-09-11, and repeatedly since. ~~⏳ **NEEDS RYAN — this is a timing call, not an engineering one.** 225 commits over a moved schema is not a routine push; it wants a written order like the R13 release had, and `npx tsx scripts/verify-select-columns.ts` run first~~ | *Premier League 2026/27* → AUDIT 2026-09-02 |
| **R22** | ✅ **FIXED 2026-09-02, ON PRODUCTION SINCE 2026-09-11** (`6aa2831` is in `dpl_BJoPWXP6…`; the guard is still first at `HEAD`, `app/api/account/delete/route.ts:42-63`). ~~⛔ undeployed~~ *(corrected 2026-10-04)*. The ownership guard is now the first thing the route does, before any delete, and its error is captured — an unreadable `pools` table used to look identical to owning no pools. `deleteOrder.guard.test.ts` locks the order and was **negative-tested** (moved the check back, watched it go red). ⚠ Two things it does NOT do: it is not transactional, so a pool handed to the caller mid-flight still races (that failure is an orphaned pool, not data loss — the durable fix is R1's single-Postgres-function shape); and this door still **hard-deletes rather than retiring**, so `retired_at` (056/057) does not defend it — that is **Gate A2**, unanswered. Was: **Account deletion destroys everything before it checks whether it is allowed to.** ⚠️ **New 2026-09-02 — carved out of R1, which is otherwise closed.** `app/api/account/delete/route.ts` deletes `match_scores` (`:36`), `bonus_scores` (`:42`), `predictions` (`:48`), `group_predictions` (`:54`), `special_predictions` (`:60`), `player_scores` (`:66`), `pool_entries` (`:75`) and `pool_members` (`:83`) with the **admin client**, and only at **`:94`** asks *"do you still administer a pool?"* — returning 400 if so. **The 400 comes after the destruction.** A pool admin who tries to delete their account keeps the account and loses every prediction and every score in every pool they were ever in | 🔴 → ✅ (on production since 2026-09-11) | Any user who administers at least one pool and taps Delete Account. Irreversible, silent to everyone else in those pools, and the user is told only that they must transfer admin first — not that their history has just gone. It also **bypasses `retired_at` entirely**, so R12's soft delete does not protect this door | One tap in account settings, by anyone who is a pool admin — **535 accounts** by the R1 count | **Fixed** — commit `6aa2831`, the five-line reordering this row predicted plus the error capture and a guard test. **Closes on deploy (R21), not on the commit.** ✅ *Deployed 2026-09-11* | **New — no call made.** The old R1 item recorded this defect in a sub-bullet and it was never scoped; it is promoted here so it stops riding on a row that is now closed | *"Delete Pool" destroys every member's predictions* (🔥 Now) — this is what remains of that item |
| **R23** | 🟡 **HALF FIXED 2026-09-02 — the three that silently produce WRONG DATA are done; the four cost items are not.** Was: **The league read path repeats the World Cup's three most expensive habits, and the review that measured it has not been actioned.** ⚠️ **New 2026-09-02.** `drafts/2026-08-31_league_read_path_and_cost_review.md` measured `pg_stat_statements` and found 71.7% of all DB time in three patterns; it then checked the league code and found `SELECT *` **absent** and `postgres_changes` **absent** (both genuinely avoided), but three new instances of the same class: **(1)** `readLeaguePoolView` pages **all 380 fixtures / 175 kB** on every league page load, per viewer, through RLS, outside `getPoolDataCached`, on a `force-dynamic` page, whichever tab is open; **(2)** `lib/league/duels.ts:122` sums `league_match_scores` in a Node `for` loop, which is the rule migration 124 was written to state; **(3)** `DuelsTab.tsx:317` carries `enginePoints?.get(r.entry) ?? r.w * DUEL_WIN + r.d * DUEL_TIE` — **a second scoring engine, in the browser**. Plus two unbounded reads with dated fuses: `readPoolDuels` truncates at **~53 members**, `readMatchweekPoints` at **100** | 🟠 | Cost and silent wrongness together. The truncations return exactly 1,000 rows with `error: null` and render a plausible wrong table — the failure mode in *PostgREST 1,000-row cap*. The browser fallback is one bad `duelPoints` read from two screens disagreeing about the same number, **which already happened** (`readEntryTotals`' own comment records four instances found in one afternoon on 2026-08-30) | A pool over ~53 members, or Premier League carrying real concurrent load. Neither has happened yet — `league_*` is **0.01% of 354 DB-hours** today | ✅ **Items 1–3 DONE 2026-09-02** (commit `6aa2831`): `readPoolDuels` is paged and totally ordered; `readMatchweekPoints` calls **migration 130** `league_matchweek_points`, which aggregates in SQL and returns ONE row whatever the pool size; `buildDuelTable` sums the engine's own stored per-duel points instead of re-deriving them, and the season card's copy of that arithmetic now reads the table. ✅ **130 APPLIED to production 2026-09-02 and verified against real data**: 9 entries / 0 mismatches against a plain aggregate, the empty matchweek returns `{}` not NULL (the COALESCE trap), zeros preserved, `authenticated` and `anon` hold **no** EXECUTE and `service_role` does. The ordering constraint is discharged — the migration is now ahead of the code, which is the safe direction. ✅ **Item 4 DONE 2026-09-02** (`ee240bf`) — the season is cached per SEASON and invalidated off the sync's `changed` array; **165.7 kB shared by 13 pools** on the PL season, verified by `scripts/verify-league-season-cache.ts`. ⬜ **5–7 remain**: scoping the read to the tab (now the smaller half), the three `notify.ts` embeddings (still there — `lib/league/notify.ts` lines 85, 392, 499, each a `users!inner(…), pool_entries(…)` embedding), and mobile's `postgres_changes` consumers. ⚠ **The mobile count in this row was wrong and is corrected 2026-09-02: it is not four consumers, it is nine subscriptions across seven files** — `usePendingActions.tsx` ×3, plus `HomeDataProvider.tsx`, `useMemberRoster.ts`, `usePoolDetail.ts`, `usePoolBanter.ts`, `useTournamentMatches.ts`, `useMatchDetail.ts`, on four distinct tables (`pool_members`, `pool_messages`, `user_pending_actions`, `matches`). One was retired 2026-09-02 (`useHomeData`'s duplicate `matches` channel, whose own comment said it mirrored the Results one), taking `matches` from three subscriptions to two | **New — no call made.** The review's own recommendation: items **1–3 are six hours** and should precede Premier League opening | *⚡ The league read path* (new section below) |
| **R24** | 🟡 **HALF CLOSED 2026-09-02 — the calendar and the pool card now reach the phone through server routes; no league *pool* screen exists, and picking is not built by decision.** ⚠ **What actually landed, verified in the tree and against production:** `GET /api/users/[user_id]/fixtures` (built on `getLeagueSeasonCached`, shaped by the existing `fixtureToMatch`) feeds all three mobile match surfaces — Results, Home and match detail — which until 2026-09-02 all read the `matches` table, where a league fixture has no row and never will. Each failed *silently*: `roundSections` filtered a hard-coded ladder of seven World Cup stages so `regular_season` fell through all of them (**"No Matches" over a full 380-fixture season**); Home read `matches` unfiltered by tournament (no live card, no next kickoff, **"0 matches today" on a ten-game Saturday** — and a latent cross-tournament leak the other way); a tap ran a well-formed uuid query returning nothing (**"Match not found"**). `scripts/verify-rn-fixtures.ts` re-run against **production 2026-09-02 by this pass**: ✅ all checks pass for **five** leagues — Premier League, La Liga, Serie A (380 fixtures / 20 clubs each), Bundesliga, Ligue 1 (306 / 18 each); every fixture carries a matchweek, every club is named and crested, sections read "Matchweek N", 120–126 of 380 rows mount. ⚠ **Three things this does NOT close.** **(a)** `mobile/lib/useLeaguePool.ts` was **deleted** in the 2026-09-02 revert, so `/api/pools/:id/league` — the Gate M1 contract — has **no second-surface consumer at all** today; the route mobile actually consumes is the fixtures one. **(b)** Picking is not built for any of the four modes, **by decision** (*Decision 14*). **(c)** League pushes still dead-end: `lib/league/notify.ts` sends `data: { poolId, tab }` and `mobile/lib/usePushNotificationHandlers.ts:47` switches on `data.type`, so `routeFor` returns `null` and the tap does nothing — **and even the one branch that exists reads `data.pool_id`, which `notify.ts` never sends.** Untouched by this work. Was: **The React Native app cannot read league data — not "has no screens", cannot read.** Mobile's architecture is direct-to-PostgREST: **~110 `.from()` table reads** across `mobile/lib`, `mobile/app` and `mobile/components`, against only **14 API routes**, every one of which is a write or a notification (`create`, `join`, `leave`, `stop-participating`, `account/delete`, the six `notifications/*`). Migration **050** closes four league engine tables to clients — `league_match_scores`, `league_entry_totals`, `league_fixture_state`, `league_score_events` — RLS on, **zero policies**. A user-scoped read of those returns an **empty array with `error: null`**. So the entire mobile data-access pattern returns confident zeroes for every league number that matters: the leaderboard, duel points, rounds won, form | 🟠 → 🟡 | The whole second surface. It also means the RN build is **not** a port of the web screens: the web reads these tables with the **admin client from a server component**, which RN has no equivalent of. And the failure is silent — `denyAllTables.guard.test.ts` records **four** instances of exactly this bug found in one afternoon on the *web*, where the pattern is better understood. ⚠ **The three blanks above are the same failure class arriving on the second surface, and they were live for testers, not hypothetical** | Starting the RN league build. Not dated; entirely ours | **Partly mitigated 2026-09-02**, and the route is deliberately not an RLS defence: unlike 050's four deny-all engine tables, the four calendar tables are **world-readable** (`lib/migrations/050_l1_league_schema.sql:383-386`, verified). It exists for the **shaping** — club name travels in `country_name`, abbreviation in `country_code`, crest in `flag_url`, all positional, so a mis-mapped key renders a crestless "TBD" rather than throwing. A hand-kept copy of that mapping in `mobile/` is the drift the route avoids, and mobile is a separate npm project that cannot import the first copy. ⬜ Still no read API for a league **pool** with a live consumer | **Read half: no call needed, it was a defect.** Picking on a phone: **called — deferred**, *Decision 14*. See *📱 The RN league build — how far away* below | *📱 The RN league build*; **R23** (same section) |
| **R27** | **Presence is 63.6% of every replicated write, and it is a heartbeat on a database table.** ⚠️ **New 2026-09-02, measured.** `components/presence/PresenceProvider.tsx` upserts the viewer's `user_presence` row every **25 seconds** (`HEARTBEAT_MS`), and the table is in `supabase_realtime` with an **unfiltered** `postgres_changes` subscription on every row. Writes on replicated tables are what WAL decoding costs, and the split is: `user_presence` **3,641,945 (63.6%)** · `pool_entries` 1,885,651 (32.9%) · everything else **3.5%**. So realtime's ~26.7% of all database time is, to a first approximation, **two tables — and the larger one is presence dots** | 🟠 | The single largest line on the database bill, for a feature that shows who is online. It also scales with *connected users*, not with activity: a quiet Tuesday with fifty people idling costs the same as a matchday | Continuous. Every connected web client, every 25 seconds | **None.** ⚠ The fix is probably not "move it to Broadcast" — Supabase Realtime has **native Presence**, which is ephemeral, never touches Postgres and produces no WAL at all. That is what this feature is, reimplemented on a table. A smaller interim: the subscription is unfiltered, so every client is woken by every other user's heartbeat | **New — no call made.** ⚠ **Outside M3 as scoped** (which was mobile); this is web, and it is bigger than everything M3 covers put together | *⚡ Performance & caching* step 7; **R23** |
| **R25** | 🟡 **HALF FIXED 2026-09-02 — migration 131 APPLIED to production.** A statement-level trigger pair on `league_standings` now calls `league_after_standings_change` whenever the table actually moves, so the recompute no longer depends on which code path wrote the row (migration 126's reasoning). **Exercised against real rows in rolled-back transactions before applying:** a `fetched_at`-only rewrite changed **0** scores (the diff guard), a real rank move rescored that season and touched **0** non-table pools, the season-end snapshot correctly declined, and ⭐ **both frozen pools unfroze** — *Predict the Table* rescored 5 of 6, *Premier League Test* moved **760 → 940**. ⚠ **Not observable live until 11 Sep** — the trigger fires when standings are written, standings are written when a fixture completes, and nothing is in flight during the international break. ~~⛔ **The other half is still the deploy**: the standings themselves are stale since 30 Aug because the sync that refreshes them is undeployed and `league-standings` is unscheduled — so the trigger currently has nothing to react to.~~ *(Landed: the sync deployed 2026-09-11 and `league-standings` scheduled 2026-09-19. See the 2026-09-19 note in the call column.)* Was: **Table mode's score never responds to a goal, and after the deadline it stops responding to anything.** ⚠️ **New 2026-09-02, verified against production.** `bonus_points` is Table mode's score and `league_score_table` is its only writer (`league_finalize_ranks` merely *reads* it as rung 4 — confirmed in the live function body). In production exactly one thing calls it: **the member's own save** (`table-prediction/route.ts:150` — three pools show `last_scored` within **200 ms** of `last_member_save`). The correct caller, `league_after_standings_change`, **exists in the database and is wired to nothing**: `league_standings` carries **zero triggers**, and its only caller `syncLeagueFixtures.ts:576` is **not in the deployed 24 Aug code** — the same file on master calls `league_score_fixture` twice, which is why the other three league modes work. No `league-standings` cron is scheduled. ⚠ **The input is stale underneath it too**: `league_standings` last fetched **2026-08-30 18:35** for every season, with completed fixtures since | 🔴 → 🟡 | **Every Table pool.** Its score moves only when somebody edits their table; after the deadline nobody can, so it freezes. **Two pools are already frozen** — *Predict the Table* (locked 28 Aug) and *Premier League Test Table Prediction* (locked 30 Aug). This is the mode Decision 9 aims at people new to football, whose entire return reason is *"shown live against the real table all season"* | **Already triggered.** Every completed fixture since 30 Aug widened it | ⏳ **PLAN WRITTEN 2026-09-02** — `drafts/2026-09-02_table_mode_fix_and_rn_league_plan.md` Part A, awaiting approval. It is **mostly the deploy**: `syncLeagueFixtures` already re-fetches standings when a fixture completes and then calls `league_after_standings_change`, and the leaderboard broadcast is already wired. What is missing is **durability** — A1 is a statement-level, diffed trigger on `league_standings` (migration 131), on migration 126's reasoning that the engine must not wait for a deploy; A2 schedules `league-standings` as a backstop. ✅ **A3 SETTLED — Decision 11:** a league table is a full-time table. `/standings` is full-time, so the table-derived bonus waits for the whistle; the pool's *leaderboard* still moves on the goal. The overlay is deferred, not rejected | **New — no call made.** ⚠ Note it is NOT fixed by the deploy alone: deploying restores the sync-path call, but the standings still need a scheduled refresh to move. ✅ **2026-09-19: both halves have now landed** — the sync is deployed (routes 401) and `league-standings` is scheduled weekly by migration 135; `league_standings.fetched_at` reads `2026-09-19 22:19:5x` for La Liga / Serie A / Ligue 1 and `18:2x` for Premier League / Bundesliga, i.e. the table is refreshing on completion. ⚠ The weekly job's first scheduled firing is 2026-09-21 06:00 UTC and is unverified until then. Row not rewritten; closing it wants a Table-pool score observed moving on a real fixture, which this pass did not check | *Table mode — one decision, all season*; **R21** |
| **R26** | ✅ **FIXED 2026-09-02 — migration 133 APPLIED to production.** `refresh_league_matchweek_window` now re-attempts `league_snapshot_matchweek_ranks` for whatever its own UPDATE just changed. ⚠ It loops the UPDATE's `RETURNING` rather than testing state, deliberately: `WHERE completed >= fixture_count AND ranks_snapshot_at IS NULL` would be a **second copy** of *"is this matchweek finished"* — the duplication that has broken this area twice — and it would silently exclude the postponed case 094 exists for, so it would not even be a faithful copy. **Proved in a rolled-back transaction**, ten fixtures completed one at a time: snapshot **YES** on the whistle (was NO), **9** duels settled (was 0), **11** outbox events queued, LMS round closed — and a further touch changed none of the three, because the settle triggers fire only on the NULL→non-NULL transition. Recursion checked against the catalogue, not assumed. Was: **A matchweek does not snapshot on the whistle that completes it.** ⚠️ **New 2026-09-02, measured, and it is bigger than the mode it was found in.** After all 10 fixtures of a matchweek completed **one at a time**, with `completed_fixture_count` at **10/10** and every fixture carrying a scored witness, `ranks_snapshot_at` was **still NULL** — and one further touch to any fixture set it. The cause is trigger name order on `league_fixtures`: `broadcast_league_fixtures_upd → score_league_fixture_upd → settle_league_lms_upd → trg_refresh_league_matchweek_window_upd`. The scorer attempts the snapshot **before** the refresher updates the count, so the count it reads is always one behind, and `refresh_league_matchweek_window` does **not** re-attempt it (verified) | 🟠 → ✅ | **Everything hanging off `ranks_snapshot_at` was late by one write** — Showdown duel settlement, LMS round closure, the `matchweek_completed` outbox event (*"results are in"*), and the movement arrows (`previous_final_rank`). ⚠ It self-heals in production only because the feed keeps touching completed fixtures afterwards, which is luck rather than design: **a matchweek whose last fixture is never written again never snapshots**, and its Showdown duels and LMS round never settle | Every matchweek, silently. MW2 settled because a later write happened to arrive | **Fixed** — the first of the two candidates, migration 133. ⚠ **What it does NOT fix:** a matchweek that goes quiet without completing (a postponed fixture never rescheduled) still waits for something to touch one of its fixtures — nothing here is time-driven, and that is the unscheduled league crons' job (**R21**) | **Taken and shipped same day** on Ryan's instruction. Kept out of 132 deliberately, because a fix here changes when four other things fire | *Update flow, mode by mode*; **132** |
| **R28** | **A Pick'em member who never picked is missing from the leaderboard, and three of four engines disagree with the fourth.** ⚠️ **New 2026-09-02**, found by `scripts/verify-league-contract.ts` on its first run. Migration **121** states the rule in as many words — *"an entry that has never picked has no totals row yet, and updating nothing would drop them off the leaderboard entirely. They are still in the pool, so they appear on 0 — the same call decision 11 makes for a late joiner in Table mode."* `league_score_duels`, `league_lms_settle` and `league_score_table` all seed `league_entry_totals` **from `pool_entries`** and honour it. **`league_score_fixture` seeds from the score rows**, so an entry with no picks gets no row | 🟡 | **Measured on the two scored Pick'em pools:** *Matchweek Pick'em* has 10 entries and **8** totals rows; *Pick'em: Exact Scores* has 4 and **2**. So four members are absent from a leaderboard they are members of. Not silent-wrongness — no number is wrong — but a member who forgot to pick vanishes rather than sitting on 0, which is the opposite of what Decision 11 chose, and the same person in a Showdown pool would show | Any Pick'em pool where somebody has not picked. It is the normal state of a first matchweek | **None.** The fix is the shape the other three already use: seed from `pool_entries` rather than from `league_match_scores`. ⚠ It changes what a live leaderboard shows, so it wants its own change rather than a rider on something else | **New — no call made.** Worth pairing with *Submitting an entry is a step that shouldn't exist*, whose open question 1 is exactly this: *zero-pick entries — in the leaderboard at 0, or out?* — *"the answer is currently 'out' by accident, not by decision"* | *Submitting an entry is a step that shouldn't exist* (🔥 Now), open call 1 |
| **R29** | **The web build failure blamed on iCloud for months is actually the root `tsconfig.json` compiling `mobile/**` into the web program.** ⚠️ **New 2026-09-02, verified by isolating it.** `tsconfig.json` has `"include": ["**/*.ts", "**/*.tsx", …]` and `"exclude": ["node_modules"]` — which excludes the *root* `node_modules` only. So the Expo app and its dependency types are in the Next.js type program: **1,433 files from `mobile/node_modules` alone** appear in `tsc --explainFiles`, including a second `@types/node` (**25.9.0**, against the root's 20.19.33) whose global `FormData` is the undici shape. The result is three errors in one web route — `app/api/admin/branded-pools/upload-logo/route.ts(13,25): error TS2339: Property 'get' does not exist on type 'FormData'`, and the same at 14 and 15 | 🟡 | **Build health and, more expensively, diagnosis.** It has been filed as node_modules corruption (**R9**, *iCloud corrupts the local checkout*) — a cause that is real but is **not** this. Every hour spent re-running `npm ci` in a throwaway worktree on this symptom was spent on the wrong thing. It also means a `mobile/` type error can fail a **web** build | Any full `tsc`/`next build`. Continuous, and it does not need iCloud to be syncing | **None. One line in `exclude` fixes it** — proved: the same route compiles clean in a program that omits `mobile/**` (run 2026-09-02 from a scratch tsconfig). ⚠ Doing it also removes ~1,400 files from every type-check, so it is a build-time win as well | **New — no call made.** ⚠ It does **not** retire R9: the iCloud duplicates are separately real (`.next/types/routes.d 3.ts` is in the program right now and produces five more errors). This corrects an attribution, it does not close a risk | **R9**; *iCloud corrupts the local checkout* (🧹 Housekeeping) |
| **R30** | 🟡 **BOTH FIXES DEPLOYED; it bit once more in between. Re-levelled 🟠 → 🟡 on 2026-10-04.** *Verified this pass:* `fc23239` (stray-by-id) is on production since **2026-09-27 20:33Z** (`dpl_9bCps3qT…`). It did not prevent a **second strand**: five La Liga matchweek-7 fixtures, played 18–19 Sep against a stored 20 Sep 15:00Z, sat at `scheduled` with no score for **11 days**, found on 2026-10-01 from a screenshot. Three gates closed in sequence: the day feed was built from the stored date, `league-reconcile` deferred FT fixtures to the live arm, and the catch-up stopped offering a stray seven days on, so step 3b never got a candidate. **Fix 2, `2c06229c`, on production since 2026-10-01 10:36Z** (`dpl_HMxXCPMq…`): the catch-up has no age floor, a stray spent on a by-id call is stamped so it costs one call an hour, the reconcile corrects the *schedule* of a fixture the feed says was played elsewhere (`played_elsewhere=N`), and it now reads a postponed fixture whose date has passed. The five were recovered by hand the same day (per the commit). ⚠ The matchweek-7 `lock_at` stays at 20 Sep 11:00 (migration 101 freezes a passed deadline), so picks stayed open ~41h into the real matchweek. That cost cannot be undone. **Production today:** `scripts/verify-league-stranded-fixtures.ts` passes in all five leagues, 0 stranded and 0 unreconciled moves (run 2026-10-04). *Original, 2026-09-19:* **A fixture played before the placeholder date we hold for it is unreachable by every sync arm — fix built, NOT deployed.** ⚠️ **New 2026-09-19, verified in code and production.** Providers publish TBD placeholder kickoffs (La Liga: Sunday 15:00Z) and move the game later. The live sync and its hourly catch-up build the provider request from the **stored** kickoff (`lib/integrations/apiFootball/syncLeagueFixtures.ts`), and the daily reconcile reads only kickoffs **ahead** of the live window (`reconcileLeagueSchedule.ts:127`) — so once the placeholder date passes, a game played *before* it is asked for at the wrong date every tick, logged `stale=N unmatched=N` at `ok: true`, and never scored. With `league-reconcile` unscheduled until tonight, **202-ish placeholders across five leagues sat unreconciled; 111 fixtures in production now carry a kickoff earlier than their original**. Seven fixtures went unscored this way — five La Liga MW5, Lazio–AC Milan, Monaco–Lens — six of them for **7 days**. **Fix:** `fc23239` adds step 3b — a stray the day feed did not carry is fetched **by id** (`getFixturesByIds`, `client.ts:242`), which knows no date, and drops into the ordinary diff so the real kickoff lands with the score; note gains `stray_by_id=fetched/asked`; tests V3.13–V3.15, file 60/60 green | 🟠 → 🟡 | **Every league pool, every mode** — an unscored fixture is a silently wrong leaderboard, duel and LMS round for as long as it lasts. Tonight: 7 fixtures × every pool holding them, for a week. Now recovered (all seven `completed_at = 22:19:46Z`) | **One provider reschedule to an earlier day** after the daily reconcile has run for that day — or any provider whose placeholder date passes before the reconcile first sees it. La Liga does this every week. *2026-10-04: both cases are covered by the two deployed fixes. What remains is a third way to strand that nobody has seen yet, and nothing would alarm on it* | ✅ **Applied, both halves** *(2026-10-04)*: the reconcile is scheduled (135), stray-by-id is live (2026-09-27), and the catch-up and reconcile changes are live (2026-10-01). ~~The by-id fallback that catches the rest is **committed locally and unpushed** — the scheduled sync is running the *old* arm.~~ ⚠ **No alarm.** Detection is `scripts/verify-league-stranded-fixtures.ts`, run by hand (it exits 1 on a strand, so it could gate a deploy or a cron). Both strands so far were found from a screenshot. **Why 🟡 and not ✅:** this class has beaten one deployed fix already, and a recurrence is silent wrong data. Manual recovery: `scripts/run-league-sync.ts` and `scripts/run-league-reconcile.ts --apply` (`6eb14e4` made the sync script loadable) | ✅ ~~⏳ **NEEDS RYAN — push + deploy `fc23239`.**~~ **Taken:** pushed and deployed 2026-09-27, and fix 2 on 2026-10-01. No call recorded on an alarm for this class | *Decision 10 → L11 / league-reconcile*; *League ingestion*; **R21** |
| **R31** | **The outbox has no age guard — a backlog, once drained, is delivered as if it were fresh.** ⚠️ **New 2026-09-19, incident already happened.** `app/api/cron/league-outbox/route.ts` claims every pending event and hands each notification kind to `sendLeagueNotice` with no check on `created_at`. The first scheduled drain at **21:52 UTC** processed **38 `matchweek_completed` events from MW2, MW3 and MW4** (created 31 Aug, 6 Sep, 14 Sep — oldest 19 days). `notify.ts:110`'s allowlist (pickem + showdown only) skipped the Table, LMS and null-mode pools, leaving **7 pools / 20 events**: *Showdown Duels* (10 members), *Matchweek Pick'em* (10), *Showdown: Exact Scores* (7), *Pick'em: Exact Scores* (4), *Premier League 2026/2027 Pool* (3), *Test La Liga* (1), *Ligue My Crack* (1) — three stale "Matchweek N is scored" emails each for the first five. ≤104 emails to **≤16 distinct users**, most of them the UX test accounts; only 1 of those users holds a push token. ⚠ **Delivery is unverified** — there is no send-log table and the Vercel runtime log was not readable from this session; the code path sends unconditionally | 🟡 | Trust, not data. Members of the one real-looking pool may have received three weeks of stale recaps in one minute. It recurs on any future backlog: an outage, a disabled `league_outbox_enabled`, a failed deploy | **Any gap in the `*/2` job longer than a matchweek**, followed by its resumption | **None.** The route's own comment prefers *"a missed notification over a repeated one"* — the same principle argues for dropping a stale one. Fix shape: skip-and-mark any notification event older than N hours (fixture/cache events are harmless to replay). Small; not started | ⏳ **NEEDS RYAN** — set N, or say stale sends are acceptable. Disclosure-gate note: *"we tell you how you did when a matchweek finishes"* passes; *"…in a batch, three weeks later"* does not | *Pick'em season → The outbox is never drained*; **R30** |
| **R32** | ✅ **CLOSED 2026-10-02: migration 151 is applied to production, and the self-promotion is shut.** `lib/migrations/151_a_member_cannot_crown_themselves.sql`, commit `6c51140c`. The commit ~~is **local, not pushed**~~ has been on production since 2026-10-03 02:35Z *(corrected 2026-10-04)*, and needs no deploy, because the whole fix lives in the database. It is applied as `schema_migrations` version **20261002214554**. **The hole was proven on production before the fix**, inside a rolled-back transaction. A real player in a finished pool PATCHed their own row: `rows=1`, `role` became `'admin'` and `is_pool_admin()` returned true. Nothing persisted (151 header `:13-14`). **The fix** (`:63-121`, read this pass) is a BEFORE UPDATE trigger, `guard_pool_member_privileges()`. **(a)** The service role (`auth.uid()` null) and super admins pass. **(b)** Nobody else may change `member_id`, `pool_id`, `user_id` or `joined_at`. **(c)** A pool admin keeps role and fee control over their own pool. **(d)** Anyone else may change only `has_seen_how_to_play` and `last_read_at`. That is an **allow-list**, so a column added later is protected by default. The client INSERT policy *"Users can join pools"* is **dropped** (`:121`), because every real join is `POST /api/pools/join` on the service role. Was: any member could make themselves their pool's admin with one PATCH. *"Users can update own membership"* had no `WITH CHECK`, `authenticated` held UPDATE on `role`, and no trigger guarded the column. A direct client insert could also join a private pool as admin | 🔴 → ✅ | Was: **every pool**, open to any of ~4,841 accounts with one call. **Now closed on the RLS path.** ⚠ **Whether it was used before the fix is UNKNOWN, and cannot be recovered.** 70 admin rows across 48 pools are not the pool's creator. Most are presumably real co-admin promotions, but nothing records who promoted whom, so a self-promotion looks the same | — | ✅ **Verified.** `scripts/verify-pool-member-guard.sql` runs 8 scenarios in a block that always rolls back (read this pass). Four are **blocked**: self-promote, self fee-paid, an admin moving a member to another pool, and a direct insert as admin. Three still **work**: a member's own read-state, an admin promoting, and the service role. A player demoting the admin touches 0 rows. **8/8 on production, and the live `prosrc` is byte-identical to the file.** ⚠ **Corrected 2026-10-02, later that night: the first 8/8 proved less than it said.** Its pool admin was also a super admin, and super admins pass 151 by design (`:72`). So *"an admin promoting"* passed for the wrong reason, and the pool-admin rule was not actually exercised. The script now requires a **non-super** admin (`scripts/verify-pool-member-guard.sql:9-11, :35-36, :46`; the player was already non-super, `:41`; read in `bd7a7bb5`). It was **re-run 8/8 against 151 on 2026-10-02, on pool `cc9692e3…`** (fixing session). Checked in the tree this pass: both client-side `pool_members` self-writes are in the allow-list (`app/pools/[pool_id]/PoolDetail.tsx:648` writes `has_seen_how_to_play`; `mobile/lib/usePoolBanter.ts:579` writes `last_read_at`). Every `pool_members` insert in the tree runs on the admin client (join, create, branded-pools). The two exceptions are the super-admin paths in **R34**'s note, which never worked. ⚠ **What this does NOT close:** **(1)** The join route's bare-`pool_id` door (`app/api/pools/join/route.ts:27-33`: admin client, no `is_private` check). It stays with **Pool privacy: three levels**, as recorded earlier the same day. **(2)** The same hole, one table over, on `pool_entries`. That is **R34**, ✅ closed that night by 152 | **Discharged by the fix; no open call.** ⚠ The production facts in this row (the pre-fix proof, the version, both 8/8 runs, `prosrc`, 70/48) come from the fixing session. This pass read the migration, the verify script and the commit, and **did not re-query production** | **Crews → P1 ✅**; migration **145**; **R34**; **Pool privacy: three levels** (the join route's door) |
| **R33** | **League pools never reach `status = 'completed'`.** ⚠️ **New 2026-10-02**, found in Crews planning (P3), verified in code this pass. `lib/auto-archive.ts` completes a pool when every `matches` row for its tournament is complete, and requires `totalCount > 0` (`:37-55`). League fixtures live in `league_fixtures`. A league tournament has **zero** `matches` rows, so it never qualifies, and every league pool stays `open` forever. The real season-end signal already exists: a row in `league_standings_final` | 🟡 | All league pools (the plan counts 20). **Nothing is wrong today**, because no league season has ended and `open` is the correct state. From the first season end (late May 2027), every league pool will claim to be running when it has finished. That affects anything keyed on completion, including the Crews *"Keep this group together?"* prompt and the crew page's *Playing now / Past seasons* split | The first league season ending | ~~**Planned, not built:**~~ **A workaround for Crews, applied 2026-10-02. It is NOT a fix for R33.** Crews **P3** is migration `153_a_pool_knows_when_it_locks_and_ends` (`bc02a1b0`, applied per the building session). Its `pool_finished_at(pool_id)` uses `status='completed'` for the World Cup and the `league_standings_final` snapshot for leagues (`153:92-102`, verified), so **Crews do not depend on R33.** League pools **still never reach `completed`**: `lib/auto-archive.ts` is untouched. Anything else that keys on `completed` still sees every league pool as running. The function is service-role only, and **no TypeScript calls it yet** (verified) | **New — no call needed**; it's a defect. Levelled 🟡: no data loss, and the date is ~8 months out. It rises to 🟠 if anything else starts keying on `completed` before the fix | **Crews → P3**; **R10** (`pools.status` is CHECK-constrained to `open`/`completed`) |
| **R34** | ✅ **CLOSED 2026-10-02: migration 152 is applied to production, and a member can no longer write their own score.** `lib/migrations/152_a_member_cannot_score_themselves.sql`, commit `bd7a7bb5`. The commit ~~is **local, not pushed**~~ has been on production since 2026-10-03 02:35Z *(corrected 2026-10-04)*, and needs no deploy, because the whole fix lives in the database. It is applied as `schema_migrations` version **20261002231437**. **The fix** (read this pass) is an allow-list trigger, `guard_pool_entry_writes()`, on **BEFORE INSERT OR UPDATE** (`:75-178`), built from an audit of every writer (`:28-43`). **(a) Trusted writers pass untouched** (`:95`). That means anything not running as `authenticated` or `anon`: the service role, migrations, and SECURITY DEFINER functions such as `lite_recalc_entry`. Super admins pass too. ⚠ "Trusted" is `current_user`, **not** `auth.uid()` as in 151. An admin's adjustment calls `lite_recalc_entry`, a DEFINER function, which must still re-derive totals and ranks. That is why the trigger itself is SECURITY INVOKER (`:45-54, :78`). It also means **any future SECURITY DEFINER writer is trusted**, so it must derive what it writes and never take a value from its caller (`:50-51`). **(b) A member, own entry:** `entry_name`, `last_recap_seen_at`, `last_reveal_seen_duel`, `predictions_last_saved_at`, `has_submitted_predictions` (false → true only, `:147-153`) and `predictions_submitted_at` (`:82-84`). **(c) A pool admin, any entry in their pool:** all of those, plus `fee_paid`, `fee_paid_at`, `point_adjustment`, `adjustment_reason`, and unlock (`:85-88`). **(d) Totals, ranks, retire, lock and identity** are for trusted writers only (`:117-126, :155-160`). It is an allow-list, so a column added later is protected by default. **(e) The tiebreak time belongs to the server.** `predictions_submitted_at` is stamped `now()` the first time it is set and never moves after; only an admin unlock clears it (`:132-144`). It is coerced rather than refused, so no released app breaks. **(f) A member's insert starts clean** (`:99-114`). Every scoring, fee, lock, retire and marker column is reset, and `pool_id`/`user_id` are re-derived from the membership. The trigger is named to sort before `trg_fill_pool_entry_identity` (`:174`). **(g)** The member DELETE policy *"Users can delete own entries"* is **dropped** (`:182`), so leaving goes only through 056's soft-delete doors. *Was:* one PATCH let any member set their own `point_adjustment`, which `shadow_finalize_totals` folds into the total members see, or their own total, rank, fee, retirement or lock. A member could also insert a loaded entry claiming any pool, or hard-delete their own. A pool admin could rewrite any total outside the logged adjustment trail. The full pre-fix analysis (which readers were reachable and why) is this row as of `f8c7ac62` | 🔴 → ✅ | Was: **every non-archived pool**, any member, one call, and it reached the score. **Now closed on the RLS path.** **No evidence of past use** (fixing session, production; 152 header `:24-26`). All **164** entries with a non-zero adjustment match the `point_adjustments` log, which only pool admins can write. Every stored `scored_total_points` equals match + bonus + adjustment. No `predictions_submitted_at` is in the future. ⚠ That is "no evidence", not proof. The log check cannot see an admin who logged a self-serving adjustment, and until 151 anyone could become admin. **12 positive self-adjustments (+887 pts) in 4 pools were made by admins who are not the pool's creator.** They are plausibly real co-admins. They were **not reviewed, by Ryan's decision** (2026-10-02), which is recorded as a decision, not an open action | — | ✅ **Verified.** `scripts/verify-pool-entry-guard.sql` runs **17** scenarios (M1–M11, A1–A5, S1) in a block that always rolls back (read this pass). **Blocked:** a member's own points, total and rank, retire, fee, lock and un-submit, and a pool admin rewriting a total directly. **Allowed:** a member's rename, read markers and save; a pool admin's adjustment, fee and unlock; `lite_recalc_entry` after an adjustment (total = parts); the service role. A member's backdated submission time is kept unchanged. A resubmit after unlock with a 2020 device time is stamped with server time. A loaded insert claiming another pool lands clean in the member's own pool. A hard delete, and a write to someone else's entry, touch 0 rows. The subjects are chosen so the pool admin is **not** a super admin (`:7-13, :42-44, :53-55`), which is the trap R32's first run fell into. **17/17 on production, and the live `prosrc` is byte-identical to the file** (fixing session). **Checked in the tree this pass: every session-client writer stays inside its role's allow-list.** That covers every writer listed when R34 opened, plus `mobile/lib/useCeremonyMarkers.ts:145` (read markers), which that list missed. The writers that need more run on the admin client: scoring (`lib/scoring/recalculate.ts:70`), auto-submit (`lib/auto-submit.ts:30`), join (`app/api/pools/join/route.ts:15`), create (`app/api/pools/create/route.ts:68`) and the unlock route (`app/api/pools/[pool_id]/predictions/unlock/route.ts:56`). ⚠ That `create_pool_entry` and `save_predictions_batch` are SECURITY INVOKER (`:52-53`) is the fixing session's catalog read. `save_predictions_batch` is defined in no repo migration. **✅ The device-clock tiebreak is closed, with no app release.** `mobile/lib/usePredictions.ts:313-315` still sends `new Date()`, and the trigger replaces it with server time. One consequence, verified in the tree and intended: the web full-submit routes (`predictions/route.ts:544`, `bracket-picks/route.ts:250`) used to re-stamp the time on every submit. Now the first stamp holds, which is the rule `predictions/round/route.ts:195-196` already stated. ⚠ **What this does NOT close:** **(1) R35.** The RN app adds entries directly, skipping `create_pool_entry`'s deadline and max-entries checks (`:65-68`). **(2)** `lite_recalc_entry` and `snapshot_pool_ranks` are executable by any signed-in user (`:69-70`). Neither takes a value from its caller, so neither can tamper; at worst they cause extra writes. 🟢-class, not numbered. It was already written into `lite_recalc_entry`'s own function comment (`047_lite_recalc_entry_revoke_public.sql:94`: *"any authenticated user can re-rank any pool by id"*), and no item here carried it. **(3) The super-admin session-client defect, corrected this pass.** The `pool_members` half stands. Super-admin *transfer admin*, *change role* and *add member* (`app/api/admin/pools/[id]/actions/route.ts:141, :410, :605`; `app/api/admin/users/[id]/actions/route.ts:214, :506`) write through the session client. No super-admin UPDATE or INSERT policy exists on `pool_members`, so they **do nothing, silently** (151 `:57-61`). 🟡-class: operator tooling only. ⚠ **The `pool_entries` half was probably recorded wrong.** `044_archived_pools_read_only.sql:147` (and `:21-27`) says a super-admin `FOR ALL` policy, *"Super admins can manage entries"*, exists and was left in place on purpose. No repo migration creates it, which is why the earlier search missed it. If it is live, the seven super-admin `pool_entries` writes (`pools/[id]/actions/route.ts:522, :717, :764, :914, :946`; `users/[id]/actions/route.ts:286, :367`) have always landed, and 152 still lets them through. Not checked live. **(4) Not traced.** 152 still lets a member set `has_submitted_predictions`, and a pool admin set `point_adjustment`, on a **league** entry by direct PATCH. Those are the two columns the league containment says must never be set on a league entry (*Premier League 2026/27 → What was deliberately deferred*). 152 narrowed that door and did not widen it. What a set value does to a league entry was not checked | **Discharged by the fix.** **Decided 2026-10-02 (Ryan): the 12 non-creator self-adjustments (+887, 4 pools) are not reviewed.** ⚠ These production facts come from the fixing session: the version, 17/17, `prosrc`, the 164-entry ledger check and 12/+887/4. This pass read the migration, both verify scripts and the commit, and **did not re-query production** | Migrations **145**, **151**; **R32**; **R17** (the ledger check); **R12** (`retired_at`); **R35** |
| **R35** | **The RN app adds entries without the deadline and max-entries checks, and the deadline half needs no crafted call.** ⚠️ **New 2026-10-02**, from R34's fix (152 header `:65-68`), refined this pass. `mobile/lib/usePoolEntries.ts:176-178` inserts into `pool_entries` directly. That skips `create_pool_entry`, the RPC that refuses a passed deadline and a full allowance (`lib/migrations/005_create_pool_entry_rpc.sql:44-52`). The web goes through the RPC (`app/api/pools/[pool_id]/entries/route.ts:78`). **The RN screen gates the count but not the deadline** (`mobile/components/pool-detail/PredictionsTab.tsx:314`: `canAdd = entries.length < maxEntriesPerUser`, with no deadline term; verified). So *Add Entry* works after the deadline in the shipped app. Only the tier cap limits the count, and only in enforced pools (075). Since 152, a member-inserted entry starts with `predictions_locked = false` (152 `:105`). The `predictions` write policies check only `predictions_locked` and archive status (`041_pool_archive_policies.sql:70-95`) | 🟡 (provisional) | Any pool with a prediction deadline, any member, from the RN app. **Dormant now:** the World Cup closed on 16 Jul, and no deadline-shaped competition is known to be running (not checked in production). League pool settings force one entry per member (`mobile/components/pool-detail/SettingsTab.tsx:217`), so the count case there needs a direct insert. ⚠ **Not traced:** whether a post-deadline entry can then save picks for fixtures not yet kicked off. The RLS read suggests it can; the per-fixture kickoff trigger still blocks started ones. If it can, that is hindsight picking that reaches the leaderboard, which makes it silent wrong data: 🟠 at least | Tapping *Add Entry* in the RN app after the deadline, or a direct `pool_entries` insert beyond the allowance | **None applied, not scoped.** The fix could route RN's *Add Entry* through `create_pool_entry` as the web does, or enforce both checks in the database. Recorded, not chosen | **No call yet.** The fixing session called it *"product logic, not score integrity — separate item"*. It is levelled 🟡 rather than 🟢 here because the deadline half is reachable from the shipped UI. The level stays provisional until the trace above is done | **R34**; migrations **005**, **075**, **152**; *Mobile* |
| **R36** | ✅ **CLOSED ON PRODUCTION 2026-10-03: an email invite is claimed by its one-time link, never by its address.** *(Corrected 2026-10-04. Was "fixed in code 2026-10-02, `42579aca`, 22:22, not deployed".)* *Verified this pass:* the web half is on production since 2026-10-03 02:35Z (`dpl_6uSca5oE…`); `/api/crews` answers 401 and `/crew-invite` 200; `crew_invites.token_hash` and `notified_at` exist (155 and 156); the app's half (`AddPeopleSheet`, `PoolCrewLine`) is in the OTA from `406f644d` on both platforms. **Residual 1 is fixed**, before that deploy: `c79df712` keeps the token out of every URL, and the sign-up and log-in links carry only the page path (`lib/crews/inviteLink.ts:19-20`; the token moves to `localStorage`, `app/crew-invite/CrewInvite.tsx:71`). Residual 2 stands. **Decided by Ryan, 2026-10-02** (relayed by the building session; I did not see the call): the link, over turning on *Confirm email* product-wide or dropping no-account email invites for now. *The fix, verified in the tree:* a 32-byte token, stored only as a SHA-256 (`lib/crews/inviteToken.ts:13-20`), armed when the email is sent and only while the invite is open and still to an address (`lib/crews/notify.ts:346-359`). The link is `/crew-invite#<token>` (`:45`), a public page that answers nothing until a button is pressed. The claim is one conditional update that hands over, answers and clears the token (`lib/crews/store.ts:555-568`). It refuses the inviter and a removed member (`lib/crews/rules.ts:184`). Address matching (`claimEmailInvites`, `claimInvitesFor`) is removed with every caller (grep). *Building session, not re-checked:* migration **155** is applied to production (column, CHECK and unique index confirmed by query), and `scripts/verify-crews-store.ts` passed 48/48 live, 10 of them link checks. ~~⚠ **Residual 1, the token leaves the fragment on the sign-up path.** Signed out, the page's *Sign up* and *Log in* links carry the token URL-encoded in a `redirectTo` query (`app/crew-invite/CrewInvite.tsx:87, :103, :108`). So it does reach the server and a page that loads Google Tag Manager (`app/layout.tsx:117-118`), contrary to the design note. The exposure ends at the claim. Whether GTM records the query is unverified.~~ ✅ *Fixed in `c79df712`, before deploy (see above).* ⚠ **Residual 2:** an invite to an address that already has an account still goes to that account (`store.ts:428`), so whoever registered the address first gets the card. Plan §8b calls that platform-wide; no call from Ryan is recorded on it. *As found:* An email invite to a crew could go to whoever registered the address first. ⚠️ **New 2026-10-02**, found while recording Crews 8a. An invite to an address with no account waits in `crew_invites.invitee_email`. The first account that signs in with that address and a confirmed email claims it (`lib/crews/store.ts:484-512`, where `emailVerified` is `!!email_confirmed_at`, `lib/crews/http.ts:45`). The plan's guard is to claim *"only against a verified address. Otherwise someone could register the address first and land in the crew"* (`drafts/2026-10-02_crews_plan.md:291-292`). **That guard is only as good as `email_confirmed_at`.** Supabase's docs: with *Confirm email* disabled, sign-up *"implicitly confirms the user's email in the database"*. Both sign-up flows go straight into the signed-in app, with no *check your email* step (`app/signup/SignupForm.tsx:127`; `mobile/lib/auth.tsx:109-122`). That points to confirmation being **off** in production. ~~**Not verified:** the auth setting can't be read from here.~~ ✅ **Confirmed 2026-10-02, late night: *Confirm email* is off.** *From the building session's read-only query on production `auth.users` (provider `email`), not re-queried by me:* 4,825 accounts, 0 with `email_confirmed_at` null, 4,820 confirmed within 5 seconds of `created_at` and 5 later. All 16 sign-ups in the last 60 days were confirmed within 5 seconds. Plan §8b records the same (`16e9637c`). The unit test proves the flag is respected (`lib/crews/__tests__/store.test.ts:228-230`). The flag does not mean what the guard assumes, and `scripts/verify-crews-store.ts` does not exercise claiming at all. **The notices switch does not contain this.** A claim reads only the account's address and `email_confirmed_at` (`lib/crews/store.ts:484-488`). It never checks whether an invite email went out. So with the API live and `crew_notices_enabled` off, the address's owner gets no email, and someone else can still claim the invite | 🟡 → ✅ (on production since 2026-10-03; was 🟡, provisional, then confirmed, then fixed in code) | *Was:* any email invite to an address with no account. The claimant joins the crew with one tap on *Join*. They then see its members, all-time table and past seasons, and get a saved spot in its future pools. The real owner later finds the address taken. **Likelihood is low:** the claimant must know both the address and that an invite is waiting. ~~**Dormant now:** no invite can be created until the API deploys.~~ *(The API deployed 2026-10-03 with the fix in it, so the hole was never live.)* *Level unchanged on confirmation: what changed is certainty, not reach or likelihood* | The API deploys, a captain invites an address with no account, and someone else signs up with that address first | ✅ **Applied, direction (b), `42579aca`, on production since 2026-10-03 02:35Z.** It shipped with the API, and the hole was never live. ✅ **The unsent-invite catch-up is built too** (`f105488b`, migration 156 applied per the building session). An invite made while the switch is off is now sent, and its link armed, on the next cron run. *As recorded before the decision:* Two directions, recorded and not chosen. **(a)** Turn on *Confirm email*. That is product-wide, and both sign-up flows would need a *check your email* state they don't have. **(b)** Stop treating `email_confirmed_at` as proof for crew claims, for example by claiming only through the invite email's own link. ⚠ **Uncommitted at 22:08, and outside this record:** `lib/migrations/155_an_invite_is_claimed_by_its_link.sql` and new claim and link routes build **(b)**. 155's header says *"Ryan's call, 2026-10-02 (R36)"*, and an uncommitted edit to plan §5 says *"Ryan chose this over turning on confirmation"*. Whether 155 is applied to production is **unverified** *(2026-10-04: its column `token_hash` exists in production, read via PostgREST; the CHECK and index were not re-read)* | ✅ **Decided by Ryan, 2026-10-02: the one-time link** (relayed by the building session at 22:22, and recorded in plan §5 and §8b, `d89a3181`). That settles the late-night conflict. Residual 2 has no call of its own. **The changed invite-email sentence was approved by Ryan, 2026-10-02** (relayed; plan §8b, `be58ed1e`) |  *Crews* (Multi-sport); plan §5 *Direct adds* |
| **R37** | ✅ **Main case CLOSED 2026-10-04: the create route is deployed. 🟠 → 🟡, re-scoped to the residual the deploy made live: a late Showdown creation is moved a week, and nothing says so at creation.** ~~Until `fdc1ba73` is pushed, a Showdown pool created in the 23 hours before its start week's first kickoff gets no duel in that week at all.~~ *Closed, verified this pass:* `origin/master` is `11ae5f9a` (`git ls-remote`), which contains `fdc1ba73`. Vercel production `dpl_GNdVmRRjNuWLiwKJUrBMfPc3aB7R` is READY at sha `11ae5f9a`, aliased to sportpool.io, with `aliasError` null (Vercel API). The deployed route resolves every Showdown start through `league_showdown_first_matchweek_for` (`app/api/pools/create/route.ts:302-337`), so a week whose draw has passed rolls to the next one, and the pool gets a duel in its first week. The no-duel case never bit: 164 and the deploy both landed on 2026-10-04, and the first draw window after 164 opens Fri 9 Oct 11:30 UTC. The route's Showdown path is **unexercised** in production until someone creates a Showdown pool inside a window. *The residual:* the wizard still offers, and defaults to, the open week after its draw has passed (`lib/league/startMatchweek.ts:122-124`), and the route stores the next week instead. The create response returns no start week (`app/api/pools/create/route.ts:583-588`), so neither wizard can say so. Afterwards, Pool Info does state the true start: *"This pool plays from matchweek N"* (`app/pools/[pool_id]/PoolInfoTab.tsx:278-280`, `mobile/components/pool-detail/PoolInfoTab.tsx:318-319`). That corrects my earlier *"I found nothing that tells them"* | 🟡 | Every Showdown pool created inside a window with the default week. That is 3 Showdown pools in six weeks, 1 of them real, so it is rare. The pool loses the week the admin chose, for picks and duels alike. No entered pick, score or rank is wrong | Creating a Showdown pool between the open week's first kickoff − 24h and its lock. It recurs every matchweek. **Next: Fri 9 Oct 11:30 UTC → Sat 10 Oct 10:30 UTC** (matchweek 6) | **Main case: applied and deployed. Residual: none applied.** Its fix is item (b) under *Showdown, end to end → 2026-10-04*, the wizard showing each week's draw time. That is still ⛔ blocked: another session has uncommitted edits to `components/pools/CreatePoolModal.tsx` and `mobile/app/create-pool.tsx` (`git status`, 2026-10-04) | ✅ **The push: approved by Ryan, 2026-10-04** (relayed to me). The residual needs no new call, because it is wizard work already owed. *Why I kept the row rather than closing it and leaving the residual in (b) alone:* it is live, it is silent, and it recurs every week, and its only fix is blocked on someone else's uncommitted work. A blocked backlog row is the weakest place to keep a live behaviour. *Why not 🟠:* nothing is destroyed or mis-scored, nothing has been entered yet, and Pool Info shows the true start | *Showdown, end to end → 2026-10-04*; *Decision 15 → Amended 2026-10-04* |
| **R38** | ✅ **Fixed and live on the web, and in Pool Info on both surfaces (2026-10-04). Still live in the app's own copy until an OTA ships.** ~~The copy Showdown members read describes a draw and a hold that no longer exist, and a guard test pins the wrong sentence in place.~~ `11ae5f9a` uses Ryan's disclosure sentence verbatim (*Decision 15 → Amended 2026-10-04*), with *"a day"* for the hold. Ryan approved the push that carried it (relayed). *Live now, in the deployment named under R37 (read this pass on `origin/master`):* `lib/leagueModeInfo.ts:145-151` and `:166`; `app/pools/[pool_id]/LeagueScoringRulesTab.tsx:197-202`; the Duel-tab empty state (`app/pools/[pool_id]/DuelsTab.tsx:1026-1027`); and the web wizard's mode card (`components/pools/CreatePoolModal.tsx:56`), which had also still said 3/1/0 and a published fixture list. The app's Pool Info is fixed too, because it renders the copy the league API serves (`app/api/pools/[pool_id]/league/route.ts:323-324` → `mobile/components/pool-detail/PoolInfoTab.tsx:133`, `:231`). *Fixed in code, not on phones:* `mobile/components/pool-detail/LeaguePickemScoring.tsx:180-182`, `mobile/components/pool-detail/ShowdownDuelHeader.tsx:1039`, `mobile/components/pool-detail/SettingsTab.tsx:1469` and `mobile/lib/createPool.ts:328`. These are bundled. The newest production OTA is the sign-out update, published about three hours before `11ae5f9a` was committed (`eas update:list`), so none of them is on a phone. On `origin/master` the old phrases now survive only in comments and migrations (grep). The guard (`lib/__tests__/leagueModeCopy.guard.test.ts:136-159`) now requires Ryan's sentence and forbids *"drawn when the pool is created"*, *"drawn up front"* and *"two days"*. It passes 11 of 11 (run this pass, on the working tree) | 🟡 | Narrowed to Showdown members who read the rules **in the app**: Scoring rules, the duel header, the admin rules card, and the app's create-mode card. That is 1 real pool of 3 members, plus 2 seeded pools. How many of the 3 use the app is unknown. No score, rank or duel result is affected | Live on phones until an OTA carries `11ae5f9a`'s mobile files | **Web and Pool Info: applied and deployed. App: built, not published.** ⚠ **Do not publish from this checkout as it stands.** `eas update` bundles the working tree, and another session has uncommitted edits under `mobile/` (`app/create-pool.tsx`, `lib/createPool.ts`, `components/CompetitionRail.tsx`, `app/(tabs)/profile.tsx`). An OTA now would put that unfinished work on phones. Publish from a clean tree at `11ae5f9a` or later, one platform at a time | ⏳ **NEEDS RYAN: the OTA.** It is a deploy-type call, so it is not counted, by precedent. The copy itself is settled, because it is his sentence. *Level:* still 🟡, for R13's reason: it misstates *when*, never a number. It closes when the OTA is live on both platforms | *Showdown, end to end → 2026-10-04*; *Decision 15* |

**Why R13 is 🟠 and not 🔴.** It meets the 🔴 wording — it is live and it is misleading users right
now. It is held at 🟠 because the wrongness is confined to a **displayed gamification level**: no
score, rank, points total or record is affected, and nothing is destroyed. Putting it beside "six
pools of predictions are gone" and "an EPL pool scores zero" would dilute what 🔴 means in this
register. That is my judgement, stated so it can be overruled — if the displayed level is considered
part of the product's result surface, it is a 🔴. **Ryan reviewed and did not overrule it
(2026-07-26): 🟠 stands.**

**R14 and R15, on being fixed rather than closed.** Both were raised here on 2026-07-26, verified
against the code by Ryan rather than taken on trust, and fixed the same day. They **stay on the
register**, because nothing is deployed: a defect fixed in an uncommitted working copy is not a
defect that production no longer has. R15 is annotated 🟠 → 🟢 and closes on deploy *(✅ closed
2026-10-04: deployed by 2026-07-31)*; R14 changes
*kind* rather than closing — the code now fails safe, so what remains is a **release-ordering
constraint**, and constraints are not fixed by commits.
⚠️ **R14's ordering has probably been discharged by the R13 release** (026 applied → deploy → reseed →
parity clean), but the 2026-07-30 audit did **not** check whether the reseed actually ran or whether
any level-up push burst fired. Left open and marked unverified rather than closed on inference.

**R17, R4 and R13, on being closed rather than fixed-in-code.** Three rows are marked ✅ **CLOSED
2026-07-30** and keep their history in place. The bar for that mark is deliberately higher than for
R14/R15: **the fix is in production and the closing evidence is a query against production**, not a
commit and not a passing test. The rows stay in the register — a closed risk is part of the record of
how this system fails, and R4 in particular is only readable as a near-miss if the original entry is
still visible next to the correction. **Accepted risks (R6) also stay, marked accepted; they are a
different thing from closed.**

**Two registration mechanisms; the register had only audited one.** R19 exists because *"it isn't in
`vercel.json`"* was treated as *"it isn't scheduled"*. This codebase schedules through **`pg_cron` as
well** — jobids 15, 19, 20 and 21 all live there and none of them appear in `vercel.json`. **Any future
claim in this document that a job is unregistered has to name both mechanisms and check both.** That
generalisation is the more durable half of R19; the cron itself is a ruling away from settled.

### The destruction class — four doors to one purge (R1 · R12)

> ✅ **THREE OF THE FOUR DOORS ARE CLOSED, verified in code 2026-09-02.** This section is kept in
> full because it is the record of how the product failed, and because **door 3 is still open**.
>
> | Door | Then | Now |
> |---|---|---|
> | **1. Self-leave** | hard delete → 21-table cascade | ✅ `retired_at` soft delete (056/057, `lib/entries/retire.ts`) |
> | **2. Admin removes a member** | same cascade | ✅ same path |
> | **3. Account deletion** | cascade from `users` | 🔴 **STILL OPEN, and worse than described** — the route destroys everything at `:36–85` and only checks pool ownership at `:94`. See **R22** |
> | **4. Stop participating** | deleted `pool_entries` directly | ✅ retires the entry |
>
> ⚠ **Two things the closure does not cover.** The **"12 cascade children"** comments at
> `stop-participating/route.ts:15` and `:52` were already 43% low when this was written and the
> number is still not corrected. And `lib/scoring/recalculate.ts` / `lib/auto-submit.ts` contain
> **zero** `retired_at` references, so the World Cup engine still scores and auto-submits a retired
> entry — 057 stops the *league* engine only.

Recorded 2026-07-26. **Provenance matters here and is marked per line:** the schema facts were verified
against the production schema (`pg_constraint`) by Ryan's side and **cannot be re-verified from this
repo**; the route facts below I read in the code myself on 2026-07-26.

**The cascade chain** *(prod schema — inherited, not re-verified here)*: `pool_members` → `pool_entries`
via `pool_entries_member_id_fkey ... ON DELETE CASCADE`. From `pool_entries`, **21 tables** cascade:
`predictions`, `group_predictions`, `special_predictions`, `bracket_picker_knockout_picks`,
`bracket_picker_group_rankings`, `bracket_picker_third_place_rankings`, `entry_round_submissions`,
`match_scores`, `bonus_scores`, `player_scores`, `point_adjustments`, `badge_unlocks`,
`entry_xp_state`, plus **8 `shadow_*` tables**.

| Door | Path | What the application code does | Verified |
|---|---|---|---|
| **1. Self-leave** | `app/api/pools/[pool_id]/leave/route.ts:80-82` | Deletes the `pool_members` row and **nothing else** — the file's only `.delete()`. All destruction is the DB cascade | ✅ read in code 2026-07-26 |
| **2. Admin removes a member** | Direct delete on `pool_members` | Same cascade | Inherited — I did **not** locate the call site in this pass; no file:line asserted |
| **3. Account deletion** | `pool_members_user_id_fkey ... ON DELETE CASCADE` from `users` | Purges that person's entries in **every** pool | Inherited (prod schema) |
| **4. Stop participating** | `app/api/pools/[pool_id]/stop-participating/route.ts:59` | Deletes the caller's `pool_entries` directly; membership row is preserved. Same 21-table cascade | ✅ read in code 2026-07-26 |

**The cascade is known, but undercounted in the code's own documentation.** The comment at
`stop-participating/route.ts:15` reads *"pool_entries has 12 cascade children"* — and the same "12"
is repeated at `:52`. It is now **21**; the `shadow_*` tables were added later and neither comment was
updated. Whoever reasons about blast radius from that comment will be reasoning from a number that is
**43% low**.

**Why this reads worse than R1 in one specific way:** R1 is an admin destroying *other people's* data
and we know it has happened six times. R12 fires on ordinary actions — leaving a pool is a shipped,
member-facing feature — and **nobody has ever counted it**. The absence of an incident count is not
an absence of incidents.

*(Level note: R12 is set 🔴 because the mechanism is live, irreversible, reachable by any user, and
erases a record designed to be permanent. There is an argument that door 1 is consented — the user
did choose to leave — which would pull it down. That argument turns on the open question in Gate A2
and is Ryan's to settle, not mine.)*

### ⚠️ Unverifiable without prod access

Everything above is verified against **code, migrations and git history** unless listed here. These
claims depend on production state and are carried on the authority of the drafts/runbooks that
recorded them — **treat them as unverified, not as done**:

- Whether the survey fixes are actually **deployed** on Vercel (they are on `origin/master`; that is not the same thing) — R8.
- ~~All `sync_settings` flag values~~ — ✅ **resolved 2026-07-26, re-read 2026-07-30:** `prod_scoring_enabled = true` (unchanged), but `shadow_read_enabled_pools` is **no longer `[]`** — it is an explicit list of ~623 pool IDs, so **both engines compute and shadow is what members read**. `sweep_time_box_enabled` still has **no row at all** (V3). `analytics_read_from_columns` **now exists as a `sync_settings` row, set `false`** — the "exists only in `drafts/`" line elsewhere in this document is stale and is corrected under *Known drift*. `analytics_sweep_enabled = true` (**R19**).
- ~~pg_cron job health, including the shadow **parity alarm** (jobid 21) and the **reconcilers (19/20)**~~ — ✅ **fully resolved 2026-07-30.** All three `active` and all succeeding: **19** shadow-reconcile `* * * * *`, 2,880 runs/48 h, last 2026-07-30 01:13 · **20** shadow-reconcile-adjustments `*/2 * * * *`, 1,440 runs/48 h, last 01:12 · **21** shadow-parity-alarm `*/15 * * * *`, 192 runs/48 h, last 01:00. ⚠️ **The same query found a fourth job nobody had audited — jobid 15 `analytics-sweep`, active, 2,880 runs/48 h. See R19.**
- **The six ⬜ analysis claims A1–A6** in *System design* — realtime's share of DB time, pool payload size (3.8 MB vs 12 MB, unreconciled), `max_connections = 60`, whether the admin recalculate button can succeed, whether ingest failures are recorded as healthy, and the count of unbounded `.in()` reads. None are measured; A3 in particular contradicts the recorded XL→Medium downgrade and must be confirmed before any capacity planning.
- ~~Whether **migration 024** was applied~~ — ✅ **resolved 2026-07-30: it is NOT applied.** Confirmed from the constraints themselves, not from a header: `tournaments_tournament_type_check` = `('world_cup','euros','copa_america')`, `matches_stage_check` has no `regular_season`. **Those constraints, not the repo, are what hold R2's door shut** — 024 and the importer have been on `origin/master` since `b80395e`.
- The **RLS policy bodies** behind the delete asymmetry, and the FK cascade definitions behind mobile's `pools` delete — both taken from `drafts/2026-07-21_delete_pool_data_loss.md`, not re-introspected — R1.
- The count **6 destroyed**, the audience sizes **477 / 3,652**, and the **~243k pts / 155 entries** inflation measurement — all prod queries from their source drafts. ⚠️ **"458 exposed" is now two numbers**: 458 (the draft) and **535** (2026-07-30, distinct `pool_id` with a `role='admin'` row). The methods differ and the draft's rule was never recorded — **needs reconciliation; do not overwrite one with the other** — R1.
- ~~Presence of `badge_unlocks` (+ its backfill) and the `trg_enforce_prediction_before_kickoff` trigger~~ — ✅ **resolved 2026-07-30:** `badge_unlocks` holds **18,580 rows** and `trg_enforce_prediction_before_kickoff` is present.
- ~~Whether the ledger reconciles (**R17**)~~ — ✅ **resolved 2026-07-30: 0 mismatched of 4,981 entries.** Re-runnable, and nothing re-runs it.
- **The whole 2026-07-26 performance baseline.** `pg_stat_statements` on `ujthamlehjyubbzxbnes`: 337.5 total DB-hours, `SELECT predictions.*` at 111.3h / **33.0%** / 30.0M calls, realtime WAL decoding 80.9h / 24.0%, `row_to_json(pool_members)` 34.5h / 10.2% at 404–450ms mean, `match_scores` 31.0h / 9.2% — top four = 76.4%. Counter reset date unknown, so these are cumulative-since-unknown, not a rate. Source: `drafts/2026-07-26_performance_optimization_audit.md`.
- **The pool-size distribution the caching strategy rests on** — 623 pools, 4,809 memberships, **median 1 member**, mean 7.7, 70% ≤5, four pools ≥100, max 192; 288,029 predictions across 4,985 entries; 3,184 users in 30d. Every CDN and cache conclusion follows from this table, so if it is wrong the strategy is wrong. ✅ **Re-counted 2026-07-30 and materially unchanged** — 623 pools (identical), **4,805** memberships, **4,981** entries, **287,789** predictions. The drift is fractions of a percent and changes no conclusion; the shape claims (median, mean, concentration) were not re-measured.
- **The payload measurements** — largest pool 5,420 kB → 3,854 kB after column narrowing (29%), and therefore still over Vercel Runtime Cache's 2 MB item limit — R13/§*Performance & caching*.
- **The parity result and the XP movement** — 187/331 entries mismatched, 5/5 mode split, and 1,048 entries moving (817 up / 231 down) on the corrected formula. All from `npx tsx scripts/verify-analytics-parity.ts` and the reseed dry run against prod; re-runnable, but not from code — **R13**, **R14**.
- **The claim that the scoped conduct read returns identical data** (206 = 206 rows across three query shapes) — verified against prod by Ryan's side on 2026-07-26, not re-verifiable here — **R16**.
- **R12's blast radius — still no count, as of 2026-07-30.** How many entries have already been purged by leave / removal / account deletion / stop-participating remains **unknown and unmeasured**. What the 2026-07-30 pass could get: `pool_membership_events` = **293 rows total**, **0 orphan predictions**, **0 entries without a member row**. ⚠️ **Read that correctly** — zero orphans is not "it hasn't happened", it is "the cascade leaves nothing behind", which is the same fact that makes the loss unrecoverable and the count unreconstructable. A real number needs event-typed history the product does not keep. The 21-table cascade itself is prod-schema-verified by Ryan's side, **not** re-verifiable from this repo — only the two route files are.

- **R32's production facts (added 2026-10-02).** These come from the fixing session: the pre-fix
  proof (a real player became admin, rolled back), the `schema_migrations` version 20261002214554, the
  8/8 verify run, the byte-identical `prosrc`, and the *70 non-creator admin rows across 48 pools*. The
  migration, the verify script and the commit were read in the tree. Production was not re-queried.
- **R34's catalog facts (added 2026-10-02).** The per-column UPDATE grant list on `pool_entries`, the
  claim that only two INSERT triggers exist, and whether any super-admin policy exists on
  `pool_members` or `pool_entries` all come from the live catalog. The repo agrees as far as it can
  see: the policy has no `WITH CHECK` (044), 122 and 136 recorded a table-wide grant, and no migration
  file adds an UPDATE trigger. ~~or a super-admin policy~~ ⚠ **Corrected that night:** no migration
  file *creates* a super-admin policy on `pool_entries`, but 044 records that one exists (*"Super
  admins can manage entries"*, `FOR ALL`, `044…sql:147`). It was made outside the migration set, and
  whether it is live today is unverified. Two things **that changed R34's real reach** were also prod
  state: which pools are on `shadow_read_enabled_pools` today, and when a finished pool's
  `shadow_finalize_totals` next runs.
- **R34's closing facts (added 2026-10-02, at closure).** These come from the fixing session: the
  `schema_migrations` version 20261002231437, the 17/17 verify run, the byte-identical `prosrc`, the
  ledger check (164 adjustments match the log; every stored total equals its parts; no future-dated
  submission), the 12 self-adjustments (+887, 4 pools), that `create_pool_entry` and
  `save_predictions_batch` are SECURITY INVOKER, and R32's 8/8 re-run on pool `cc9692e3…`. The
  migration, both verify scripts and commit `bd7a7bb5` were read in the tree. Production was not
  re-queried.

**Anything not on this list, and not marked unverified inline, was read in the code on 2026-07-26 or
re-verified against prod/code on 2026-07-30.**

### Known drift, found 2026-07-26, not yet actioned

Recorded so it isn't re-discovered. None of it is a risk; it is the document being wrong about
status, in both directions. Awaiting Ryan's call on what to do with each:

- **Two items are better than written.** *Members' / all predictions after lock* is **shipped**, not "PARTIAL — admin-gated" (`lib/predictions/revealGate.ts` + gated API route + web page + mobile `viewAs=member`, commits `7d14a26` → `f97ca61`). And the *Enhanced super-admin stats* item is accurate — verified.
- **A whole project is missing:** pool status → `lifecycle` + `accepting_members` (migrations 025 + 025b, both recorded prod-applied, plus `3d95e5c` / `3a5fa5e` / `10d555c`) has no item here. It is also what created **R10**.
- **Work sitting in `drafts/` with no item:** `2026-07-25_entry_fee_collection_assessment.md` (a legal/feasibility assessment ending in a recommendation Ryan hasn't ruled on). ✅ *Resolved 2026-07-26 for the caching drafts* — `2026-07-19_caching_infrastructure_plan.md` and the three new `2026-07-26_*` drafts now roll up into *⚡ Performance & caching*.
- **Smaller staleness:** ✅ *Recurring each knockout round* said "SF/Final upcoming" **fourteen days after the final** — **fixed 2026-07-30**, the section now reads as closed for WC 2026 and recurring for the next knockout competition. ⚠️ `analytics_read_from_columns` — **this line is itself now stale**: the flag **exists in prod as a `sync_settings` row set `false`** (2026-07-30), it is not drafts-only. It still appears zero times in application code, so the M4 note's *substance* holds (nothing reads the flag), but the provenance claim behind it does not. Auto round-opening has no code at all (feeds **R5**).

**Found in the 2026-07-26 performance session — three claims the code contradicted. All three raised,
confirmed against the code by Ryan, and closed the same day:**

- ✅ **Migration 026's `current_level` semantics — answered, comment rewritten.** The migration said `current_level` was *"the level implied by current total_xp"* while `lib/analytics/entryAnalytics.ts:236` wrote the **already-ratcheted** level into it. **Ryan's answer 2026-07-26: floored, deliberately.** The comment now states it: `total_xp` honest and may fall · `current_level` **the level to DISPLAY, already ratcheted**, so the simple readers that select it raw (`app/pools/page.tsx:95`, `app/dashboard/page.tsx:188`) get the floor for free and can never show a demotion · `highest_level_reached` the high-water mark producing that floor, equal by construction today, kept separate because the surfaces that recompute level **live** never read `current_level` and need a stored mark to floor against · the raw unfloored level is never stored — always recoverable as `computeLevel(total_xp)`. **Recorded as settled, not open.**
- ✅ **`entryAnalytics.ts` not converted to the split it motivated — fixed.** Hoisted to `computeCrowdConsensus` once above the loop (`lib/analytics/entryAnalytics.ts:201`) + `applyCrowdOverlay` per entry (`:223`), matching the other three call sites. The file header, which claimed the hoist while the code did the opposite, is corrected, and its STATUS changed from *"DRAFT, not imported by any live code path"* to *"LIVE, ON THE SCORING PATH"*. That second half matters more than the first: the stale STATUS is **why** the O(n²) was tolerable to add. See **R15**.
- ✅ **"Shadow has been the sole scorer since the 2026-07-19 cutover" — corrected in the draft.** `drafts/2026-07-26_performance_optimization_audit.md:73-77` now carries an explicit correction note: the read cutover was **rolled back on 2026-07-20** (`prod_scoring_enabled = true`), and `lib/scoring/shadowBrackets.ts` is a bracket **materialiser** whose own header says it never runs on the live per-goal scoring path. The conduct fix stands on its own merits; the severity framing did not. Which engine is scoring is still a live flag value and unverified here (**Gate B**).

**Two remaining unfixed-in-code lines, both of which only close on a release, not a commit:** the
deploy ordering (**R14** — the code now fails safe, the ordering constraint stands) and ~~the fact
that none of it is applied or deployed~~ — ⚠️ **superseded 2026-07-30:** most of it *is* applied
(026/038, the backfill, the shadow read widening) and steps 2/3/7 are on `origin/master`. What is
**not** landed is **R16** (`advance-teams`) and the scripts, which is the half that gates league
ingestion.

**Found in the 2026-07-30 audit — drift in the *other* direction, and the more dangerous kind:**

- ⚠️ **R2's mitigation said the safety catch was something that had already gone.** *"Migration 024
  staying uncommitted is the only thing holding the door shut"* — 024, `importLeagueSeason.ts` and
  `import-league-season.ts` are all **tracked on `origin/master`** (`b80395e`). The door is held by
  the **prod CHECK constraints**, which nobody had checked. A false mitigation is worse than a missing
  one: it reads as a reason to relax. Corrected in the register and in delivery step **3d**.
- ⚠️ **Delivery step 3a points at the wrong codebase.** It says the `regular_season` path lands in
  `lib/scoring/core.ts`. **Shadow is the read source for all 623 pools**, so the fix has to land in the
  **shadow SQL**, and — while `prod_scoring_enabled = true` — in **both engines**. Corrected in place.
- ⚠️ **The analytics-sweep cron was believed unregistered on the strength of one registration
  mechanism.** See **R19** and the note under the register.

---

---

## 📱 The RN league build — how far away, and what must not be repeated

> **Added 2026-09-02** on Ryan's instruction: *how far are we from starting the RN build to match the
> features we have built on the web, and have we avoided the World Cup's mistakes?* Both halves are
> answered from the code, not from the plans. **Nothing here is a decision.**

### The short answer

**The distance is not screens. It is a read API that does not exist.**

> ⚠️ **UPDATED 2026-09-02 — the paragraph below is superseded in one respect and still true in the
> rest.** *"Mobile today has zero league code"* **is no longer true.** Mobile now renders a league
> season in the Results tab, on the Home cards and on match detail, and Ryan has confirmed it on his
> device in the Expo dev app. What is still true is the framing: it was fixed by **building the read
> API**, not by building screens. See *What landed on 2026-09-02* immediately below.

Mobile today has ~~**zero** league code — one comment in `mobile/app/create-pool.tsx:148` explaining
why league competitions are hidden from the picker, and nothing else.~~ But porting the web screens is
not the work, because **the way mobile reads data cannot reach league data at all**, and no amount of
UI closes that. Until that is fixed, "start the RN build" means "start building something that
renders zeroes."

### ✅ What landed on 2026-09-02 — the phone can read the football

> Verified against the tree, the test suite and production by this pass. Ryan confirmed it rendering
> on his device in the Expo dev app. **This is a READ surface. Nothing on it is a picking control.**

**One cause, three confident blanks, none of which raised an error.** All three mobile match surfaces
read the `matches` table, and a league fixture is not in it and never will be:

| Surface | What it did | Why it was silent |
|---|---|---|
| **Results** | **"No Matches"** while holding a full 380-fixture season | Read `matches` by `tournament_id`. A league pool *has* one (054b) but nothing league-side ever writes rows there. Separately `roundSections` filtered a hard-coded ladder of **seven World Cup stages**, so `regular_season` fell through all of them. An empty array is a valid answer |
| **Home** | No live card, no next kickoff, **"0 matches today"** on a ten-game Saturday | Read `matches` for live + scheduled **unfiltered by tournament** — which was also a latent cross-competition leak in the other direction |
| **A tap** | **"Match not found"** | Read `matches` by id. `fixture_id` and `match_id` are both `uuid`, so it was a clean, well-formed query returning nothing |

**The fix — `GET /api/users/[user_id]/fixtures`.** Built on `getLeagueSeasonCached` (no new cache,
no new invalidation path) and shaped by the existing `fixtureToMatch`. It returns every fixture of
every season the member has an **active** pool in; the phone merges that with its existing World Cup
`matches` read.

⚠ **It exists for the SHAPING, not for RLS — and that distinction matters.** Unlike migration 050's
four **deny-all** engine tables, the four **calendar** tables are world-readable
(`lib/migrations/050_l1_league_schema.sql:383-386`, verified), so the phone *could* read them
directly. But the club fields are **positional** — name → `country_name`, abbreviation →
`country_code`, crest → `flag_url` — and a mis-mapped key renders **"TBD" with no crest rather than
throwing**. A hand-kept second copy of that mapping in `mobile/` is the drift the route avoids, and
`mobile/` is a separate npm project that cannot import the first copy.

**And it fixed the web at the same time.** `status_detail` and `original_kickoff_at` have been on
`league_fixtures` since migration **050** and were hard-coded `null` in `fixtureToMatch`.
`lib/matchStatus.ts:47` `getMatchStatusBadge` keys on exactly those two, so **a postponed league
fixture rendered its kickoff time as though the game were on — on the web as well as the phone.**
Now read and carried (`lib/league/read.ts:104-105`, `:225-229`).

**Two structural firsts worth recording:**

- **`mobile/` has tests.** The pure list logic moved into `mobile/lib/resultsSections.ts` and
  `mobile/lib/homeMatches.ts` — **no React Native imports**, so the root vitest can reach them — and
  `mobile/**/__tests__/**` is now in `vitest.config.ts:37`. **26 tests** (17 + 9), six of them World
  Cup regression guards. ⚠ **This contradicts any note saying mobile has no test runner.** It also
  makes the module boundary load-bearing: a `react-native` import in either file breaks the build
  script that imports them, which is the intended alarm.
- **The Results screen is a plain `ScrollView` and does not virtualise.** 64 World Cup matches was
  fine; a season is **380** and two leagues are **760**, all mounted at once. The list is now
  windowed **in rows** (not sections — date mode makes ~180 tiny sections, matchweek mode 38 large
  ones, out of the same fixtures) and grown **outward from the live/next section**, because the
  first 120 rows of a season is August while tonight's game is off the bottom. `ROW_BUDGET = 120`
  (`mobile/lib/resultsSections.ts:143`), chosen so a World Cup list still renders **whole** — 64 <
  120, asserted rather than assumed.

⚠ **`loading` in the matches provider must stay the World Cup read only.** The splash gate
(`mobile/app/_layout.tsx:356`) waits on it, so folding the league fetch in would put a network call
on cold start. League loading and its error are separate fields
(`mobile/lib/TournamentMatchesProvider.tsx`), and the Results screen reads both — without that a
league member sees "No Matches" for the length of the fetch, and a failed fetch is indistinguishable
from a season with no football in it.

**Verification — what is and is not claimed:**

- ✅ **1,244 tests across 92 files pass** (re-run by this pass, 4.53 s, 6 skipped).
- ✅ `scripts/verify-rn-fixtures.ts` **re-run against production by this pass**: all checks pass for
  **five** leagues — Premier League, La Liga, Serie A (380 fixtures / 20 clubs), Bundesliga, Ligue 1
  (306 / 18). Every fixture carries a matchweek, every club is named and crested, sections read
  "Matchweek 1" … "Matchweek 38", 120–126 of 380 rows mount. It runs the phone's **own** list logic
  (`roundSections`, `homeMatchesFrom`, imported straight out of `mobile/`) over the real season.
- ⚠ **Mobile `tsc` is NOT clean, and the commit messages' account of it is wrong.** Four errors
  remain — `mobile/app/pool/[id]/banter.tsx:1140` (×2) and
  `mobile/components/pool-detail/BanterSheet.tsx:933, :1292`, all `react-native-gifted-chat` prop
  mismatches. Both files were last touched **2026-07-06**, so they are genuinely pre-existing and
  untouched by this work — but the claimed *"pre-existing `_layout.tsx:158` tuple error"* **does not
  reproduce**. Nothing turns on it; recorded because the programme's rule is that an unverified
  claim is not rounded up.
- ⬜ **No formal device QA.** Ryan saw it render. That is one device, one build, one look.
- ~~⛔ **Not deployed, and it is on a third branch.**~~ ✅ *Corrected 2026-10-04: merged at `8c42d1d`,
  on production since 2026-09-11 (`dpl_BJoPWXP6…`), and in every runtime-1.2.0 OTA from 2026-09-28.
  `origin/tester-gate/allowlist-in-the-app` now exists too. What follows is the 2026-09-02 record.* All
  of it is local on `tester-gate/allowlist-in-the-app`, **unpushed** — no remote ref contains it. That branch is
  **259 commits ahead of `origin/master`**, against `Development`'s 225, so it is *further* from
  production than the gap **R21** describes (**Gate M0**).

**Still open on this surface, stated plainly:**

- **Picking on a phone is not built** for any of the four league modes — *Decision 14*, Ryan's call.
- **League pushes still dead-end.** `lib/league/notify.ts` sends `data: { poolId, tab }`;
  `mobile/lib/usePushNotificationHandlers.ts:47` switches on `data.type`, so `routeFor` returns
  `null` and the tap goes nowhere. ⚠ Its one existing branch reads `data.pool_id` — a second
  mismatch with what `notify.ts` sends. Untouched by this work.
- **Match detail shows no predictions for a league fixture** — a stated v1 boundary. League picks are
  pool-scoped and a match opened from a *global* list has no pool in hand, so the alternative is one
  contract call per pool per tap, which is the fetch-per-goal pattern the read-path review exists to
  stop. The empty state uses the pool's own wording rather than *"Join a pool and make your
  prediction"*, which would tell a member who **is** in a pool and **has** predicted that they have
  not — the same class of confident wrong statement as the blank Results tab.

### Why mobile cannot read league data (R24)

Three facts, each verified in the tree on 2026-09-02:

1. **Mobile is direct-to-PostgREST.** ~110 `.from()` table reads across `mobile/lib`, `mobile/app`
   and `mobile/components` — `pool_members` ×23, `users` ×17, `pool_entries` ×14, `matches` ×11,
   `predictions` ×7. It consumes **14 API routes**, and every one is a write or a notification:
   `pools/create`, `pools/join`, `[id]/leave`, `[id]/stop-participating`, `account/delete`, the six
   `notifications/*`, `matches/`, `users/`.
2. **Four league engine tables are deny-all.** Migration **050** put RLS on `league_match_scores`,
   `league_entry_totals`, `league_fixture_state` and `league_score_events` with **zero policies**, on
   purpose. Those hold every number a league screen shows: points, rank, duel points, rounds won.
3. **The failure is silent.** RLS with no policy is not a 403. PostgREST returns `[]` with
   `error: null`, so the read "succeeds", the map is empty and the screen renders a confident zero.
   `lib/league/__tests__/denyAllTables.guard.test.ts` exists because this bug was found **four times
   in one afternoon on 2026-08-30 — on the web**, where the pattern is better understood than it
   would be in a new RN file.

**So the web does not read those tables the way mobile would.** `app/pools/[pool_id]/page.tsx` is a
`force-dynamic` **server component** that calls `readEntryTotals(adminForTotals(), …)` and
`readMatchweekPoints(admin, …)` with the **service-role client**, having already established the
viewer is a member. RN has no server component and must never hold a service-role key. There is no
port of this; there is only a new server surface both can call.

⚠ **And the existing narrow endpoints do not cover it.** `/api/pools/[id]/live` and
`/api/pools/[id]/leaderboard` contain **zero** league references; `/bulk` has 16. `duel-live`,
`duel-recap`, `duel-reveal`, `lms-pick`, `table-prediction` and `table-deadline` exist, but they are
deltas and actions — there is no *"give me this league pool"* read for a second surface to call.

### What the web actually has, so the gap is a number and not a feeling

| Surface | Lines | Mobile equivalent |
|---|---:|---|
| `lib/league/*` — the shared read/write/derivation layer | **4,930** | none |
| `DuelsTab.tsx` — fight card, tale of the tape, season table | 2,616 | none |
| `PoolDetail.tsx` (mode dispatch, all four modes) | 3,191 | mobile `pool/[id].tsx` is WC-only |
| `TablePredictionTab` + `TableBreakdownView` + `TableEntryModal` | 1,307 | none |
| `ShowdownBand` + `DuelRevealCeremony` + `DuelRevealCorridor` + `DuelRecapSheet` | 1,388 | none |
| `SurvivorTab` (Last Man Standing) | 552 | none |
| `LeagueTableTab` + `LeagueScoringRulesTab` + `LeagueHowToPlayTab` | 1,117 | none |

Roughly **13,000 lines of league-specific web surface, and 4,930 lines of league library**, against
30 mobile screens / 94 components / 42 hooks that know nothing about any of it.

### The four gates, in the order they bind

**Gate M0 · Deploy what exists.** ✅ *Done 2026-09-11; the gap is zero today (2026-10-04).* `origin/master` is 225 commits and ~30 migrations behind
(**R21**). Building RN against web behaviour that no member has ever seen means verifying against a
moving target and shipping an OTA into a mismatch. **Nothing else on this list should start first.**

**Gate M1 · One read, two surfaces.** 🟡 **STARTED 2026-09-02, and further along than the sentence
below — but NOT done, and the reason is specific.** `lib/league/season.ts` + `GET /api/pools/:id/
league` (`ee240bf`), plus `GET /api/users/:id/fixtures` and `/api/users/:id/home-scoring`. A
server-owned read API for a league pool, returning what a screen renders and nothing else. This is
the single largest item and the one that decides whether the RN build is a port or a rewrite. It is
also the thing that **fixes R23 for the web at the same time** — the season read, the SQL aggregate
and the removal of the browser-side duel table are the same work, done once, behind one contract.

> ⚠ **The gate's own wording is "one read, TWO surfaces", and the pool contract currently has one.**
> `mobile/lib/useLeaguePool.ts` was **deleted** in the 2026-09-02 revert (*Decision 14*), so
> `/api/pools/:id/league` — the contract this gate is named for — has **no second-surface consumer
> at all** today. The two routes mobile *does* consume are the calendar (`/fixtures`) and the pool
> card (`/home-scoring`). That is a real second surface for the football and the card, and **not**
> for a league pool. Recorded rather than resolved: whether the gate is met by any pair of routes or
> specifically by the pool contract is Ryan's to say, and it changes what "M1 done" means.

**Gate M2 · Give mobile a cache.** ✅ **DONE 2026-09-02** (`8934907`) — `@tanstack/react-query` 5.102.8,
a client created once (`mobile/lib/queryClient.ts:33`, mounted at `mobile/app/_layout.tsx:225`),
`AppState` wired to `focusManager` (`queryClient.ts:78` — React Query's focus tracking is written for a
browser and never fires in RN without it), 30s staleTime matching the server's. ⚠ **Correction
2026-09-02: the first consumer is no longer `useLeaguePool`** — that hook was deleted in the revert.
It is now `useTournamentMatches`' `leagueQuery` (`mobile/lib/useTournamentMatches.ts:247`), on the
`/fixtures` contract. Ships on an **OTA**, not a store build. Was: decided **2026-07-26** (react-query, *Decisions settled
2026-07-26 (infrastructure)* #2) and **still not started** — verified 2026-09-02: no
`@tanstack`, `react-query` or `swr` in `mobile/package.json`. Six surfaces refetch on
`useFocusEffect`, so every tab switch re-runs a full load. Adding league screens on top of that
multiplies the World Cup's read bill by however many league tabs there are.

**Gate M3 · Retire mobile's `postgres_changes`.** 🟡 **The big one is done in code** — `usePoolEntries`
(**32.9%** of replicated writes) is on the `pool:{id}:leaderboard` broadcast; the publication drop that
banks it is gated on the OTA. *(2026-10-04: the change is in every runtime-1.2.0 OTA from
2026-09-28. A runtime-1.0.0 install never receives those, so whether the drop is safe now turns on
who is still on 1.0.0. Not checked.)* ✅ **2026-12-08: checked and banked.** `eas update:insights` shows 0 users on 1.0.0 and 1.2.0 over 30 days, and migration 195 took `pool_entries` (with three other unlistened tables) out of the publication. See *📡 Four tables nobody listens to leave the change feeds*. ⚠ **And the measurement moved the target**: the largest single item is
**web presence at 63.6%** (**R27**), which M3 as scoped never covered. Realtime WAL decoding is **25.0% of all database
time** (`drafts/2026-08-31_league_read_path_and_cost_review.md` §1). ⚠ **The consumer list this gate
carried was wrong, and is corrected 2026-09-02 by counting them.** It said *"four of the five
remaining consumers are mobile: `usePoolEntries.ts`, `usePoolDetail.ts`, `useMemberRoster.ts`,
`HomeDataProvider.tsx`."* `usePoolEntries.ts` no longer has one — it is on the broadcast. The actual
count is **nine subscriptions across seven files**:

| File | Subs | Table(s) |
|---|---:|---|
| `mobile/lib/usePendingActions.tsx` | 3 | `user_pending_actions`, `pool_messages`, `pool_members` |
| `mobile/lib/HomeDataProvider.tsx` | 1 | `pool_messages` |
| `mobile/lib/useMemberRoster.ts` | 1 | `pool_members` |
| `mobile/lib/usePoolDetail.ts` | 1 | `pool_members` |
| `mobile/lib/usePoolBanter.ts` | 1 | `pool_members` (the *messages* half already went Broadcast, 022) |
| `mobile/lib/useTournamentMatches.ts` | 1 | `matches` |
| `mobile/lib/useMatchDetail.ts` | 1 | `matches` |

🟡 **One retired 2026-09-02:** `useHomeData`'s duplicate `matches` channel, whose own comment said it
*"mirrors the Results tab"* — it did, exactly: same table, same UPDATE event. Home now reads the
merged list, so it gets those updates for free. `matches` goes from **three** subscriptions to
**two**; the publication drop that banks any of this is still gated on the OTA. ⚠ ~~Web is already clean apart from presence~~ — **wrong, corrected 2026-12-08:** the website holds three
change-feed subscriptions: presence (the presence item, **R27**), the unread-chat count (`hooks/useUnreadBanter.ts`, one per pool
on `pool_messages`) and `PinnedMessageCard.tsx` (`pool_pinned_messages`). League itself went Broadcast-from-database from the
start (060, 125), so this does not grow with league traffic — **but adding RN league screens on the
old pattern would put it back.**

Only after those does the screen work — Pick'em first (smallest, and the only mode a member can
reach today), then Table, then Last Man Standing, then Showdown (largest by an order of magnitude:
the band, the walkout, the recap).

⚠️ **Amended 2026-09-02 — the ordering above is about *pool* screens, and it is now explicitly
deferred, not merely unstarted.** *Decision 14*: a league pool on a phone is **read-only**, because
the RN build has not begun and a picking control deserves its own design pass rather than arriving
behind a read contract. What shipped on 2026-09-02 is the **match** surface — Results, Home, match
detail — which is not on this list at all and turned out to be a defect rather than a feature.
`mobile/lib/leagueSurface.ts` holds the one rule that survived the revert: **a league pool never
reaches the World Cup wizard**, discriminated on `isLeague` and **not** on `leagueMode`, because two
production pools carry a season id with a NULL mode and would fall straight through a mode check.

⚠ **The estimate is deliberately not given as a date.** M1 is the one that decides everything and it
has not been designed yet. What can be said: **M0 is days, M2 and M3 are each a few days and were
both decided over a month ago, and M1 is the piece that needs a plan before anyone can size it.**
Per *Plan before executing*, M1 wants a written plan Ryan approves before code.

### ⚠ Have we repeated the World Cup's mistakes? — checked, one by one

The World Cup is a **measured** record of what this product costs at 3,652 concurrent people, so
this is not guesswork. Three patterns were 71.7% of all database time. Here is where each stands in
the league code, checked in the tree 2026-09-02:

| World Cup mistake | Measured cost | League code today |
|---|---:|---|
| **`SELECT *`** on `predictions` / `match_scores` | **39.3%** of all DB time, 22.1M calls | ✅ **Not repeated. Zero `select('*')` in `lib/league/`** — every read names its columns |
| **`postgres_changes`** replication | **25.0%** | ✅ **Not repeated for league.** No `league_*` table is in the `supabase_realtime` publication; league went Broadcast-from-database from migration 060. ⚠ But the 25% has not *shrunk* — ten tables are still replicated and four of the five consumers are mobile (**Gate M3**) |
| **PostgREST resource embedding** — 0.45–0.50 s **per call** | **7.4%** | ⚠ **Repeated three times**, all in `lib/league/notify.ts` (`:85`, `:392`, `:499`) — the same `users!inner(...)`, `pool_entries(...)` shape. Cron/notification paths only, so the blast radius is small **today**; Showdown's notification ecosystem is not built yet, so fix it before it is |
| **Clients computing what the backend already knows** | the 26,770-row leaderboard that motivated the architecture rule | ✅ **FIXED 2026-09-02** (`6aa2831`). `buildDuelTable` now sums the engine's own stored `points_a`/`points_b` — the quantity migration 121 *defines* `duel_points` as — rather than re-deriving `w * DUEL_WIN + d * DUEL_TIE` from constants held true by a guard test. The season card's copy of the same arithmetic reads the table instead. ⚠ `DuelsTab` still carries **23 `useMemo` blocks** deriving verdicts, form, streaks and movement client-side; that is a bigger question than this row |
| **Aggregating in Node instead of SQL** | the rule settled 2026-07-29 | ✅ **FIXED 2026-09-02** — migration **130** `league_matchweek_points`, returning one row whatever the pool size, breakdown included. ⚠ **Unexecuted; apply before the deploy** |
| **Unbounded reads against the 1,000-row cap** | 155 entries of inflated bonuses; a survey that silently sent to 146 of 3,958 | ✅ **FIXED 2026-09-02.** `readPoolDuels` pages, ordered by `(matchweek_number, duel_id)` so `range()` cannot repeat rows; `readMatchweekPoints` reads no rows at all now. ⚠ **36 other `lib/league/` reads still have no `.range()`** — most are inherently small (20 clubs, 38 matchweeks) and were never the fuse, but nothing asserts that |
| **Fetching per-request what is shared** | pool payload 7,721 kB → 457 kB, step 3 | 🔴 **Repeated, in a new shape.** `readLeaguePoolView` pages **all 380 fixtures — 175 kB —** on every league page load, per viewer, through RLS, outside `getPoolDataCached`, on a `force-dynamic` page, **whichever tab is open**. One matchweek is 4.6 kB |
| **No cache anywhere** | the 2026-07-26 caching decisions | 🔴 **Repeated.** No `unstable_cache`, `revalidate` or cache tag exists anywhere in `lib/league/` |

**The honest summary: the two habits that cost the most were genuinely avoided, and the architecture
rule was honoured by the engines and quietly ignored by the read path.** That is not carelessness —
as written the rule is a principle, not a test, and a principle cannot fail a diff.

### The one place caching genuinely applies — and it is not the pool

The 2026-07-26 finding stands and should not be re-litigated: **CDN is never for pool detail**
(median pool = 1 member ⇒ ~0% hit rate), and per-pool payloads are viewer-shaped. **But that
conclusion was reached about a per-pool object.** The 175 kB of fixtures is not per-pool — it is per
**season**, identical for every viewer of every pool playing it, ~197 kB with clubs, matchweeks and
standings, comfortably inside Vercel Runtime Cache's 2 MB item cap, and written by exactly one
writer.

```
unstable_cache(readSeasonView, ['league-season', seasonId], { tags: [`league-season:${seasonId}`] })
revalidateTag(`league-season:${seasonId}`)   ← from the sync, on changed.length > 0
```

⚠ **Invalidate off the sync's own `changed` array, never a TTL.** A TTL either serves a stale score
during a match — breaking the live-standings guarantee outright — or is short enough to be
pointless. `league_apply_fixture_sync` already returns which fixtures moved (105); that value is the
invalidation signal, already computed and currently unused.

⚠ **The live half must not go through the cache.** Migration 125 already carries score, status and
minute over the broadcast. Cache the *stable* season — who plays whom, when, where — and let the
broadcast own everything that moves. **Caching what moves is how you serve a 0–0 through a goal.**

### Make the rule checkable, or it will be ignored again

*Scoring engines → the rule* is honoured by every engine and broken by the read path, because as
written it cannot fail a code review. Four questions that can be answered about a diff:

> **1. Is this number stored, or is it being worked out?** If a component computes it, the engine
> should have written it. One owner per number.
> **2. Does this read name its columns, and can it name fewer rows?** `SELECT *` is banned outright.
> "The whole season" needs a reason beyond "it was easier".
> **3. What is the row count at 200 members, week 38?** Over 1,000 with no `.range()` means already
> broken — it just has not happened yet.
> **4. Is this read per-user, per-pool, or per-season?** Per-season data read per-user is the most
> expensive mistake available and the easiest to fix.

And two guards, because this codebase has a good record of turning a lesson into a test
(`verify-select-columns.ts`, `denyAllTables.guard.test.ts`) and a poor record of remembering rules
that live only in a document:

1. A lint-level guard failing on `select('*')` and on `.eq('pool_id', …)` without `.range()` inside
   `lib/league/`. Both are mechanically detectable.
2. Extend `scripts/verify-read-paths.ts` with a league branch asserting **row counts per page load**
   against a seeded **60-member** pool — the size at which `readPoolDuels` breaks.
3. Re-run the `pg_stat_statements` table after Premier League's first full matchweek. If `league_*`
   is not the top line by then, nothing has gone wrong.

### The work, ordered by cost avoided per hour spent

From the review's §5, re-verified as **all still open** on 2026-09-02:

| # | Change | Size | Why |
|---|---|---:|---|
| ~~1~~ | ✅ **DONE** `6aa2831` — `readPoolDuels` paged and totally ordered; `readMatchweekPoints` no longer reads rows at all (see 2) | — | Two dated bombs. Silent wrong answers, not errors |
| ~~2~~ | ✅ **DONE** `6aa2831` — migration **130**, returns one row whatever the pool size, breakdown included. ✅ **APPLIED to prod 2026-09-02**, verified against real data | — | The rule, applied where we broke it |
| ~~3~~ | ✅ **DONE** `6aa2831` — sums the engine's stored per-duel points, which is what 121 defines `duel_points` as, so it is the same quantity rather than an agreeing re-derivation | — | Removes the second scoring engine |
| ~~4~~ | ✅ **DONE** `ee240bf` — `lib/league/season.ts`, one entry per SEASON, invalidated off the sync's own `changed` array (never a TTL). Measured on prod: the PL season is **165.7 kB shared by 13 pools** | — | 175 kB × every load × every viewer → once per feed write |
| **5** | Scope `readLeaguePoolView` to the tab that needs it | 4 h | ⬜ **Still open, and now the smaller half.** Caching removed the per-viewer cost; this removes the payload. The duel tab needs 1 matchweek, not 38 |
| **6** | Replace the 3 `notify.ts` embeddings with explicit joins | 2 h | 0.5 s/call, before Showdown notifications ship |
| **7** | Retire the remaining `postgres_changes` consumers | 2 d | 🟡 **Half done 2026-09-02** (`8934907`). ⚠ **The measurement reframed it:** writes on replicated tables are 96.5% **two tables** — `user_presence` **63.6%** (web, now **R27**) and `pool_entries` **32.9%** (mobile, now on the broadcast). Three replicated tables have **no consumer at all** and are 0.1% together. ⛔ The publication drop that banks the 32.9% is gated on the **OTA** — land, ship, then drop |

✅ **Items 1–3 landed 2026-09-02** (`6aa2831`), which is the whole *“before Premier League carries load”* block, and **migration 130 is applied and verified in production**. **Items 4–7 are open**, and 4–5 are the
substance of Gate M1 and should be designed as the shared read contract rather than as web-only
patches, so the RN build inherits them instead of re-deriving them.

## 🧭 Order of deliveries — **proposed**

> **Proposed, not committed.** This is a recommendation for Ryan, derived from what this document
> already records — the dependency chain, the risk levels, the prioritisation rule below, and the
> settled decisions. He has agreed none of it.
>
> **No dates.** The only fixed external date in this programme is the **EPL season start**. Everything
> else is ordered relative to what it depends on, never to a calendar. Effort remains
> order-of-magnitude, never a commitment.

**Rule applied:** anything that *silently produces wrong data* outranks anything merely missing; then
`(blast radius × likelihood) ÷ effort` for defects and `(what it unlocks) ÷ effort` for features.
Where two items are genuinely interchangeable, that is stated rather than resolved into a fake order.

### ⚠️ The 2026-09-02 sequence — supersedes the one below

> The sequence that follows was written on 2026-07-26, before the league existed as a product. Its
> steps 1 and 3 are substantially delivered and its framing (a World Cup winding down, an EPL that is
> *"not reachable"*) no longer describes anything. **It is kept as the dated record.** This is the
> order that applies now, derived by the same rule.

**A · Deploy.** ✅ *Done 2026-09-11 (`dpl_BJoPWXP6…`), and the later gap closed 2026-09-27; R21
closed 2026-10-04.* `Bug` `Data-loss` `Infra` — **R21**. First because it is the only item where the
*absence* of action is itself producing wrong data: 121 is applied and pays 500, the deployed
`DuelsTab` reads 3, and a member who won is shown a defeat. Nothing else on this list is worth doing
before the thing already built reaches somebody. **Needs a written order** — hash `prosrc` for every
function 119–129 replace, run `npx tsx scripts/verify-select-columns.ts`, deploy, then verify in a
browser rather than on a green build.

**B · ~~Reorder five lines in `app/api/account/delete/route.ts`.~~** ✅ **DONE 2026-09-02** (`6aa2831`)
— **R22**. The guard is first, its error is captured, and `deleteOrder.guard.test.ts` was
negative-tested. **Closes on deploy, not on the commit.** ✅ *Deployed 2026-09-11.* What it does not cover stays open: this
door still hard-deletes rather than retiring (**Gate A2**), and the check-then-act is not
transactional.

**C · ~~The six-hour read-path block.~~** ✅ **DONE 2026-09-02** (`6aa2831`) — **R23** items 1–3, all
three of the ones that silently produce wrong data. ⚠ **Migration 130 is unexecuted and must be
applied before the deploy**, which folds it into step A rather than leaving it as its own step.

**D · The season cache and the scoped read.** `Infra` — **R23** items 4–5. Design these **as the
shared read contract (Gate M1)**, not as web-only patches, so the RN build inherits them instead of
re-deriving them. This is the fork in the road: done as a contract it is also step E; done as a
patch it has to be done twice.

**E · The RN read API, then RN screens.** `Mobile` — **R24**, gates M1→M3. See *📱 The RN league
build*. ⚠️ **Updated 2026-09-02.** M2 is **done** (react-query mounted, `AppState` → `focusManager`).
M3 **moved** — one of nine mobile `postgres_changes` subscriptions retired — and its consumer count in
this document was wrong; it is corrected in the gate. **The match surface is done and confirmed on
Ryan's device**: `/api/users/:id/fixtures` closed three silent blanks (Results, Home, a tap). What
remains under E is a league **pool** screen, and that is deferred by *Decision 14*, not blocked. M3 is
still ~25% of the database bill and its publication drop is gated on the OTA, so it closes on **A**,
not here.

**F · Everything the old sequence still holds open** — the feedback survey (**R8**, ~6 weeks past its
time box), the scoring-defaults collapse (**R3**, carries **R11**), the empty-bracket gate (**R6**),
admin churn instrumentation (**R7**, whose measurement window has now closed), and the R19 ruling.
None of these have moved since 2026-07-30, and none of them are blocked on anything but a decision.

**Unchanged and still true:** R9 (move the repo off iCloud, ~1 hour, competes with nothing) and R16
(`advance-teams` scoping) — the latter now genuinely urgent, because **La Liga is planned** and R16
must precede a second competition being ingested.

### The sequence *(written 2026-07-26 — superseded by the block above, kept as the record)*

**0 · Send or drop the feedback survey** `Ops` — **R8**, independent of everything below.
Not a dependency of anything; it sits first only because its value decays and it is already past its
own time box. The written blocker has cleared (all four commits are on `origin/master`); what remains
is confirming the deploy is live, which is prod state this document cannot verify. *(2026-10-04: it
is. The paging fix is in every production deployment from 2026-07-31 on. A session note says the
survey was sent, with 104 responses, which this document has not verified; see* Where this stands →
2026-10-04, late → Drift*.)*

**1 · Stop the irreversible deletion paths** `Bug` `Data-loss` — **R1** *(2 doors)* + **R12**
*(4 doors)*.
First because this is the only place in the programme where the loss is **already happening and
cannot be undone** — everything else below produces wrong numbers, which can be recomputed.
The two halves are **not** equally actionable, and that difference drives the order inside this step:

- **R1 has a cheap interim available now** — drop the policy (web) and remove the mobile button. Six
  pools destroyed, **458–535 one tap away** (two counting methods, unreconciled — see R1), and it is
  the lowest-effort mitigation in the register.
- **R12 has no interim identified.** The destruction is a schema property, not application logic —
  three of its four doors contain no delete of entries or predictions in code at all. There is no
  button to remove and no policy to drop; anything real here is a schema change (soft-delete,
  retention, or re-pointed FKs), and its *shape* depends on Gate A2 below.
- **Counting first is cheap and unblocked — and 2026-07-30 showed it may not be answerable.** The
  obvious queries came back **0 orphan predictions, 0 entries without a member row, 293
  `pool_membership_events` rows in total**. The cascade leaves no residue, so the historic count
  cannot be reconstructed from what survives; establishing it needs event history the product does not
  keep. **That does not lower the risk — it raises it**, because it means the loss is both silent and
  unauditable after the fact.

> **🚦 Gate A — what does "archive" mean, given 025b?**
> The *interim* close does not wait on this. The **durable** fix does: Decision 7 says *archive, not
> delete*, but migration 025b constrains `pools.status` to `('open','completed')`, so a reversible
> archive needs either another migration or a ruling that archive **is** `completed` (**R10**).
> Until Ryan rules, the replacement cannot be specified — only the interim can proceed.

> **🚦 Gate A2 — what should leaving a pool do to a member's history?** *(new 2026-07-26)*
> **Gate A does not cover this**, and that is the point: Gate A is about a *pool* ending, A2 is about a
> *person* exiting one that continues. Ryan's stated direction is that entries should not be purged
> on exit; the direction does not yet say what replaces it, and the options differ enough that the
> fix cannot be specified without an answer — soft-delete the entry, retain it and only hide it from
> the leaderboard, or retain the history while releasing the seat. Each implies a different schema
> change, a different answer for what the leaderboard shows afterwards, and a different position on
> whether a departed member's picks stay visible to the pool.
> Two sub-questions ride on it, both currently unanswered:
> **(a)** does self-leave count as consent to erasure, where admin-removal and account-deletion
> plainly do not? **(b)** does account deletion — a likely privacy/erasure obligation — need a
> *different* answer from the other three doors?
> **Surfaced, not answered.** Until this is ruled, R12 has no specifiable fix and stays open.

**2 · Collapse the scoring defaults to one constant** `Scoring` — **R3** (carries **R11**).
Before anything that consumes scoring, because one admin click rescales a live pool ~20×, the answer
is already settled (Decision 6: 100/75/50 canonical), and it is ~half a day. **Also a Showdown
dependency:** Decision 6 states comparable scoring across pools is *a hard prerequisite for
Showdown* — so this precedes Showdown, not merely the backlog.
*Genuinely close to #1.* Both are one user action away and both are cheap; #1 goes first only because
its damage cannot be undone, where a rescale can.

**2b · Land the XP-ownership correction** `Bug` `Scoring` — **R13**, carrying **R14**.
*Added 2026-07-26. Numbered 2b so the existing cross-references to "#2" still mean the scoring
defaults.* Placed here by the same rule: it silently produces wrong data (the level shown on
`/pools` and `/dashboard` depends on which writer ran last), and the fix is **already written and
tested** — 157/157 pass — so `(blast radius × likelihood) ÷ effort` puts it near the top on a
denominator close to zero. What remains is not engineering, it is a **release**: apply migration
026 → deploy → run `scripts/reseed-entry-xp.ts` immediately → re-run
`scripts/verify-analytics-parity.ts`. **The order is not optional** (R14): deploying before the
migration silently breaks every `entry_xp_state` write, and skipping the reseed fires ~817 level-up
pushes at once. It also unblocks step 6's analytics read flip, which parity currently fails.

> **🚦 Gate B — which engine scores the EPL?**
> Must be answered **before** league scoring is designed, because the same fix lands in a different
> codebase depending on the answer: the Node engine (`lib/scoring/*`) or the shadow engine's SQL.
> ⚠️ **The factual half FLIPPED between 2026-07-26 and 2026-07-30, and the earlier answer is now
> misleading.** V5 recorded `prod_scoring_enabled = true`, `shadow_read_enabled_pools = []` — *"the
> prod Node engine is scoring everything, shadow reads are fully off."* **Now:**
> `prod_scoring_enabled = true` (**unchanged**) but `shadow_read_enabled_pools` is an **explicit list
> of ~623 pool IDs**. So **both engines compute, and shadow is what every member reads.**
> The practical consequence is not subtle: *"which engine should own the EPL?"* is still Ryan's call
> and still open, but **any scoring fix written today has to land in the shadow SQL to be seen at all,
> and in both engines while `prod_scoring_enabled` stays true.** Delivery step **3a** was written
> against `lib/scoring/core.ts` alone and is corrected below.
> Related, and now **resolved**: shadow's pre-fix podium logic (**R4**) was fixed by migrations 027/028
> and is ✅ **closed**. Note what that near-miss means — it was filed as *"latent, because reads are
> off"*, and reads went on for all 623 pools three days later.

**3 · The league critical path** `Multi-sport` — **R2**, then **R5**. In dependency order:

| Step | Why it must come where it is |
|---|---|
| **3a.** A `regular_season` path through the **team-matching gate first**, then the price lookup | Everything downstream is meaningless without it — a league pool that ingests perfectly still scores nothing. ⚠️ **Corrected 2026-07-30 — this step named the wrong codebase.** It read as work on `lib/scoring/core.ts`. **Shadow is the read source for all 623 pools**, so the fix must land in the **shadow SQL** (gate `drafts/2026-07-17_shadow_phaseA_1_widen_match_scores.sql:145`, price `:91`) — and in **both** engines while `prod_scoring_enabled = true` (Node: gate `core.ts:142`, price `core.ts:153-155`). Fixing only Node would change nothing a member sees; fixing only shadow leaves the two disagreeing the moment prod scoring writes. |
| **3b.** Decide the bonus story (build a league bonus path, or ship match-points-only) | `calculateGroupStandingsBonuses` iterates 12 hardcoded groups; a league has none, so today there is no bonus path at all. This is a **scope option for Ryan**, recorded here, not chosen here. |
| **3c.** Multi-tenant sync — read competition config off the tournament row | Until this lands, the competition *is* three env globals (`sync-fixtures/route.ts:67`); 024 backfills the columns it needs. |
| **3d.** Apply migration 024 | Deliberately **after** 3a. ⚠️ **Rationale corrected 2026-07-30 — the previous one was false.** It read *"024 staying uncommitted is currently the only thing preventing a zero-scoring league pool from being creatable"*. **024 and the importer are already on `origin/master`** (`b80395e`); there is nothing left to "land". What actually holds the door is **production's CHECK constraints** — `tournaments_tournament_type_check` (`world_cup`/`euros`/`copa_america` only) and `matches_stage_check` (no `regular_season`), both still un-widened as of 2026-07-30. **Applying 024 is the act that opens it**, and both create-pool wizards list tournaments unfiltered, so the `tournaments` row *is* the trigger. Do not apply 024 before 3a holds in **both** engines. |
| **3e.** Matchweek deadlines + **auto round-opening** | Decision 7: *"a prerequisite, not polish"* — the progressive World Cup needed super-admin bulk updates for 7 rounds; the EPL is 38 matchweeks × every pool. |
| **3f.** Competition-appropriate round labels | Existing item; wording is WC-only today ("Round of 16" vs "Match Week 3"). Cosmetic relative to 3a–3e, so last in the block. |

> **🚦 Gate C — scope, or date?**
> **R5's position stands: mid-August is not reachable on these foundations.** For it to become
> reachable, all of 3a, 3c, 3d and a workable answer to 3e would have to be true, with 3b scoped down.
> A **minimum viable league pool**, as this document describes one, is: fixtures ingested (024 +
> importer) · a scoring path that prices a regular-season fixture (3a) · per-matchweek deadlines and
> some way to open them (3e, automated *or* explicitly accepted as manual ops) · one canonical scoring
> scale (#2). The open scope levers are **bonuses in v1 or not** (3b) and **automated vs manual
> round-opening** (3e). Which lever moves — or whether the date moves instead — is Ryan's call, and
> nothing below it can be sequenced until he makes it.

**4 · Empty-bracket bonus gate** `Scoring` — **R6**, accepted-but-due.
*Order genuinely ambiguous, deliberately not resolved:* the condition Ryan set was "before the next
competition". If the next competition is the **EPL**, a league has no group standings, so this can
follow the league path without harm. If any **cup** competition comes first, it must precede it. The
ordering depends on a fact only Ryan holds — what actually runs next.

**5 · Showdown** `Feature` — gated by #2 (comparable scoring, Decision 6) and by the EPL season
existing at all. *Avatars v1* gates matchup-card personalisation; *Showdown notifications* is recorded
as launch-critical for it. Nothing in Showdown can start meaningfully before Gate C is answered.

**6 · Leaderboard precompute (M4 read-path flip) + Phase D** `Infra`.
Positioned here, not earlier, because it is a **scale** dependency rather than a correctness one — the
XL→Medium item records Phase D as *"what keeps Medium comfortable at Showdown/EPL scale"*. It should
precede EPL/Showdown **traffic**, not EPL **correctness**.

**Unsequenced, and deliberately so:**

- **R7 — instrument admin churn.** Not silent-wrongness class, so the rule ranks it below everything
  above; but its measurement window (the WC→EPL transition) is open **now** and closes at EPL start.
  It genuinely competes with #3 for attention, and that trade is Ryan's, not a sequencing fact.
- **R9 — move the repo off iCloud.** ~1 hour, no dependencies, competes with nothing. Worth doing
  before any long build-and-commit stretch, since it can flip bytes in tracked source.
- **R16 — `advance-teams` multi-competition scoping.** Not sequenced against the risks above, but it
  **is** sequenced inside step 3: it has to precede **3d** (apply 024 + land the importer), because
  the first thing a second `tournaments` row does is make that route cross-competition.
- ~~**R15 — the analytics-on-scoring-path regression.**~~ ✅ **Fixed in code 2026-07-26**, before it
  ever reached production. Nothing to sequence; it ships with the rest of the unlanded change.
- The **Known drift** items above (a missing project, two stale statuses, untracked drafts) — awaiting
  Ryan's call on each; none of them block delivery.

### Dependencies this ordering surfaced that no item currently states

Recorded here because deriving the sequence exposed them; the items themselves have **not** been
edited to add them.

1. **R3 is a Showdown dependency, not just a defect.** Decision 6 makes comparable scoring a hard
   prerequisite for Showdown, but the *Scoring config is internally inconsistent* item never says so.
2. **Leaderboard precompute is an EPL/Showdown scale dependency.** The XL→Medium item says Phase D is
   what keeps Medium comfortable at that scale; the *Leaderboard precompute* item itself frames the
   work only as a June-outage fix.
3. **R6's position depends on which competition runs next**, because a league has no group standings —
   the item's "before the next competition" condition is ambiguous in a multi-sport world, and nothing
   in the document resolves it.
4. **Crews (Decision 1) are in direct tension with the cascade (R12).** Decision 1 settles that a crew
   *"keeps history — all-time record, past seasons, rivalries"* and that removal means *"stops getting
   invited, not erased"*. The schema does the opposite today: exit erases. Recorded as a surfaced
   conflict, **not** a challenge to Decision 1 — the decision stands; it is the implementation that
   contradicts it, and Gate A2 is where that gets reconciled.

---

## 🏗️ System design — today, and where it should go

> Added 2026-07-26 from two research workflows (15 agents). **Provenance is marked on every claim and
> is not negotiable:** ✅ **verified** means checked against production or read in the code on
> 2026-07-26 · ⬜ **analysis** means a workflow's reasoning that nobody has measured. A design opinion
> is not a fact, and this section keeps them apart on purpose. Nothing here is a decision.

### The goal, as four testable properties

Ryan's statement of the product: *"an office pool product that makes it easy for admins to run their
pools, always shows 100% accurate scores, and gives a real-time live leaderboard."* The research split
that into four properties, because **"accurate" and "live" are different things with different
owners** — and a goal you can't test is an aspiration.

| # | Property | Proposed invariant / metric ⬜ |
|---|---|---|
| **P1** | **Correctness** — every number is reproducible from source facts and reconciles to its own line items | For every entry: `scored_total_points == Σmatch_scores + Σbonus_scores + point_adjustment`. Zero exceptions, checked continuously, not at incident time |
| **P2** | **Freshness** — staleness is *bounded, measured and visible*, split by owner: **ingest lag** (reality→DB, provider-governed) and **fan-out lag** (DB→screen, entirely ours) | Two separate numbers, each with a stated budget. Conflating them hides which half is broken |
| **P3** | **Admin operability** — an admin can answer *"is it working?"* and *"why is this number what it is?"* without an engineer | Every displayed total is drillable to its line items; every automated job exposes last-success and lag |
| **P4** | **Multi-competition capacity** — N competitions run concurrently with **no per-competition deploy** | Competition config lives in data, not env vars or code branches |

These four are the spine of everything below, and they map onto the register: P1 ↔ R17/R3/R6, P2 ↔ the
fan-out work, P3 ↔ R18, P4 ↔ R2/R5.

### ✅ Verified against production, 2026-07-26

State these as fact.

| # | Finding | Why it matters |
|---|---|---|
| **V1** | ⚠️ *Superseded 2026-07-30 — see the note under this table.* **The ledger does not reconcile to itself.** Of 4,985 entries, **29 mismatch** `scored_total_points` vs `Σmatch_scores + Σbonus_scores + point_adjustment`: **26 show MORE than earned (149,525 pts over)**, 3 show LESS (4,975 under), **3 carry points with zero line items**. Max single delta **9,825** | A direct **P1** violation, live. **This does not contradict the 2026-07-21 ledger audit** — that audit asked *"is anyone owed points?"* and was essentially right. This asks *"does the total reconcile to its evidence?"*, which is a different question it never posed. Now **R17** |
| **V2** | ⚠️ *Superseded 2026-07-30 — misread as well as stale; see the note under this table.* **The parity alarm is alive and unconsumed.** `shadow_score_diffs` holds **849 rows, 418 in the last 24 h**, newest 2026-07-26 17:45, across 3 distinct `diff_kind` values | It has been detecting discrepancies all day into a table **nothing reads**. **Corrects** the earlier note that the alarm cron was failing — it isn't; the consumer is. A **P3** failure. Now **R18** |
| **V3** | **`sweep_time_box_enabled` has no row in `sync_settings`** — absent, not `false`. The flag read returns undefined, so the time-boxed resumable sweep never engages and the lock TTL stays 600 s | Other flags exist as explicit `true`, so this looks **never inserted** rather than deliberately disabled. The *XL→Medium* item calls this "the last flag to flip"; it cannot be flipped, only created |
| **V4** | **`pool_entries` is in the `supabase_realtime` publication**, alongside `matches`, `pool_members`, `pool_round_states`, `user_activity`, `user_presence` and four more | Every scoring UPDATE writes WAL that is then **RLS-evaluated per subscriber**. This is the mechanism behind the fan-out cost in A1 below |
| **V5** | ⚠️ *FLIPPED 2026-07-30 — do not act on this row; see the note under this table.* **Gate B's factual half is answered:** `prod_scoring_enabled = true`, `shadow_read_enabled_pools = []` | The **prod Node engine is scoring everything**; shadow reads are fully off. **R4's divergence is therefore latent, not live.** It does **not** decide which engine *should* score the EPL — still Ryan's call — but the uncertainty that question rested on is gone |
| **V6** | **Zero `stage='regular_season'` rows exist in production** | **R2 is prospective, not live** — materially better than the register implied. The risk level is unchanged because the trigger is still one `tournaments` row away |
| **V7** | ⚠️ *Half superseded 2026-07-30 — 026 IS applied; see the note under this table.* **Migration 024 is not applied** (expected — deliberately uncommitted). **Migration 026 is also not applied** — `entry_xp_state.highest_level_reached` does not exist | 024 is the R2 safety catch working as intended. 026 is an unexplained gap: a migration that exists and has not landed |

> **⚠️ Re-verified against production 2026-07-30 — four of these seven have moved.** The table above is
> kept as the dated record of what was true on 2026-07-26; this is what is true now:
>
> - **V1 → fixed.** 0 mismatched of 4,981 entries, 0 carrying points with no line items. **R17 closed.**
>   P1 is satisfied *today*; it is still not checked continuously.
> - **V2 → misread, not just stale.** `shadow_detect_diffs` **DELETEs and re-INSERTs** its
>   `entry_total_mismatch` rows, so that kind is **current state, not a log** — the "849 rows / 418 in
>   24 h" was an accumulating reading of a table that rewrites itself. Current verdict: **0
>   `entry_total_mismatch`**, i.e. prod and shadow agree exactly on totals. The 431 rows present are
>   fossils (`only_in_live` 341, `value_mismatch` 90) all stamped 2026-07-02. **R18 stays open on the
>   "no reader" half only.**
> - **V5 → flipped.** `prod_scoring_enabled = true` still, but `shadow_read_enabled_pools` is an
>   **explicit list of ~623 pool IDs**. Both engines compute; **shadow is what members read.** The
>   sentence *"R4's divergence is therefore latent, not live"* was true when written and would have
>   been **false three days later** — R4 was fixed first (027/028), which is the only reason this reads
>   as a near-miss rather than an incident.
> - **V7 → half resolved.** **026 is applied** (20260729010101); 4,980 rows, 0 ratchet violations —
>   **R13 closed**. **024 is still not applied**, confirmed from the constraints themselves, but the
>   parenthetical *"deliberately uncommitted"* is wrong: 024 and the importer are on `origin/master`.
>   The safety catch is the CHECK constraints, not the repo.
>
> V3, V4 and V6 were not re-measured except V6's premise, which still holds: **zero
> `stage='regular_season'` rows in prod**.

### ✅ Verified in code, 2026-07-26 (mine, this pass)

| Finding | Evidence |
|---|---|
| The web pool page polls **every 30 s via `router.refresh()`**, layered *on top of* an existing realtime subscription | `app/pools/[pool_id]/PoolDetail.tsx:666`. It is gated on the active tab (`:663-664`, four tabs) but has **no visibility check and no jitter** — a backgrounded tab keeps refreshing, and every client fires on the same wall-clock phase |
| **Mobile has no query cache at all** | No `react-query` / `@tanstack` / `swr` in `mobile/package.json` |
| **No caller ever passes `strict`** to the api-football client | `strict` appears only at `lib/integrations/apiFootball/client.ts:59,73` and `types.ts:65` — zero call sites set it. The *mechanism* for silent failure is therefore real; whether a failed fetch is then **recorded as a healthy run** is the unverified half (see A5) |
| `recalculate_all_pool_points` is **called from** `app/pools/[pool_id]/admin/ScoringTab.tsx` | The function body lives in the database, **not in this repo** — so the claim that it INSERTs non-existent columns (A4) cannot be settled from here |

### ⬜ Analysis, not measurement — do not treat as fact

Recorded because it is decision-relevant, flagged because nobody has measured it.

| # | Claim ⬜ | What would settle it |
|---|---|---|
| **A1** | **Realtime is ~25.6% of all DB time**, with `realtime.apply_rls` alone ~18.6%. If true, the kickoff spike's real cost was **fan-out, not scoring writes**, and the highest-leverage single change is removing high-churn tables from the publication — reusing the **Broadcast-from-database** pattern migration `022` already established for banter | `pg_stat_statements` by total time. The percentages are unverified |
| **A2** | **The two workflows disagree on pool payload size: ~3.8 MB vs ~12 MB** (the latter claiming `match_scores` alone is ~10 MB for the largest pool) | Measure one large pool's response. **This matters beyond curiosity:** the recorded caching decision was taken on the 3.8 MB figure, so if it is really 12 MB, that decision rests on a wrong number |
| **A3** | **`max_connections = 60`**, which would mean the instance is **not** Medium (Medium is 120) | Supabase dashboard. **Contradicts the recorded XL→Medium downgrade.** Confirm before any capacity planning — it changes the arithmetic on everything downstream |
| **A4** | **The admin "Recalculate points" button cannot succeed** — `recalculate_all_pool_points` allegedly INSERTs columns that don't exist on `match_scores` | Introspect the function body in the DB. If true this is a **P3** failure and belongs in the register as its own risk; flagged for verification, **not** recorded as broken |
| **A5** | **api-football errors are swallowed** — with `strict` never passed, failures return an empty envelope and are recorded as **healthy runs**, making mean-time-to-notice for an ingest stall unbounded | The `strict` half is verified above; what remains is whether the sync route writes a success record on an empty envelope |
| **A6** | **~96 unbounded `.in()` reads** across `app/`, `lib/`, `mobile/`, against the 1,000-row PostgREST cap | My raw grep finds **199** `.in(` call sites in total (bounded and unbounded together), and the existing *Bounded reads* item records a 2026-07-10 sweep of 161 web + 30 mobile. **Three different numbers, none reconciled** — re-run the sweep with one definition before quoting any of them |

### ⬜ Proposed direction

Where the design should go. All of it is proposal.

- **Precompute over cache.** The only genuinely *shared* object in this product is the **competition**, not the pool — the median pool has very few members, so a per-pool cache has almost nothing to amortise. Cache less than instinct suggests; precompute more.
- **Move fan-out off WAL-plus-RLS** for high-churn tables, using the Broadcast-from-database pattern already proven in migration `022`. Contingent on **A1** being true (V4 establishes the mechanism; A1 is the size of it).
- **The largest available wins are client-side, not server-side** — a visibility-gated, jittered poll on web, and a query cache on mobile. Both are cheap and neither needs a schema change.
- **Split the freshness budget in two (P2)** and show both numbers to admins (P3), so "is it working?" has an answer that doesn't require an engineer.

### ⬜ Not yet — and the trigger

Each classic building block that was rejected, why it's wrong *for this product today*, and the
number that would change the answer. This is the part that keeps its value as the product grows.

| Block | Why not today ⬜ | Trigger that reopens it |
|---|---|---|
| **Load balancer** | Nothing to design — Vercel's anycast layer already provides ingress, autoscaling and failover | Leaving Vercel |
| **Sharding** | Adds cross-shard complexity to a dataset that is small and cleanly pool-scoped | A single competition's `match_scores` exceeding what one Postgres instance serves comfortably, **or** write throughput that vertical scaling can no longer absorb |
| **CDN for pool detail** | Responses are per-member and carry `set-cookie`, so the platform won't cache them anyway; median pool size means ~0% hit rate | Never for pool detail. CDN stays right for **static assets, marketing, `/play/*`, `/tv/*`** — genuinely shared content |
| **Redis / external cache** | A second consistency boundary to keep honest, for an object that is barely shared | A measured, repeated read that precompute cannot serve — e.g. leaderboard ZSETs at a scale precompute can't hold |

### How this section touches the rest of the programme

Cross-references, not duplicates. **P1** ↔ **R17**, **R3**, **R6** · **P2** ↔ the fan-out work and
A1 · **P3** ↔ **R18**, A4 · **P4** ↔ **R2**, **R5**, and *Sync cron is single-tenant*. V5 answered the
factual half of **Gate B** and **that answer flipped on 2026-07-30** — shadow is now the read source
for all 623 pools, so re-read Gate B before acting on it; V6 re-characterises **R2**; V3 corrects the
*XL→Medium* item's "last flag to flip". **Decision 6** (one canonical scale) and **Decision 7** (platform as referee, admin
operability) are the product-side statements of P1 and P3 respectively.

**Where the design assumes an unanswered gate:** the precompute-over-cache direction assumes the
competition is the shared object — which is only true once **P4** exists, and P4 is gated by **Gate C**
(EPL scope-or-date). Sequencing this work before Gate C is answered risks precomputing the wrong shape.

> **🚦 Gate D — "real-time live leaderboard" vs "minute-cadence is sufficient"** *(new 2026-07-26)*
> The stated goal says **real-time live leaderboard**. A recorded product principle says
> **"predictions app, not a score tracker — minute-cadence live updates are sufficient; don't
> over-engineer real-time score fidelity."** Both are Ryan's. They point at different systems: one
> justifies pushing every scoring change to every viewer, the other justifies bounded, cheap polling
> — and **A1 suggests the difference is a large share of the database bill.**
> This is not a contradiction to resolve by picking the newer statement; it is a genuine product
> question about what "live" has to *feel* like on a match night. **Surfaced, not answered.** Until
> it is, P2's freshness budget has no target number to be measured against.

---

## 🧮 Scoring engines — the register, and the rule they all follow

> **Added 2026-07-29 on Ryan's instruction.** Two things live here: the RULE that
> settles how scoring works from now on, and a REGISTER of the engines that
> implement it. There is more than one engine already and there will be more —
> the league engine is next — so what each one is FOR has to be written down
> rather than inferred from the code.

### The rule — settled 2026-07-29

**The backend computes every score and every derived statistic ONCE, when
something changes, and writes the answer down. Every front end — web and
mobile — reads those rows and renders them. Clients compute nothing.**

This is not a performance preference; it is the architecture. It was arrived at
the hard way: the leaderboard shipped 26,770 rows to every viewer so each browser
could re-derive ten numbers per entry that the scoring path had already worked
out. Consequences that follow from the rule, and are not up for re-litigation per
surface:

- **A number a member sees must exist as a stored value**, not as something a
  screen worked out. If a screen needs a number, the question is "where is it
  stored", not "how do I compute it here".
- **An aggregate over a pool is computed in SQL**, not by shipping the raw rows
  and reducing them in JavaScript. See migrations 038/039 for the shape.
- **The same stored value feeds web and mobile.** Two surfaces deriving the same
  number independently is how they came to disagree about levels
  (fixed 2026-07-29) — the bug is structural, not a slip.
- **Live updates are pushed, not polled.** One broadcast per pool per scoring
  pass, carrying the changed rows.

### The register

| Engine | What it does | What it is FOR | State |
|---|---|---|---|
| **Node "prod" engine** — `lib/scoring/core.ts`, `lib/scoring/recalculate.ts` | Pull-Compute-Push: reads a pool's rows into Node, scores in JS, writes back | The original engine. Now a running safety net behind `prod_scoring_enabled` | ✅ live, still enabled (`prod_scoring_enabled = true`, prod-verified 2026-07-30). **Retirement gates 1 and 2 cleared 2026-07-30** — see the gate table below; 3 and 4 not re-checked, and two further blockers were added. Do not switch it off on the strength of the parity alarm alone |
| **Shadow engine** — `shadow_*` SQL functions + `shadow_*` tables ⚠️ **TO BE RENAMED — see below** | Set-based, DB-native scoring: `shadow_score_match`, `shadow_finalize_totals`, rank snapshot, reconcilers (jobid 19/20), diff alarm (jobid 21) | **The World Cup's engine, and only ever that.** Covers full_tournament, progressive and bracket_picker. Since the 2026-08-15 split it is NOT a general engine and must never learn about leagues | ✅ live and is the READ SOURCE for **all 623 pools** since 2026-07-29 |
| **Analytics / XP writer** — `lib/analytics/entryAnalytics.ts`, called by `lib/push/badges.ts` | Computes and stores hit rate, exact count, streak, last-five, crowd stats, XP and the ratcheted level into `entry_xp_state` | The per-entry statistics every surface reads instead of deriving | ✅ live, on the scoring path. ⚠ implements 11 of 12 badges — skips `dark_horse`. ⚠⚠ **ITS TRIGGER IS THE NODE ENGINE**: called directly by `recalculatePool`, and the standalone sweep (jobid15) fires off `pool_entries.last_rank_update`, a column **only Node writes**. Verified 2026-07-29: none of the 19 `shadow_*` functions touch `pool_entries` |
| **Per-match aggregates** — migrations 038/039, `pool_match_prediction_accuracy()` | Counts, per match: how the pool split home/draw/away, how many were right, the most popular scoreline | Any pool-wide aggregate a screen needs — Matchday Pulse, Form's crowd section | ✅ live. Takes `p_submitted_only` because its two callers count different populations |
| **Podium** — `lib/podium.ts` **+ `tournament_podium_view`** (migration 027) | Derives the actual and predicted tournament podium | Champion / runner-up / third bonuses | ✅ **Now in SQL as well as Node — prod-verified 2026-07-30.** Migrations **027** `tournament_podium_view` (20260727155217) and **028** `shadow_podium_use_view` (20260727160124) are applied and shadow reads the view; bonuses stored at full strength (837 champion / 738 runner-up / 167 third). **Retirement gate 2 cleared.** `lib/podium.ts` still runs in Node while `prod_scoring_enabled = true`. Closes **R4** |
| **Bracket-picker provisional** — `lib/bracketPickerScoring.ts` | Client-side scoring of bracket picks for live display | Provisional standings before official scoring lands | ⚠️ still computed in the browser, and a **blocker on Node retirement** (2026-07-30). ⚠ **It is no longer "the last real violation" — corrected 2026-09-02.** `buildDuelTable` in `DuelsTab.tsx:317` is a second one, newer, and on the league side. See the row below |
| **League engine** — `league_score_fixture` + `league_finalize_ranks` + `league_snapshot_matchweek_ranks`, over the `league_*` tables | Set-based, DB-native, per fixture: judges every pick against the result, recomputes each affected entry's totals from its score rows (never increments — a correction has to be able to take points away), then ranks the pool and queues an outbox event | **The league's engine, and only ever that.** Premier League today, other leagues later. Under Ryan's 2026-08-15 split it must never learn about the World Cup, and the shadow engine must never learn about leagues | ✅ **LIVE since 2026-08-24 — this row previously said NOT BUILT and was stale.** Migrations **055** (the engine), **057** (a retired entry stops scoring), **059** (ranks, the weekly movement snapshot, and an outbox producer), **060** (realtime broadcast on `league_entry_totals`), **061** (the arrow waits for the whole matchweek to be *scored*, not merely finished), **062** (outbox claim, FOR UPDATE SKIP LOCKED), **063** (**scores a LIVE fixture** — the table moves on the goal, not the whistle). Flat `group_*` prices, no multipliers. ⚠ **Updated 2026-08-28: it has still scored 0 real entries, for a new reason.** `league_predictions` now holds 240 rows, but every one of them is for matchweek 2 — matchweek 1 finished before the first pick existed, so `league_match_scores` is empty. The first contact between this engine and a real member's pick is matchweek 2, locking 2026-08-28 19:00 UTC. Until then every assertion about it rests on scratch-data verification (`scripts/verify-league-leaderboard.ts`, `verify-soft-delete.ts`), never on a member. Helper functions: `league_finalize_ranks`, `league_snapshot_matchweek_ranks`, `league_claim_score_events`. ⚠ **No reconciler** — the World Cup has `shadow_reconcile_matches()` every minute to catch what the engine missed; the league has nothing equivalent and no phase asked for one |
| **Table-mode engine** — `league_score_table` + `league_snapshot_final_standings`, over `league_table_predictions` and `league_standings` | Set-based, DB-native, per pool: prices one entry's whole finishing order against the real table — a distance-decayed positional term plus champion / top-N / relegation bonuses scored **as sets** — and writes the result to `league_entry_totals.bonus_points`, which the fixture engine already leaves alone. Recomputed whenever the table moves, so it composes with `league_score_fixture` without either function knowing about the other | **Table mode, and only Table mode.** It returns `not a table pool` for anything else, so a Pick'em pool cannot be scored by it by accident | ✅ **LIVE since 2026-08-24.** Migrations **077** (`league_mode`, the mode/depth CHECK, the profile and the immutable pool-level deadline), **078** (`league_table_predictions`, RLS, the silent-skip lock), **079** (`league_pool_settings`), **080** (the engine + the season-end snapshot), **081/082** (`league_table_breakdown` — the per-club formula, defined once and read by the screen). ⚠ It has scored **0 real entries**: no pool has `league_mode='table'`, because no wizard can create one yet (phase 9). Verified against scratch data by `scripts/verify-table-mode.ts`. ⚠ **The snapshot is the load-bearing part** — `league_standings` is upserted current state, so without freezing it a feed correction would silently restate an award already paid. ⚠ Shares the league engine's gap: **no reconciler** |
| **Showdown layer** — `league_score_duels` + `league_generate_duel_schedule`, over `league_duels` | Set-based, DB-native, per pool per matchweek: reads ONE number — the entry's `SUM(league_match_scores.total_points)` for that matchweek — compares the two sides of each duel, and pays into `league_entry_totals.duel_points`, which then LEADS the shared rank cascade | **A layer, not a peer engine.** Because both depths price into the same column, it never learns whether it is sitting over Results or Scores — which is exactly what Decision 9 means by a layer. It refuses any pool whose `league_mode` is not `showdown` | ✅ **LIVE since 2026-08-24, materially extended through 2026-09-01.** Migrations **083** (the fixture list + circle-method generator), **084** (scoring, the leading rank key, the settle trigger), **085** (a totals row for every entry), **100** (a bye pays 1 and the absent side scores NULL), **116–118 ✅ APPLIED AND VERIFIED IN PRODUCTION 2026-08-30** (the sealed draw), **119** (one duel at a time), **120** (a postponement must not cost the reveal), **121 ✅ APPLIED** (⚠ **the scale changed: a duel is worth half a perfect week — 500/250/0, not 3/1/0**, and duel points now feed the season leaderboard), **122 ✅ APPLIED** (`pool_entries.last_recap_seen_at`), **123** (the reveal holds 48 h, later a day — 129), **127** (one answer to which duel is sealed), **128/129** (reveal timing). ✅ **The 24h hold passes gate 5 — *Decision 15*, settled 2026-09-28.** 🔴 **The pairing is a ROUND-ROBIN, overturning the concept note's random draw on gate 5** — who you happen to draw is our randomness, not the sport's. Ryan's call 2026-08-24. 🔴 **The draw is SEALED, not published** — Ryan reversed the publishing half 2026-08-30. 116 gates `league_duels` on `league_duel_is_revealed()` in LOCK time; 117 makes the generator call `league_open_matchweek` so the reveal line and the redraw line are one line; 118 permutes the round order per cycle, hashed from `(pool_id, cycle)`, never `random()`. Plan: `drafts/2026-08-30_showdown_sealed_draw_plan.md`. ⚠ RLS defends the authenticated path only — `lib/league/poolCards.ts` reads duels with the service-role client and filters explicitly. 🔴 **NEVER read the scale as a literal.** `headToHead` in `lib/league/duels.ts` compared `mine === 3` / `=== 1` until 2026-08-31 — the pre-121 scale — so from the first settled duel it would have scored **every meeting as a loss**, silently, and the Tale of the Tape would have read 0-0-N for everybody. Use `duelResult()`. ⚠ **A THIRD site, found 2026-09-02 and uncommitted in the working tree at the time of writing:** `lib/league/poolCards.ts` tested `=== 3` / `=== 1` for four days after 121, so the pool card showed a member who had **won** as a defeat with a red form dot, while the Duel pts tile beside it read the stored 500 and the leaderboard had them going up. Nine duels had settled in production carrying 500/250/0. **Nothing errored.** That is three sites for one constant — the guard beside `duelPoints` now scans every reader rather than one function. 🔴 **And a second implementation still exists in the browser** — `DuelsTab.tsx:317`, `enginePoints?.get(r.entry) ?? r.w * DUEL_WIN + r.d * DUEL_TIE`. 121 made this function the owner of that arithmetic; the fallback is the divergence the architecture rule exists to prevent. **R23**. ⚠ It has scored **0 real entries**: no production pool has `league_mode='showdown'`, because the wizard that creates one is undeployed (**R21**). Verified by `scripts/verify-showdown.ts`, which asserts the round-robin property itself. ⚠ The concept's second tiebreak (lifetime H2H between tied players) is **not implemented** — it is pairwise and cannot be a sort key over one row. ⚠ **2026-10-04: three claims in this cell are now false.** **(1)** *"117 … the reveal line and the redraw line are one line"*: 117 froze the open week as soon as it held duels, which is what 164 fixed. The redraw line is now `league_duel_is_revealed`. **(2)** *"118 … hashed from `(pool_id, cycle)`"*: 164 replaced that. It picks the round whose pairs have met least, then avoids last week's pairs, then hashes `(pool, level, round)`. Still no `random()`. **(3)** *"0 real entries"*: *Prem 2026/27 Showdown* has 3 real members. See *Showdown, end to end → 2026-10-04* |
| **Last Man Standing engine** — `league_lms_settle` + `league_lms_open_round`, over `league_lms_rounds` / `_survivors` / `_picks` | Set-based, DB-native, per pool per matchweek: judges one club per entry — WIN survives, draw or loss is out, no pick is out, and a fixture that never completed survives because you were not beaten. When one player is left the round closes, winners are stamped, `rounds_won` is recomputed from the record, and the next round opens with **everybody back in** | **Its own pick shape and no depth axis** (Decision 9). Repeating rounds are the design, not a variant: a single elimination is over in five or six matchweeks of thirty-eight, and a pool dead in September fails the purpose clause | ✅ **LIVE since 2026-08-24.** Migrations **086** (schema + the club-once-per-round rule + a MATCHWEEK-level lock), **087** (the engine, `rounds_won` leading the cascade, the settle trigger), **088** (the lock was guarding the engine's own result write — every eliminated pick stayed `result = NULL`). ⚠ It has scored **0 real entries**. ⚠ A late joiner enters the NEXT round, never the one running. **Sharpened by Ryan 2026-12-15:** "running" means the round's first matchweek has LOCKED (the lock is 1 hour before that matchweek's first kickoff). Join before that lock and you are in the round and can pick. Join after it and you wait for the next round. Before 2026-12-15 the survivor list was fixed when the round OPENED, so anyone joining between creation and the first lock was left out; fix 5 of `drafts/2026-12-15_five_red_fixes_plan.md` corrects that. Verified by `scripts/verify-last-man-standing.ts`, which plays all five outcomes against one set of fixtures |

### 🔁 Update flow, mode by mode — what the code does (2026-09-02)

> Written after Ryan set out the expected flow per mode. Every row is read from the live function
> bodies in production, not from this document. **Three of four match the spec; one does not.**

**The shared spine.** A goal reaches us through `api-football-sync` (jobid 8, every minute), which
writes `league_fixtures`. Everything below hangs off that one write:

```
league_fixtures UPDATE
├─ score_league_fixture_upd  → league_score_fixture      ⟵ fires on a GOAL (063: "every goal re-scores it")
│   ├─ league_match_scores                                 per-fixture points, live
│   ├─ league_finalize_ranks                               rank cascade, live
│   └─ league_snapshot_matchweek_ranks                     ONLY when the mw is fully played AND fully scored
│        └─ league_matchweeks.ranks_snapshot_at → trg_league_settle_duels + trg_league_settle_lms
├─ broadcast_league_fixtures → score/status/minute pushed, no fetch
└─ (on completion) syncLeagueStandings → league_standings → 131 → league_after_standings_change
                                                                   └─ league_score_table
league_entry_totals UPDATE → broadcast_pool_leaderboard → totals + ranks pushed, no fetch
```

| Mode | Expected | What the code does | |
|---|---|---|---|
| **Table** (drag the 20 into finishing order) | Recalculate at the **final whistle of each game**, off the new table positions | Standings are re-fetched only when a fixture **completes** (`res.changed.some(c => c.is_completed)`), which fires migration **131** → `league_after_standings_change` → `league_score_table` for every table pool in that season | ✅ **matches** |
| **Pick'em** (Results or Scores) | **Live** — goal → recalculate → leaderboard moves | `league_score_fixture` accepts `status IN ('live','completed')` and re-scores on every goal; `league_finalize_ranks` runs in the same call; both totals and ranks go out on the broadcast payload | ✅ **matches** |
| **Showdown** | Same as Pick'em — live | Identical, plus the duel: the **running scoreline is live** (summed from `league_match_scores`), and the **500 / 250 / 0 settles at matchweek end**, which is the earliest the result exists | ✅ **matches** |
| **Last Man Standing** | At the **final whistle of each game**, judge that game's pickers | ✅ **FIXED 2026-09-02 — migration 132 applied.** `settle_league_lms_upd` on `league_fixtures` judges at each whistle; the round still closes at matchweek end, gated on `ranks_snapshot_at`, because judging progressively without that gate lets a Saturday result crown a winner whose club plays Monday. Also clears its own verdicts before re-judging, so a corrected result can put somebody back | ✅ **now matches** |

#### The LMS gap, and the trap inside it

The elimination rule itself already agrees with the spec — read from `league_lms_settle`:

| Case | Code | Spec |
|---|---|---|
| No pick | out | — |
| Picked club has **no completed fixture** this matchweek | **survives** — *"not beaten"* | ✅ still in |
| Picked club **won** | survives | ✅ still in |
| Picked club **lost** | out | ✅ out |
| Picked club **drew** | **OUT** | ⚠ not stated |

✅ **The draw is settled — Decision 13, Ryan 2026-09-02: "only a win keeps you in it."** This confirms
what the code already did and what `verify-last-man-standing.ts` already asserted (*"a draw is not
survival"*), so it needed no change — it needed writing down.

⚠⚠ **And per-whistle settling has a trap that matchweek-settling does not.** `league_lms_settle`
closes the round when one player is left (`IF v_left <= 1`), stamps the winners, and opens the next
round with everybody back in. Judge progressively and a Saturday 3pm result can take the field from 3
to 1 — **closing the round and crowning a winner whose own club plays on Monday.**

So the change is **not** "move the trigger". It is:

- **eliminate** progressively, at each fixture's final whistle — which is the drama the spec is asking
  for, and is what makes a Saturday afternoon mean something;
- **close the round** only when the matchweek is complete, exactly where it happens today.

✅ **Both shipped in migration 132**, and the second one is why this was never a one-line trigger move.

#### One delivery gap, on a mode that otherwise matches

Showdown's **per-fixture breakdown** — *"that fixture leans toward you"* — is the one number that does
not ride the broadcast. `broadcast_pool_leaderboard` carries totals and ranks; per-fixture points come
from a debounced `/api/pools/:id/duel-live` fetch, 1.5–5.5 s after the goal, **per viewer**. It works,
and it is the last per-goal round trip in the league path. The engine has just computed those numbers,
so carrying them in the existing message removes the fetch from web and RN at once — and it should
land **before** RN ships, or RN inherits the round trip.

### 🔬 Engine audit — 2026-09-02: is every engine in Supabase, and does it move on a goal?

> Asked by Ryan: *"check all of the scoring engines and that they are all on supabase like the shadow
> scoring engines and that they recalculate whenever there is a goal."* Answered against
> **production** (`ujthamlehjyubbzxbnes`) — `pg_trigger`, `pg_proc`, `cron.job` and the data itself,
> not against this document. **Two answers, and neither is yes.**

**Where they run — 6 of 10 are DB-native.**

| Engine | Runs in | On a goal? |
|---|---|---|
| **League fixture** `league_score_fixture` | ✅ Supabase | ✅ **YES, in the database.** Trigger `score_league_fixture_upd` on `league_fixtures` AFTER UPDATE (statement-level, migration 126) → `score_league_fixture_on_change` → `league_score_fixture`. The deployed app *also* calls the RPC, and both are idempotent — belt and braces, not double-scoring |
| **Showdown** `league_score_duels` | ✅ Supabase | ✅ **YES**, by cascade: fixture → `league_finalize_ranks` + `league_snapshot_matchweek_ranks` → `league_matchweeks` UPDATE → `trg_league_settle_duels` |
| **Last Man Standing** `league_lms_settle` | ✅ Supabase | ✅ **YES**, same cascade via `trg_league_settle_lms` |
| **Table mode** `league_score_table` | ✅ Supabase | 🔴 **NO — and it cannot.** See below |
| **Shadow (World Cup)** `shadow_score_match` + 18 more | ✅ Supabase | 🟠 **Not on the goal** — `trg_shadow_bump_inputs_matches` only marks inputs dirty; the scoring runs from pg_cron `shadow-reconcile` (jobid 19, `* * * * *`). Minute cadence, not the whistle |
| **Per-match aggregates** `pool_match_prediction_accuracy` | ✅ Supabase | n/a — `STABLE`, computed on read |
| **Podium** `tournament_podium_view` + `lib/podium.ts` | 🟡 **Both** | with whichever engine calls it |
| **Node "prod" engine** `lib/scoring/core.ts` | 🔴 **Node** | 🟠 Via `api-football-sync` (jobid 8, `* * * * *`) → `recalculatePool({matchId})`. Still enabled: `prod_scoring_enabled = true` |
| **Analytics / XP writer** `lib/analytics/entryAnalytics.ts` | 🔴 **Node** | 🟠 Via `badges.ts` on recalc, plus `analytics-sweep` (jobid 15, `* * * * *` — still **R19**). **No SQL function writes `entry_xp_state`** — verified; 026's two writes are a one-off backfill |
| **Bracket-picker provisional** `lib/bracketPickerScoring.ts` | 🔴 **The browser** | ❌ Recomputed per render, in four `'use client'` components |

**So: the league is genuinely DB-native and goal-driven. The World Cup is not** — it is Node plus a
minute-cadence reconciler, which is exactly what the *Rename: "shadow" → World Cup scoring* and
*Retirement gates* sections already describe, now measured rather than asserted.

#### 🔴 Table mode's score is frozen, and for two pools it is frozen for good

The one finding that is not already in this document, and it is live.

`bonus_points` **is** Table mode's score, and `league_score_table` is its only writer —
`league_finalize_ranks` merely *reads* it as rung 4 of the sort cascade (verified in the live
function body; it writes `final_rank`, `previous_final_rank`, `updated_at` and nothing else). So the
question is only ever *"what calls `league_score_table`?"* In production, exactly one thing does:

- **The member's own save.** `app/api/pools/[pool_id]/table-prediction/route.ts:150`. The timestamps
  prove it — three pools show `last_scored` within **200 ms** of `last_member_save`.
- **`league_after_standings_change`** would be the right caller, and it exists in the database. It is
  wired to **nothing**: `league_standings` carries **zero triggers**, and its only caller —
  `syncLeagueFixtures.ts:576` — is **not in the deployed 24 Aug code** (`git show
  origin/master:… | grep -c` returns **0**; the same file on master *does* call
  `league_score_fixture` twice, which is why the other three modes work).
- **The `league-standings` cron** is not scheduled. `cron.job` holds no league job of any kind.
  ✅ **2026-09-19: no longer true.** Migration 135 scheduled all four league jobs (reported applied
  via Supabase MCP; `league-outbox` and `league-notices` corroborated from `league_score_events`
  timestamps, `league-standings` and `league-reconcile` awaiting their first scheduled firing).

**The consequence, measured 2026-09-02:** a Table pool's score moves only when somebody edits their
table. After the deadline nobody can, so it stops moving altogether. **Two pools are already there** —
*Predict the Table* (locked 28 Aug) and *Premier League Test Table Prediction* (locked 30 Aug). Their
`league_entry_totals.updated_at` reads 31 Aug 20:59 only because the fixture cascade re-ranked them;
their `bonus_points` has not been recomputed since a member last saved.

⚠ **And the input is stale underneath it.** `league_standings` was last fetched **2026-08-30 18:35**
for every season, with completed fixtures since (1 for the Premier League, 5 for Serie A) — because
nothing refreshes it either. So even the save path now scores against a three-day-old table.

**This is the mode Decision 9 aims at people new to football**, whose whole return reason is *"shown
live against the real table all season"*. It is currently shown against a table that stopped on 30
August. Tracked as **R25**.

#### 🟠 One flag that reads as deliberate and was never inserted

`score_league_fixture_on_change` gates itself on
`sync_settings.league_db_scoring_enabled`, defaulting to `true` when absent — and the row **is
absent**. DB scoring is therefore on, which is what we want, but it is on by fallback rather than by
decision, and **it cannot be switched off without inserting the row first**. Same shape as
`sweep_time_box_enabled` (**V3**), which the *XL→Medium* item called "the last flag to flip" when it
could only be created.

#### What this changes about the answer to "are they all on Supabase"

No. **Three engines are outside the database** and one of those is in the browser. The register
already said so; what the audit adds is that the gap is now **asymmetric by competition** — the
league is fully DB-native and event-driven, the World Cup is Node-plus-cron. That asymmetry is fine
while the World Cup is finished and nothing is scoring, and it becomes the whole problem the moment a
second cup competition runs, because the Node engine is the one with the kickoff CPU spike behind it.

### ⬜ Rename: "shadow" → World Cup scoring

**Ryan, 2026-08-22.** The name is now actively misleading. "Shadow" described a
*phase* — an engine running behind the Node one to be compared against it. That
phase is over: it has been the read source for all 623 pools since 2026-07-29,
so it is not shadowing anything. And since the 2026-08-15 split it is **the World
Cup's engine specifically**, not the platform's. A newcomer reading
`shadow_score_match` reasonably assumes it is the general scoring engine and that
leagues belong in it — which is exactly the wrong conclusion, and the mistake the
pre-pivot league work actually made.

**Scope, measured 2026-08-22:** 19 `shadow_*` functions, several `shadow_*`
tables, 4 pg_cron jobs (19/20/21 plus materialize), 26 TypeScript files, and
`sync_settings` keys (`shadow_read_enabled_pools`, `shadow_materialize_enabled`,
`shadow_rederive_enabled`, `shadow_reconcile_enabled`).

**Not scheduled yet, and deliberately not bundled into the league build.** It is a
pure rename across a live scoring path that 623 pools read; it deserves its own
change with its own verification, not a line inside a phase that is already
touching `pools`. Sequence it after the league work settles, or during a quiet
window.

### Retirement gates — the Node engine

All must hold. The first two were known; the third came out of the
2026-07-27 gap audit; **the fourth was found on 2026-07-29 and is a consequence
of the read-path work** — making the front ends read stored values made the
writer that fills them load-bearing. **Gates 5 and 6 were added by the 2026-07-30
audit**, which found that the *stated* two-gate version of this bar — *"parity
alarm clean across a full cycle AND podium ownership moves into SQL"* — **had
quietly cleared without anyone noticing.** What remains is smaller than what was
written, and different in kind.

| Gate | State as of 2026-07-30 |
|---|---|
| **1 · Parity alarm green across a full cycle** | ✅ **Cleared, with the caveat intact.** jobid 21 `*/15`, 192 runs/48 h, all succeeding; `entry_total_mismatch` = **0** |
| **2 · Podium ownership in SQL** | ✅ **Cleared.** Migrations 027/028 applied and shadow reads the view — closes **R4** |
| **3 · The 13 missing `bp_*` bonus types** | ⬜ **Not re-checked in this audit.** Carried forward from 2026-07-27 — treat as open |
| **4 · Analytics trigger moves off the Node-written column** | ⬜ **Open, and sharper.** The sweep is not dormant: **jobid 15 is registered in `pg_cron` and firing every minute** (**R19**), detecting off `pool_entries.last_rank_update`, which only Node writes |
| **5 · A reader for `shadow_score_diffs`** | ⬜ **Open — R18.** Nothing in `app/`, `lib/` or `mobile/` reads the diff table. Retiring the safety net while the alarm has no consumer means the *only* remaining check is one nobody sees |
| **6 · `lib/bracketPickerScoring.ts` stops scoring in the browser** | ⬜ **Open.** Bracket-picker standings are still derived client-side |

1. **Parity alarm green across a full cycle** (jobid21, every 15 min).
   ⚠ Necessary, not sufficient: `shadow_detect_diffs` compares **totals only**.
   It cannot see rank drift, and it stayed green through a missing migration,
   seven hours of failed `entry_xp_state` writes, and four genuine rank anomalies
   in prod. Do not read it as "everything agrees". ✅ **Green 2026-07-30** — and
   note the second reason not to over-read it: for `entry_total_mismatch` the
   table is **rewritten each run**, so "green" means *this run found nothing*,
   not *nothing has ever been found*.
2. **Podium ownership moves into SQL** — ✅ **done 2026-07-30**: migration **027**
   `tournament_podium_view` and **028** `shadow_podium_use_view` are applied and
   shadow scores off the view. `lib/podium.ts` still runs in Node while
   `prod_scoring_enabled = true`, which is expected, not a gate.
3. **The 13 missing `bp_*` bonus types** land in the shadow arm (2026-07-27 audit).
   ⬜ Not re-verified on 2026-07-30 — **still open until someone looks.**
4. **The analytics trigger moves onto the shadow path.** Nothing in the shadow
   engine writes `pool_entries` — verified across all 19 `shadow_*` functions — so
   with Node off, `pool_entries.last_rank_update` stops moving and the analytics
   sweep never fires. Scores would keep updating while **every precomputed
   statistic the leaderboard and Form now read silently freezes**: form dots, hit
   rate, streaks, levels, badges. No error, and gate 1 cannot detect it.
   The evidence that this is real, not theoretical, as of 2026-07-29:

   | | |
   |---|---|
   | `shadow_entry_totals` last written | 2026-07-29 **21:07** |
   | `pool_entries.last_rank_update` | 2026-07-28 **16:39** |

   Shadow had been scoring for over a day while the column that triggers the
   analytics refresh had not moved. **Fix:** point the sweep's detector at
   `shadow_entry_totals.updated_at` instead, and stop depending on a Node-written
   column. Do this BEFORE switching Node off, not after.
   ⚠️ **2026-07-30:** that sweep is **live in `pg_cron` and running every minute**
   (jobid 15, 2,880 runs/48 h) — which this register half-knew and the risk
   register flatly denied. It is a second writer on `entry_xp_state`, contrary to
   the decision recorded under R13, and it is **R19**, awaiting Ryan's ruling.
5. **A consumer exists for `shadow_score_diffs`** (**R18**) — retiring the Node
   engine removes the comparison that the diff table is fed by, so the moment
   before you switch it off is the last moment that table means anything. Today
   nothing reads it.
6. **`lib/bracketPickerScoring.ts` stops scoring in the browser.** Bracket-picker
   is ~20% of entries and its provisional standings are still derived client-side,
   which is both the last violation of the rule above and a second definition of
   "points" living outside every engine in this register.

### Why the register exists

The engines are not variations on one thing. They disagree about what a "point"
is, which competitions they understand, and which of them owns a given number.
Two concrete cases already cost real time:

- `point_adjustment` reached shadow for every mode **except** bracket_picker,
  because a guard written when bracket_picker was out of scope was never
  revisited. One member's 223 points silently vanished (fixed 2026-07-29).
- XP had **two** writers with different formulas racing on one column; the level
  shown depended on which ran last (fixed 2026-07-26).

Both were "which engine owns this?" questions that nothing wrote down. Adding an
engine without adding its row here is how the next one happens.

**A third case, 2026-07-30:** this register already recorded that *"the standalone
sweep (jobid15) fires off `pool_entries.last_rank_update`"* — while the risk
register, eleven hundred lines away, stated the same cron *"has never been
registered"*. **Both sentences were in this document at once**, and the wrong one
was the one carrying a decision (**R19**). Cross-references between the two
registers are not decoration.

---

## ✅ Recently shipped

> Completed and deployed to production. Kept here for visibility, then pruned once it's old news.
>
> ~~⚠️ **Read this heading carefully as of 2026-09-02.** *Deployed to production* means `origin/master`,
> and `origin/master` has not moved since 24 August. Everything in the block immediately below is
> **built, tested and on `Development`** — it is on this list because it is finished work, not
> because a member can reach it. **R21** is the gap.~~ ✅ *Corrected 2026-10-04: both blocks below
> have been on production since 2026-09-11 (`dpl_BJoPWXP6…`). R21 is closed.*

### 🔒 Fifteen tables get their door — migration 182 APPLIED 2026-12-04

> Ryan approved it 2026-12-04. Applied as `182_fifteen_tables_get_their_door`. Fourteen server-only
> tables now have no `anon`/`authenticated` grant, RLS on and no policy: the backups, the five
> `push_*_sent` ledgers, `broadcast_log` and `shadow_tournament_input_version`. `entry_xp_state` keeps
> SELECT for signed-in members of the entry's pool only, and nobody else can write it.
> **Verified on production:** a member sees their pools' 67 rows of 4,981. `anon` is refused on all
> three kinds tested, and `authenticated` is refused on `broadcast_log` and on writes to XP. The five
> SECURITY DEFINER functions that touch `shadow_tournament_input_version` are owned by `postgres`, so
> they are unaffected.
> ⚠ **One reader had been missed:** the super-admin Broadcast route read and wrote `broadcast_log`
> with the session client. `bf5b6a90` moves it to the server client. **Until that commit is deployed,
> the Broadcast page shows no log rows and a new broadcast is not logged — so don't send one first.**
> Not done here: dropping the seven stale backups (Ryan's call, still open).

### 🗑️ A cleared league pick is gone — migration 193 APPLIED 2026-12-04, code NOT deployed

> Ryan approved it 2026-12-04. Applied as `193_a_cleared_pick_is_gone`. On the web, a member who
> emptied both score boxes on a league fixture saw no pick, but the old scoreline stayed in
> `league_predictions` and was scored. 193 gives the table a DELETE policy (mirrors the update
> policy: own entry, not admin-locked, pool not archived) and a new BEFORE DELETE trigger with the
> same three refusals as the insert/update lock: finished fixture, passed `lock_at`, not the open
> matchweek. Trusted writers (service role, cascades) pass, so removing an entry or pool still
> removes its picks. The insert/update lock function is untouched (same `prosrc` hash before and
> after).
> **Verified on production** in a rolled-back block: `anon` deletes 0; another member's open pick
> 0; your own locked pick 0; your own open pick still updates (1) and now deletes (1); the service
> role deletes a locked pick (1). Both test rows were still there afterwards.
> ⚠ **The code half, `ce8b73ea`, is committed but not deployed.** Until it is, the web still skips
> an emptied fixture, so members see no change. The order was the point: 193 had to land first, or
> a clear would have been refused as "That matchweek has locked".

### 📡 An unchanged row is not written — migration 194 APPLIED 2026-12-07

> Recommendation 1 of *SportPool data from database to screen*. Ryan approved the plan
> (`drafts/2026-12-06_leaderboard_only_when_changed_plan.md`) and then the apply, 2026-12-06.
> Applied as `194_an_unchanged_row_is_not_written` (commit `7c7f7dc6`).
>
> **The cause.** `league_apply_fixture_sync` counts a fixture as changed when the match clock moves,
> and the sync re-scores every changed fixture that has goals. So a live match was re-scored every
> minute. `league_score_fixture` rewrote every entry's totals row each time, with no "only if
> different" test, and every write broadcast the pool's leaderboard: 91% of league leaderboard
> broadcasts on 5 Dec and 93% on 6 Dec were identical to the one before. Each made every website
> viewer fetch `/live` and every app reload its pool screen.
>
> **The fix.** One BEFORE UPDATE row trigger, `skip_unchanged_update`, on `league_entry_totals`
> (ignoring `updated_at`) and `league_match_scores` (ignoring `calculated_at`). It skips an update
> that changes nothing but the stamp. A skipped row never reaches the broadcast's transition table,
> so a no-op re-score sends nothing. No engine function was replaced. The live function body matches
> the file (md5 `b3b43c4e…`).
>
> **Verified on production.** First, before applying, in a rolled-back block (MW13 fixture, 5 pools):
> - today's re-score of an unchanged fixture rewrote 39 score rows and 39 totals and sent 5 broadcasts;
> - with 194: 0, 0, 0;
> - a clock-only tick: 0, 0, 0;
> - a real extra goal changed 4 entries and the 2 broadcasts carried exactly those 4.
>
> After applying, `scripts/verify-league-live-scoring.ts` passes its new step 3b: a clock-only
> re-score rewrites nothing. (The script had been failing in setup since migration 111; `56e1e4a0`
> gives it its own tournament.) No deploy or app update was needed.
>
> **Measured on Saturday 12 Dec** (UTC day, read-only, scheduled run). Both triggers are installed
> and enabled; no Postgres restart since 20 Jul. League leaderboard broadcasts: **87 sent, 0
> identical to the one before (0%)**, across 11 pool topics, against 1,115 / 1,012 (91%) on 5 Dec
> and 1,625 / 1,518 (93%) on 6 Dec. Update counters since 7 Dec 03:09 UTC, a whole week including
> Saturday: `league_entry_totals` +533 (373,150 → 373,683), `league_match_scores` +320 (357,847 →
> 358,167); Saturday alone had 21 league fixtures completed with 63 goals (13 picked in a pool, 36
> goals). Before 194 a weekend added tens of thousands. Every one of the 7 pools with picks on a
> Saturday-completed fixture got leaderboard updates (3 to 20 each), and each had totals rows that
> changed that day: none was missed. The drift check over 77 totals rows found 0 match, 0 count and
> 0 total drift. **Whistle watch:** all 13 picked fixtures completed with no leaderboard broadcast
> to any of their pools within 5 minutes; in each the points were already settled by the last goal
> before the whistle, so nothing changed at full time. That is 13 whistles with no refresh nudge,
> as expected.
>
> **Rollback:** drop the two triggers.
>
> **Not in this item:**
> - narrowing the sync's re-score call to score, status and completion changes;
> - `fixture_scored` cache events queued on every re-score;
> - screens patching from the broadcast instead of refetching.
>
> ⚠ **Separate finding, from the same test run.** Step 5 ("a live fixture holds the weekly arrows
> open") fails. It hand-sets the matchweek's completed count to 2 while fixture 2 is still live.
> `league_snapshot_matchweek_ranks` trusts that count and checks witnesses only for *completed*
> fixtures, so it snapshots. 194 cannot affect that decision. In production the count is derived
> from the fixtures, so this shouldn't arise, but the guard is weaker than the test says.

### 📡 Four tables nobody listens to leave the change feeds — migration 195 APPLIED 2026-12-08

> Step 1 of recommendation 2 of *SportPool data from database to screen* ("trim the realtime change
> feeds"). Ryan approved step 1 ("Approve step 1") and then the apply ("Apply 195"), 2026-12-07.
> Plan: `drafts/2026-12-06_trim_the_change_feeds_plan.md`. Applied as
> `195_four_tables_nobody_listens_to` (commit `2e133cda`, version 20261208001454).
>
> **What changed.** `pool_entries`, `pool_round_states`, `user_activity` and `pool_message_reactions`
> left the `supabase_realtime` publication. No deployed website or app version listens to them, so
> every write to them was decoded for nobody. The publication now holds 6 tables. `pool_entries` and
> `pool_message_reactions` went back to default (primary-key) row logging; the full rows were there
> only for the change feed.
>
> **Verified on production.**
> - Before: no publication is FOR ALL TABLES; all four tables have a primary key; nobody was
>   subscribed to them. `eas update:insights` shows 0 users over 30 days on app 1.0.0 (the only
>   version that ever listened to `pool_entries`) and 1.2.0.
> - Rolled-back dry run: 10 tables to 6 in 31 ms; a second pass changed nothing.
> - After applying: 6 tables, default logging on both, Realtime's broadcast publication untouched.
>   In a rolled-back block a real points change still sent one `pool:{id}:leaderboard` broadcast,
>   and a write that changed nothing sent none (194 still holds).
>
> ⚠ **What it saves today is almost nothing.** The "26% of database time" is World Cup traffic.
> From 03:15 UTC on 7 Dec to 00:13 UTC on 8 Dec the change-feed polling ran 5,423 times for
> 0.7 DB-minutes, against 4,841 minutes in all since April. In that window `user_presence` took 30
> updates and `pool_entries` 2. This item gets the next tournament ready; it is not a cost cut now.
>
> **Rollback:** add the four tables back to the publication and set full row logging on the two
> tables (the SQL is in the migration header). Instant.
>
> **Still to do, each its own yes, each after a website deploy and an app update:**
> - ✅ step 2, presence — **done 2026-12-09 (migration 202, applied 14:33 UTC).** ⚠ Changed from the
>   plan: presence keeps its database heartbeats and only left the change feed (see *Presence keeps
>   its heartbeats* below; the same work as recommendation 6);
> - step 3, chat (the app's unread count needs a design choice first);
> - step 4, members, Needs-you items and World Cup matches.
>
> The polling stops only when the publication is empty.

### 🔐 The super-admin check runs once a query — migration 196 APPLIED 2026-12-08

> Recommendation 3 of *SportPool data from database to screen*. Ryan asked for the plan
> (`drafts/2026-12-07_counts_without_the_per_row_check_plan.md`), chose "All 11 rules" and then
> "Apply 196", 2026-12-07. Applied as `196_the_super_admin_check_runs_once` (commit `ca243f72`,
> version 20261208003746).
>
> ⚠ **This departs from the doc's recommendation**, which was to store the member and entry counts on
> the pool. Measuring showed the counting was cheap and the access rule was not.
>
> **The cause.** Eleven access rules were a bare `is_super_admin()`. The function takes no row data,
> but bare, Postgres calls it once for every row a query considers. Counting one pool's entries goes
> through `pool_members` and reads all ~5,000 `pool_entries` rows, so a member's count called it about
> 4,900 times: 93–97 ms with no other load, and 737 ms on average over 159,413 calls under World Cup
> load (8.0% of all database time since April). All signed-in reads touching `pool_entries` were
> 12.9% of database time.
>
> **The fix.** Each rule is now `(select public.is_super_admin())`, asked once per query. The rules:
> - `pool_entries`: manage;
> - `users`: view and update;
> - `pools`: view and delete;
> - `pool_members`: delete;
> - `matches`: insert and update;
> - `match_conduct`: manage;
> - `match_reset_log`: insert and view.
>
> Names, commands and roles are unchanged. The migration fails if any rule in `public` still calls it
> bare. No deploy or app update was needed.
>
> **Verified on production.**
> - In a rolled-back block before applying, 48 checks were identical before and after:
>   - what a member, a member of another pool, a super admin and a signed-out visitor can see in all
>     seven tables;
>   - what a member and a super admin can update, insert and delete.
> - After applying, the same 48 checks against the live database are unchanged, and no rule is bare.
> - The member's count went from 90 ms to 3.4 ms.
>
> **Today's saving is small.** The API logs show about 40 count requests in 24 hours. The win is at the
> next crowd, and on every signed-in read of `pool_entries`, `users` and `pools`, not only counts.
>
> **Rollback:** the same `ALTER POLICY` statements with the bare call. Instant.
>
> **Not in this item:**
> - Storing counts on `pools`: recommended against. A correct count now costs about 3 ms, and a
>   stored one would need triggers on join, leave, add entry, retire and delete, with nothing to
>   correct drift.
> - Counting by `pool_entries.pool_id` in the code, and removing the comments that say the column
>   doesn't exist. Every entry has one and it always matches its member's pool. This goes with
>   recommendation 8, which replaces those per-pool loops.

### ⏱ The idle work stops and the logs are capped — migrations 197–200 APPLIED 2026-12-08

> Recommendation 7 of *SportPool data from database to screen*. Plan:
> `drafts/2026-12-07_idle_work_and_logs_plan.md`. Ryan approved all four steps ("Approve all four"),
> then "Apply and clean up", 2026-12-07. Applied 2026-12-08 at 01:08 UTC:
> - `197_the_stamp_looks_only_at_weeks_that_could_be_due`
> - `198_idle_jobs_are_paused`
> - `199_the_logs_keep_what_is_read`
>
> Commits `be558127` (197–199) and `b1c3bfff` (200). Ryan then said "Apply 200": applied 01:32 UTC.
>
> **Why.** About 12.7 of the 16.6 database-minutes a day used by scheduled jobs went on work with
> nothing to do. The job log had kept every run since February. Supabase's upgrade guide warns that a
> very large job log can make a Postgres upgrade fail. The bill doesn't change: compute is a fixed size.
>
> **1. The duel stamp (197, finished by 200).** Every minute, `league_stamp_drawn_duels` worked out
> reveal times for every undrawn duel week in the next 60 days: 353 ms a run, 8.5 database-minutes a
> day, 2.4% of all database time since April. 197 adds a filter so only weeks that could already be due
> are considered: 24 hours before the earlier of the week's lock and first kickoff, or 24 hours after
> the previous week's ranks snapshot.
> - It is proven to stamp exactly what the old function stamped, with the same times. Four
>   rolled-back scenarios gave identical results. Over all 107 historical pool/matchweek pairs, the
>   filter never missed a reveal.
> - ⚠ **But 197 saves nothing on its own**, a mistake in my test. Postgres moves the "has the reveal
>   time passed" check under the filter, onto all 345 undrawn duels, so each run still took 116–125 ms
>   after applying. My read-only test counted due rows in a way Postgres doesn't move, so it showed
>   1.6 ms.
> - **Migration 200** marks the reveal step `MATERIALIZED`, so the check can't be moved. Measured on
>   the function itself in a rolled-back block: 121–145 ms → 1.4–1.7 ms, with the same four
>   scenarios identical. ✅ **Applied 2026-12-08 01:32 UTC** (version 20261208013224). Live: 0.5–0.6 ms a
>   call; the scheduled runs at 01:33 and 01:34 took 41 ms and 32 ms in all, down from 200–480 ms.
>   That's in line with the other every-minute jobs, whose runs are mostly pg_cron's own overhead.
>
> **2. World Cup jobs paused (198).** `shadow-reconcile`, `shadow-reconcile-adjustments`,
> `shadow-parity-alarm` and `shadow-materialize` are paused, never removed: the database engine stays
> the permanent World Cup scorer. They cost 4.2 database-minutes a day and touch no league table.
> ⚠ **Turn them back on before the next World Cup-format tournament opens, and before any correction to
> a World Cup score** (one statement, in 198's header). While they are paused, a corrected World Cup
> result does not reach the leaderboards.
> ⚠ **And build a `tournament:{id}` channel at the same time (item 7, 2026-12-10).** The app's two live
> `matches` listeners were removed, so a World Cup match no longer updates live on a phone until a
> broadcast channel carries it (the league's season channel, migration 203, is the pattern).
>
> **3. Analytics sweep paused (198).** This honours the recorded decision "do not register the
> analytics-sweep cron"; **R19** is resolved. It had been finding no work while making 1,440 website
> calls a day.
>
> **4. Logs capped (199 plus a one-off clean-up).**
> - Nightly prunes: `prune-cron-run-log` (04:30 UTC) keeps 7 days of the job log; `prune-sync-runs`
>   (04:35 UTC) keeps 14 days of `sync_runs`.
> - The one-off deleted the backlog in batches (1,136,467 job-log rows and 282,747 sync rows), then
>   ran `VACUUM FULL` on the three tables:
>
>   | Table | Before | After |
>   | --- | ---: | ---: |
>   | `cron.job_run_details` | 745 MB | 22 MB |
>   | `net._http_response` | 596 MB | 1.6 MB |
>   | `sync_runs` | 273 MB | 33 MB |
>   | **Whole database** | **2,503 MB** | **947 MB** |
>
> - The scheduler kept running throughout: runs at 01:09, 01:10 and 01:11 all succeeded, and
>   `sync_runs` kept a row a minute.
> - Not done: the doc's "write a sync row only on a change or an error". The row a minute is how the
>   admin panel shows the sync is alive.
>
> **Rollback:**
> - 197/200: re-run 164's function.
> - 198: the resume statements in its header.
> - 199: unschedule the two prunes. The deleted log rows don't come back, and nothing read them.
>
> ⚠ **Seen on the way, not investigated:** four matchweeks lock after their first kickoff (La Liga
> 5–7 and Ligue 1 week 5, September). The stamp filter is safe either way.

### 🐞 Four read bugs fixed — website LIVE and app update PUBLISHED 2026-12-08

> Recommendation 12 of *SportPool data from database to screen*. Plan:
> `drafts/2026-12-07_read_bugs_plan.md`. Ryan approved the four fixes ("Approve the four"), then said
> "Push". Built on branch `claude/read-bugs` in a clean worktree off production, one commit each:
> `f39d62de`, `bc37d8b7`, `072428d0`, `420f67f6`. Pushed as a fast-forward of production
> (`2fb7d024..420f67f6`) at 14:54 UTC. Vercel deployment `dpl_5YYvKMFZ3rn6ACUuUTfte7AMT6ER` was ready at
> 14:56 and serves `sportpool.io`. Merged back into local master (`452c455a`). No database changes.
>
> 1. **League form dots follow kickoff order** (`lib/league/read.ts`, `readLeagueFormByEntry`).
>    - They were ordered by `fixture_number`, which is fixture-list order (1–380 through the
>      season), not the order games were played. 13 of 38 Premier League matchweeks are numbered out of
>      kickoff order, and a moved game keeps its number.
>    - Now ordered by `kicked_off_at`, newest first, with `fixture_number` breaking ties. A row with no
>      kickoff time can never count as newest. The read is capped at 1,000 rows on purpose; at five
>      dots per entry that's enough for about 170 entries (today's largest league pool has 12).
>    - The dots change for **40 of 51 league entries in 8 pools**, re-measured after the push (10 of 12
>      in *Prem 2026/27 Showdown*).
>    - One server function feeds the website and the app, so no app update is needed.
> 2. **"Stop participating" re-ranks the pool, on the server** (`/stop-participating`).
>    - It now calls `recalculatePool` after retiring the entries, as `/leave` already did. A failed
>      re-rank is logged, not fatal.
>    - Before, the website never re-ranked, and the app's call used a relative `/api/…` address that
>      never reaches a server. The app's leave flow had the same dead call.
>    - This fixes every app version, including ones that haven't updated.
> 3. **`/crowd` no longer caches a failure as "no figures".** A database error used to be dropped,
>    returning `[]`, which was then cached for 45 s for the whole pool. Now a failed read answers 500
>    and isn't cached, so the next load tries again. The Form tab shows a failed load the same as
>    before.
> 4. **The app's group table is limited to the match's tournament** (`mobile/lib/useMatchDetail.ts`).
>    The match read now loads `tournament_id`, and the standings filter by it. If the tournament is
>    unknown, no table is shown rather than a mixed one. Nobody is affected yet: production has one
>    tournament with group matches.
>
> **Tests.** Five new files:
> - `formOrder.test.ts`;
> - a route test each for `stop-participating` and `crowd`;
> - two app source guards: `noRelativeApiFetch` fails if the app uses a relative `/api/…` address
>   again, and `groupStandingsScope` checks the tournament filter.
>
> Each new test passed on the fix and was checked against production's old code: every test about the
> bug fails there. The full suite passed in the worktree (234 files, 3,284 tests), and the new tests
> also pass on local master.
>
> **Checked live:** `sportpool.io` serves the new deployment, and `/crowd` and `/stop-participating`
> answer 401 to a signed-out caller. ⚠ **Not checked:** the dots on the page itself; that needs a
> signed-in member.
>
> ✅ **App update published 2026-12-08** (Ryan: "Publish the app update"). It carries fix 4 and
> removes the two dead calls.
> - Production branch, runtime 1.3.0. iOS group `065aade5`, Android group `07c51173`.
> - Both report commit `420f67f6` with no dirty-tree mark. They were built from the clean
>   `claude/read-bugs` worktree with its own fresh install, not the main checkout.
> - They replace `38e42aab` / `c76e411a`, which were on `2fb7d024`, the parent of these four commits.
>   So the update adds nothing else.
> - ⚠ **Not checked on a device.**

### 🟡 Showdown walk-out: Fight Night — website BUILT 2026-12-19, not live; app is a 1.4.0 store build

> Review and recommendation: `drafts/2026-12-16_showdown_walkout_review/review.md`. Announcer line bank:
> `line-bank.md` beside it (approved by Ryan, 2026-12-19, "Yes, all four"). Ryan: "I want to put the whole
> thing live" and "Yes, start" (2026-12-19), after the plan below was read back to him.
>
> **Decisions, 2026-12-19:**
> - ⚠ **Reverses "leave the two walkouts different" (2026-09-07).** One Rive file
>   (`assets/showdown-walkout-rive/`) now plays on the website, and will in the app.
> - **"Haptics, not sound" (2026-09-01) stands for now.** The sound mix is on a preview video only.
>   Whether Epidemic Sound's licence covers in-app use is unchecked, and turning sound on is Ryan's call.
> - The app needs **a new store build (1.4.0)**: Rive's player is native code, which no OTA can add. Phones on
>   1.3.0 keep the current walk-out. Most Showdown members (17 of 21) have only used the website.
>
> **Built (local commits, not pushed):**
> - `87faa883`: the line bank as a pure function (`lib/league/walkoutLines.ts`, 110 tests).
> - `68d750c4`: `GET /api/pools/:pool_id/walkout?duel=` returns the three lines for both apps. The duel
>   is read with the caller's client (the seal is RLS), the caller must be one side, and only revealed
>   picks count. The Scout route's reads moved to `lib/scouting/readDossier.ts` unchanged.
> - `bf54761f`: the Rive file takes real data (a `Walkout` view model, one animation per beat, a skip,
>   cue triggers), and `DuelsTab` opens it on Reveal. The previous corridor walk-out is the fallback
>   (no file, no WebGL2, or 8 s without starting), checked in the browser.
>
> **Checked in the browser (2026-12-19, after Ryan's `rive login`):** the walk-out plays at phone and
> desktop widths with built faces, initials, the three lines, Skip by tap, and the end card. Beats run
> on time.
>
> **Desktop (Ryan, 2026-12-19: "I like the smaller mobile one, make it the same, just use the space
> better"):** a second stage, `Walkout Wide`, is the phone stage unchanged and scaled 1.2 in an arena
> that fills a landscape window. Checked in the browser at 1280 × 800, 1600 × 900 and phone width.
> Preview: `drafts/2026-12-16_showdown_walkout_review/rive/walkout-v3-desktop.mp4`.
>
> **No red v blue (Ryan, 2026-12-20).** Each side is painted in its member's own picked colour, the pair
> resolved by `duelColourIndices`. The opponent stays the app's slate until the hit, because their colour
> would name them early. The wording is "In this corner" / "And in this corner…", and the plates say "You" and
> "Opponent" (my wording, open to Ryan). The skull Ryan saw was the vector silhouette mid-fade; it is one
> flat picture now. Previews: `walkout-v4-phone.mp4`, `walkout-v4-desktop.mp4`.
>
> 🔴 **BLOCKER: the Free-plan Rive splash.** The published file opens with Rive's splash screen, and it
> held the screen for **about 11 seconds** before the walk-out started (measured twice from play to the
> blue-corner cue: 12.1 s and 12.2 s, of which the doors are 0.7 s). That file is therefore NOT in
> `public/` or in git. Removing the splash needs the SportPool Rive workspace on a paid plan.
>
> **Left, in order:**
> 1. ⏳ **NEEDS RYAN: the Rive plan.** Then `rive . --publish` again (no splash) and copy the file to
>    `public/showdown/walkout-v2.riv`. Until that file exists, Reveal plays the corridor walk-out.
> 2. Re-check with the clean file, then with a real revealed duel.
> 3. ⏳ **NEEDS RYAN: the push.** The target is the matchweek 17 reveal, **Thu 25 Dec 11:30 UTC**.
> 4. The app: `@rive-app/react-native` + `react-native-nitro-modules`, the same file, the stray-tap fix
>    (a tap today closes the walk-out and stamps the once-only marker), then a 1.4.0 build. The API
>    deploys before any app update.
>
> **Open questions for Ryan:** a bye version (today neither app shows a walk-out on a bye, by design);
> and "No obvious habits" is line 1 for 17 of the 38 matchweek-17 walk-outs (checked read-only against
> production), because the Scout card's thresholds are strict.

### 📦 Showdown reads one matchweek, not every pick — website LIVE and app update PUBLISHED 2026-12-08

> Recommendation 4 of *SportPool data from database to screen*, **step 1 of 4**. Plan:
> `drafts/2026-12-08_all_picks_download_plan.md`. Ryan approved Step 1 ("Approve Step 1"), then said
> "Push it" and "Publish the app update". Steps 2–4 are not approved.
>
> ⚠ **First, a correction to the doc's "reading picks is 31% of database time".** That figure is
> cumulative since April. About 27 of its points come from three World Cup-era queries that no current
> code sends:
> - `select *` reads of `predictions` (15.9%, 6.3% and 4.5%);
> - their call counts didn't move between 00:40 and 00:48 UTC on 9 December.
>
> Today's `/bulk` read is 0.19%. It ran 7 times in two days. So this step pays at the next crowd, not
> now.
>
> **Why.** Showdown opens on the duel, and on both the website and the app that downloaded every pick
> in the pool for the season (`/bulk`), to draw one matchweek. In *Prem 2026/27 Showdown* that was
> 1,080 picks plus 1,060 score rows per open (around 3,800 of each by May). It is now about 110 picks
> for the week on screen.
>
> **What shipped.** Branch `claude/showdown-picks` off production, pushed `420f67f6..99eb7f48` at 01:16
> UTC on 9 December. Vercel deployment `dpl_2aktw9d7…` serves `sportpool.io`; the new route went from
> 404 to 401 (signed out).
> - **`cf6243d9`: `GET /api/pools/:id/matchweek-picks?matchweek=N`** (`lib/league/matchweekPicks.ts`).
>   - Everyone's picks once the week has locked, only your own before.
>   - The rule isn't rewritten: it feeds `computeReveal` + `gatePoolPredictions` that one week's lock
>     time, the same two calls `/bulk` makes.
>   - Same door as `/bulk`. A league admin does not bypass it.
>   - `readAllLeaguePredictions` gains an optional fixture filter.
> - **`35afad75`: website.** `duels` and `room` left the tabs that load `/bulk`; both read their week
>   through `useMatchweekPicks`. The Duel tab's own-season numbers use the viewer's own picks, which
>   the page already loads.
> - **`99eb7f48`: app.**
>   - The live sheet, the Room and the duel screen read their week (`useWeekPickLabels`).
>   - The opponent's tendencies and the rival pick'em sheet read that one entry (`useEntryPicks` →
>     the per-entry route).
>   - The unused pick-direction summary is deleted.
>   - The Room and duel screen wait for the week's picks before saying "identical sheets".
>
> **Checks.**
> - **Real data:** `scripts/verify-matchweek-picks.ts` (read-only) compared the old download with the
>   new route on all three Showdown pools in production, every member as viewer, weeks 1–16, open
>   weeks included. All **464 comparisons were identical**, at Results and Scores depth.
> - **Route tests:** 9, covering the reveal rule and the door. Letting the league admin through, or
>   removing the gate, each fails them.
> - **Guards:** they keep the website's Showdown tabs and the whole app off `/bulk`, and fail on the
>   old code.
> - **Suite:** 237 files, 3,296 tests on the branch. 243 files, 3,380 tests on local master after the
>   merge.
>
> **App update published** (production branch, runtime 1.3.0):
> - iOS group `0934a981`, Android group `1fe9939c`. Both report `99eb7f48` with no dirty-tree mark,
>   built from the clean worktree.
> - They replace `065aade5` / `07c51173` (on `420f67f6`, the parent), so they add nothing else.
> - The bundle has no `/bulk` call.
>
> ⚠ **Not checked:** the screens in a signed-in browser or on a device.
>
> ⚠ **Merging back:** local master had its own `.range()` in `lib/crews/__tests__/fakeDb.ts` (another
> session's). The merge kept master's version, and the new route's tests pass with it.
>
> **Still open** (each needs its own yes):
> - ~~Step 2: Results, Predictions and Members fetch one entry when asked.~~ ✅ Live 2026-12-09; see
>   the next section.
> - ~~Step 3: World Cup Banter reads the stored levels.~~ ✅ Live 2026-12-09, with the stored-badge
>   fix it needed first; see *🏅 The stored badges are the real badges*.
> - Step 4: a lighter `/bulk`.

### 👤 Results, Predictions and Members read one entry — website LIVE 2026-12-09

> Recommendation 4, **step 2 of 4**. Plan: `drafts/2026-12-08_all_picks_download_plan.md`. Ryan
> approved Step 2 ("Approve Step 2"), then said "Push it". Website only; no app update.
>
> **Why.** Each of these tabs showed ONE entry but downloaded every member's picks in the pool
> (`/bulk`) to find it:
> - your other entry, on Results;
> - a member's sheet when tapped, and your entries' progress, on Predictions (with two or more
>   entries, or after the deadline);
> - an admin's "View predictions", on Members.
>
> Each now reads that entry from the per-entry route, which applies the reveal gate. **Only Banter
> still loads `/bulk`.**
>
> **What shipped.** Branch `claude/one-entry-picks` off production, pushed `99eb7f48..9f6b5d68` at
> 01:36 UTC. Vercel deployment `dpl_7NkgKHYs…` serves `sportpool.io`.
> - **`27a73e58`: the per-entry route (`/entries/:id/predictions`) has `/bulk`'s door.**
>   - A member, or a super admin viewing a pool they have not joined, who reads in full.
>   - Without it, a super admin's "View predictions" would have broken: the pool page gives them the
>     Members tab.
>   - Members see exactly what they saw before.
>   - The route's first tests (10).
> - **`9f6b5d68`: the tabs**, through `useEntryPicks` (`app/pools/[pool_id]/useEntryPicks.ts`).
>   - **Results:** your other entry is read when picked in the switcher. A non-default active entry's
>     own picks are now also fetched on this tab.
>   - **Predictions, spectator sheet:** reads the tapped entry and waits for it before mounting (the
>     flows seed on mount).
>   - **Predictions, league:** a Results-depth sheet now gets the member's taps, which the old read
>     never held. This closes the "known gap" in `ProgressiveSpectatorView`.
>   - **Predictions, entries list:** counts come from your own entries, re-read each time the list is
>     shown, and taps count too. The "everyone else" count nothing read is gone.
>   - **Members:** "View predictions" reads the entry shown.
>   - **Members, Unlock (progressive pools):** offered when the current open round is submitted —
>     what the unlock route resets — instead of "has any pick".
>
> **What changes for people (measured on production):**
> - 20 of 2,210 progressive-pool entries, all from the finished World Cup, are no longer offered
>   Unlock. It did nothing for them: never submitted, no open round.
> - No league pool shows the entries list yet. Results-depth pools allow one entry, and the league
>   deadline is the season's last kickoff, so the tap-count fix first shows in May.
> - Otherwise the same picks: owners and World Cup admins already saw whole entries.
>
> **Checks.**
> - The 6 new guards and the super-admin route test fail on production's old files. A helper test
>   covers "not revealed yet" (403 `locked`) and counting taps.
> - Suite: 240 files, 3,316 tests on the branch. 246 files, 3,406 tests on local master after the
>   merge (`ce6fc79c`, clean).
> - Type errors: only the 3 pre-existing ones. The lint errors in `MembersTab.tsx` were already in
>   production's copy.
>
> ⚠ **Not checked:** the tabs in a signed-in browser.

### 🏅 The stored badges are the real badges, and Banter reads them — LIVE 2026-12-09

> Recommendation 4, **step 3 of 4**. Plans:
> - `drafts/2026-12-08_all_picks_download_plan.md` (step 3);
> - `drafts/2026-12-09_store_the_full_badge_set_plan.md`, the fix the step needed first.
>
> Ryan approved Step 3. It **stopped at its own check**. Ryan then chose "Fix stored badges first",
> approved that plan, "Run the catch-up", and "Push it".
>
> **What the check found.** On the five largest World Cup pools (651 members), Banter's
> browser-worked level and XP matched what is stored for all 651. The badges didn't, and the stored
> side was wrong:
> - `entry_xp_state.earned_badge_ids` was the slim list `lib/push/badges.ts` keeps to decide badge
>   notifications.
> - It never held **Dark Horse**: the XP calculation awards it to 2,327 entries.
> - It held a stale **Legend** on 445 entries below Level 10, left from the pre-26-July XP formula.
>
> Nothing displayed that list. The badge screens (Form tab, app analytics, profile) show the live
> calculation plus every badge ever unlocked.
>
> **What shipped.** Branch `claude/banter-stored-levels`, pushed `9f6b5d68..6dd79c69` at 03:10 UTC.
> Deployment `dpl_BgMR919z…` serves `sportpool.io`. Merged into local master (`3ca958d1`, clean;
> 3,422 tests).
> - **`b3291a9d`: badges** (`lib/badges/rules.ts`).
>   - The writer stores the full set the XP calculation already awards, plus Top Dog by today's
>     rule (`storedBadgeIds`). The slim set is only a fallback.
>   - **A badge is announced only the first time it's ever unlocked** (`badgesToAnnounce`, against
>     `badge_unlocks`, read before the ledger write; a failed read announces nothing).
>     *Disclosure gate: "We tell you the first time you unlock a badge."*
> - **`7ad73407`: Banter.**
>   - **World Cup score pools** read the stored level, XP and badges: the stored set plus every
>     badge ever unlocked, with Top Dog only while held. Badge and hot-streak lines are dated by the
>     unlock time.
>   - **Only a league pool's Banter still loads `/bulk`.** Bracket pools use the bracket picks the
>     page holds.
>   - The share picker reads your own entries.
>   - Fixed on the way: `matchScores` was missing from Banter's level memo, so a live score never
>     moved its levels.
> - **`5f93c54a`, `6dd79c69`: script fixes.** The unlock reads are paged (a 200-entry slice can pass
>   PostgREST's silent 1,000-row cap), plus a lint fix.
>
> **The catch-up** (`scripts/catch-up-full-badge-set.ts --apply`, 02:41–03:02 UTC, before the push):
> - **Badge sets updated:** 2,419 (+Dark Horse 2,327, −Legend 445, +Legend 11, +Sharpshooter 1,
>   +Oracle 1). Two failed on a momentary network error, and the rerun finished them.
> - **Unlock records added:** 2,340. Dark Horse is dated to its World Cup match (12 June to 18 July).
> - **Nothing else moved.** XP and level are unchanged: an md5 fingerprint of every row matches
>   before and after. "Needs you" badge items are unchanged at 18,309. No notification was sent: the
>   script never imports the push code.
> - **Afterwards:**
>   - all 19,940 stored badges have an unlock record;
>   - Legend is on 44 entries, none below 7,500 XP;
>   - the full simulation (3,387 entries, 0 failures) finds **0 sets to change, 0 unlocks missing,
>     0 notifications pending**.
> - **No second catch-up was needed.** No badge writer ran between the catch-up and the deploy: the
>   last write is still 9 October.
>
> ⚠ **Found on the way, not fixed:**
> - **The XP calculation can compute from a partial read without stopping.**
>   `computePoolEntryAnalytics` doesn't check its reads' errors. One dry run on a flaky connection
>   computed 48 fewer entries and a wrong set for one. The live scoring writer shares this.
> - **Top Dog's +100 XP counts in the app's analytics but not in the stored XP or on the website.**
> - **46 World Cup entries'** stored XP differs from a fresh calculation.
> - **Unlock dates before 12 July are a backfill:** 15,839 rows share one timestamp.
>
> ⚠ **Not checked:** Banter in a signed-in browser.

### 📥 The app's Activity feed stops asking about league entries — app update PUBLISHED 2026-12-09

> Recommendation 5, **step 1 of 2**. Plan: `drafts/2026-12-09_activity_without_per_entry_calls_plan.md`.
> Ryan approved Step 1 ("Approve Step 1"), then said "Push and publish". Step 2 (store the XP rows and
> serve them with the feed) is not approved.
>
> **Why.** The app's Activity feed calls `/api/pools/:id/entries/:id/analytics` once for every entry
> in every pool, and waits for all of them.
> - **When:** at app start, on every tab focus after 30 s, on pull-to-refresh, after a "Needs you"
>   action, and after every pick save. The splash waits for it when there is no cached feed.
> - **The route has no league branch.** A league entry always gets zero XP, and no league entry has a
>   badge unlock or a stored badge, so those calls never produced a feed row.
> - **What it cost (measured 9 Dec):** the busiest app route, 450 calls in about 36 hours, p50 1.2 s,
>   p95 2.6 s. Of the 106 entries held by this season's league players, 85 are league entries.
>
> **What shipped.** Commit `e40bbc47`.
> - New `mobile/lib/xpAnchors.ts`: the feed's fan-out skips pools with a `league_season_id`, and the
>   membership read loads that column.
> - No feed changes.
> - Tests (4) plus a source guard, which fails on the old `useActivity`.
> - Pushed `6dd79c69..e40bbc47` at 03:23 UTC (the website redeploy has no relevant change).
> - **App update:** production branch, runtime 1.3.0, iOS group `0649566d`, Android group `9e10992a`.
>   Both are on `e40bbc47` with no dirty-tree mark, built from the clean `read-bugs` worktree. They
>   replace `0934a981` / `1fe9939c` on `99eb7f48` and add only the four Activity files. The bundle
>   carries the new read.
> - Merged into local master (`ffea3432`).
>
> **Baseline to measure against** (24 h to 03:26 UTC, 9 Dec): **288 `/analytics` calls for 37
> `/activity` loads, about 7.8 per load.** After phones take the update, a league-only player's loads
> should make none. `/activity` also counts website loads, so the ratio is approximate.
>
> ⚠ **Not checked:** the feed on a device.

### 🎨 Customize Design (was Branded Pools): pool admins design their own pool — DECIDED 2026-12-20, mocked up, not built

> Ryan: *"I want to change the name from Branded Pools to Customize Design"*, then mockups of *"everything from
> colours, logo/picture, what the pool card will look like, what the custom design page will look like… for the
> app, Web desktop, and web mobile"*. Canvas: https://claude.ai/artifact/BNWJHX8XJdv9rsQPz1fzkP (built from The
> Road To Glory's live data). Asked whether pool admins can do it themselves: **"Yes, pool admins."**
>
> - **Decided:** a pool's own admins customize its design (logo or emoji, the name on the banner, a main and an
>   accent colour) from Pool settings, on the app, web desktop and web mobile. Today only a super admin can, from
>   Super Admin → Branded.
> - **The name** "Branded Pools" becomes **Customize Design** in the product. Public copy that says "branded" today:
>   the FAQ, Terms §7 (legal text), a Contact category, the pricing page and the upgrade blurbs.
> - **Open:** free, or Pool Plus? `MONETIZATION_V2.md` puts branding on the Pool Plus rung of the admin ladder;
>   no tier is on sale and nothing checks one. ⚠ Principle 11's spirit: whatever ships free is hard to gate later.
> - **Decided 2026-12-20: pool admins set up their own landing page** (`/play/[slug]`), its web address and its
>   prizes. Ryan, asked whether it should stay super-admin: **"Let pool admins"**. Examples:
>   https://claude.ai/artifact/VLs1cBRm4ULg5jzQKW7W7M (The Road To Glory as it is; Prem 2026/27 Showdown mid-season;
>   Office Premier League Pool with one player). The pricing page sells it as Pool Max; free or paid is open with
>   the rest of this entry.
>   - **Before admins get it, the page must stop being World-Cup-only.** Today the headline ("World Cup Pool"), the
>     kickoff countdown and the Groups → Final tracker are fixed in code, so a Premier League pool would say World
>     Cup. In the examples the words, the countdown and the progress follow the pool's competition and game.
>   - **Two fixes seen on the live page:** after the final it still says "View Live Standings" and "Watch the live
>     board as it's decided"; and white on the gold accent button reads at about 2 : 1.
>   - **Open:** the TV board (`/tv/[slug]`) finds its pool by the same web address, so it comes with the landing
>     page unless it's hidden. And the page shows members' names to anyone with the link, so members should be
>     told, or names kept to signed-in visitors.
> - **Decided 2026-12-20: how admins get there and how the page is organized.** From a **Customize Design card
>   in the pool's Settings tab** (one line on what's inside), which opens its own page. That page is **option B, a
>   short menu**: the preview, then three rows showing what's set (Logo and name · Colours · Landing page), each
>   opening a focused screen with only those settings and its own preview; "Reset to SportPool look" sits apart.
>   Ryan: **"I like option b"**. **Copy is minimal**: labels and values, no instruction lines; explanations appear
>   only when needed (an error, a confirm). Mockups: Journey and "Organize · options" pages of
>   https://claude.ai/artifact/BNWJHX8XJdv9rsQPz1fzkP.
> - **Decided 2026-12-20: a pool with a landing page can still join a crew.** Ryan: **"Yes, let them join"**.
>   Today the code refuses (`lib/crews/store.ts:355`, "This pool can't be linked to a crew") and leaves such
>   pools out of the crew's list (`lib/crews/read.ts:309`). That rule was written when only sponsor pools had a
>   landing page. It comes out when admins get landing pages, so a friends' pool never drops out of its crew.
> - **Decided 2026-12-20: landing pages are hidden from search engines by default.** Ryan: **"hide landing pages
>   from search engines by default"**. Every page under `/play` says `noindex, nofollow` (a new `app/play/layout.tsx`);
>   the marketing demo opts back in. **LIVE 2026-12-20:** `82c454fe`, pushed `d795c641..82c454fe` on Ryan's "Yes, push"; checked on sportpool.io (Road To Glory and Sargasso Sea say `noindex, nofollow`, the demo `index, follow`, other pages unchanged, robots.txt still allows `/play/`). Rollback: revert `82c454fe`.
> - **Also found 2026-12-20, open:** anyone could pose as a company or club at `/play/anything` (needs reserved
>   addresses, a report link and a take-down switch); uploaded logos aren't reviewed; the landing page has no share
>   preview of its own, so an invite shows the generic SportPool card; whether the design carries over when a pool
>   is rebuilt for next season; the emails don't use the design (a choice to make).
> - **The card, chosen 2026-12-20: "A · Full colour"** (options canvas https://claude.ai/artifact/FZGVPE1U39XPp8MaW8DsG7).
>   The whole Pools card and Home card are the pool's main colour (a gradient to a darker shade); the logo sits on
>   a white tile (an emoji on a light tile), the banner name in small capitals over the pool name; chips and numbers
>   in white on a darker strip; the **accent colour marks the picks ring and the status**. Same data as the normal
>   card for each game. Replaces today's banner-and-wash card. The design page's readability check (white text
>   ≥ 4.5 : 1 on the main colour) is what makes this safe for any colour it allows.

### 📱 The phone views of Pools and Home match their desktop views — LIVE 2026-12-19

> Ryan, after the three desktop layouts below went live with the phones left as they were: *"We just updated the
> desktop view of the pages but you didn't update the mobile web view — they should always go hand in hand."*
> **Rule from here: a website page's desktop and phone views change together** (options show both widths; the
> build and the live check cover both).
>
> **Shipped:** `d0a66bd5`, pushed `fcf15548..d0a66bd5` on Ryan's "Yes, push", Vercel success. Website only.
> - **Pools on a phone:** no gradient hero. "Your Pools" / "Where the banter begins" sits above the tab row, and the
>   count line carries the numbers ("13 pools · 9 active · 45,155 points").
> - **Home on a phone:** no gradient hero. One greeting block at every width: the member's face (48px on a phone,
>   96 from a tablet up), "Good Evening, …!", @username and the three numbers on surface tiles.
> - **Recent Activity is gone from Home at every width** (option C took it off desktop; the app's Home has none).
>   The server no longer builds it — four reads per Home load (mentions, blocks, mentioners, point adjustments) —
>   and its list, icons and types left `DashboardClient`. `viewerClock.test.ts` now pins the greeting's clock.
> - **Activity** needed nothing: its phone view was already the app's one column.
>
> **Checked live, signed in:** 375 — Home with the face (48px), no gradient, three tiles, My Pools and Matches, no
> Recent Activity; Pools with "Your Pools" and the count line; nothing wider than the screen; no console errors.
> 1440 — unchanged (face 96px, 30px greeting, Upcoming Matches). **Rollback:** revert `d0a66bd5`.
>
> ⏸ **Open:** the SportPool header and the page titles ("Your Activity", "Your Pools") clash. Options canvas
> https://claude.ai/artifact/5v4pQpwVqSbJSKkJ6jBFxV (one-colour title · header lined up with the page · page name
> in the header) — Ryan: *"I don't like any of these."* Direction to come from Ryan.

### 🏠 The website Home fits a desktop — LIVE 2026-12-19

> Ryan: "now do the same for the home page on desktop". It was already at Profile's width with the pools three
> across (Decision 22, amended 17 Dec), so only the top and the lower section were in question. Options canvas
> https://claude.ai/artifact/5WM3akJcc7HpHvrnnzGLfP; Ryan chose **C**, then amended it before it shipped: *"keep
> this, remove the RS acronym and put the user's avatar and remove the gradient background, and keep the rest of
> option C the same."*
>
> **Shipped:** `fcf15548`, pushed `8d7c2cfa..fcf15548` on Ryan's "Yes, push", Vercel success. Website only.
> - From a tablet up the greeting block keeps its words and three numbers ("Good Evening, Ryan Sousa!", @username,
>   Best Streak · Best Rank · Total Points) on the page itself: no gradient band, the tiles on `surface`, and the
>   member's own face (`PersonFace`, 96px) where the initials were — initials for anyone without a built avatar.
>   Home now selects `avatar_colour` and `avatar_build`.
> - Upcoming Matches sit in Home's grid (two across on a tablet, three from 1024px): clubs, competition, then time
>   and venue (the venue truncates, not the time).
> - **Recent Activity is no longer on desktop Home** — the Activity page holds it, and the app's Home has none.
>   `lib/__tests__/viewerClock.test.ts` now counts the phone's one list.
> - A phone is unchanged: the gradient hero with initials, Matches and Recent Activity.
> - ⚠ Seen on the way, not changed: desktop Home has no live-matches section at all (the phone's Matches block is
>   `md:hidden`), so nothing live shows there during a match. Belongs with the live-match real-time work.
>
> **Checked live, signed in:** 1440 — no gradient, built face at 96px, the three tiles, Upcoming Matches three
> across (5 cards), no Recent Activity; 375 — hero with initials, Matches and Recent Activity as before; no console
> errors. **Rollback:** revert `fcf15548`.

### 🏊 The website Pools page fits a desktop — LIVE 2026-12-19

> Ryan: "now do the same for the pools page on desktop". It was already at Profile's width, so the question was
> the layout. Options canvas https://claude.ai/artifact/UP9inibrkSUpVDCZZxzcjH (A keep the hero, three across ·
> B the app's title, three across · C a side column, two across); Ryan: **"Build B"**.
>
> **Shipped:** `8d7c2cfa`, pushed `a8326948..8d7c2cfa` on Ryan's "Yes, push", Vercel success. Website only.
> - From a tablet up the gradient hero gives way to the app's Pools title, word for word ("Your Pools" / "Where
>   the banter begins"; "Discover Pools" / "Find a pool to join"), with My Pools/Discover, Join and Create on the
>   title row. The hero's numbers move into the count line ("13 pools · 9 active · 45,155 points"; "N pools
>   found" while filtering), so nothing it said is lost.
> - My Pools and Discover lay their cards out in Home's grid (`CARD_GRID`: two across on a tablet, three from
>   1024px). Still the Pools-tab card — Decision 22 (amended) is unchanged.
> - A phone is unchanged: the hero, the tab row and one column (measured identical to the old page).
> - ⚠ At 357px the Table card's "provisional" caption truncates — as it already did at phone width.
>
> **Checked live, signed in:** 1440 — Profile's box, three columns, 13 cards, the count line as above; 375 —
> hero shown, title hidden, 343px cards, "13 pools"; no console errors. **Rollback:** revert `8d7c2cfa`.

### 📥 The website Activity page fits a desktop — LIVE 2026-12-19

> Ryan: "make it the same width as the profile page and then maybe see if the desktop web app should look
> like it fits the desktop larger view better". Options canvas https://claude.ai/artifact/XCqa6xec63vHcW5ixq9sbM
> (A matchweek grid · B feed with a Needs-you rail · C side rail, two across); Ryan: **"Build A"**.
>
> **Shipped:** `a8326948`, pushed `7735ff81..a8326948` on Ryan's "Yes, push", Vercel success. Website only.
> - The page uses Profile's box (`max-w-6xl`, 1,152px). Every group — Needs you and each matchweek — lays its
>   cards out in Home's grid: one column on a phone, two on a tablet, three from 1024px (`items-start`, so a card
>   opened with Details grows alone). Each card keeps a phone card's width (357px) instead of stretching.
> - From a tablet up the filter chips sit beside the title (they scroll with it); a phone is unchanged — one
>   column, chips sticky under Needs you, as in the app.
>
> **Checked live, signed in:** 1440 — box at Profile's left edge, three columns, chips beside the title; 375 —
> one 343px column, chips pinned at the top on scroll; no console errors. **Rollback:** revert `a8326948`.

### 👤 The website Profile becomes the app's Profile hub — ALL FOUR STEPS LIVE 2026-12-19

> Ryan: "align the web app to the mobile app Profile page … make it look better for desktop … make the
> mobile web view the same as what's on the mobile app." Options canvas
> https://claude.ai/artifact/S3rTdizA4FD6gkXNoULEHj; Ryan chose **option D** and **"Remove both, like the
> app"** (Statistics and Prediction History). Plan: `drafts/2026-12-19_profile_web_hub_plan.md`.
>
> **Shipped (step 1):** `c6e09732`, pushed `38ab7c2b..c6e09732` on Ryan's "Yes, push", Vercel success. Website only.
> - `/profile` is the hub. Desktop: the wide avatar card, four big feature tiles, four compact settings rows.
>   Phone: the app's eight tiles, two to a row. The card reads Pools · Predictions · Badges (Total Points gone).
> - Each door is its own page: `/profile/trophies`, `crews`, `account`, `notifications` (the email switches,
>   moved out of Account), `archived`, `help`. Seasons and Scouting Report show the app's SOON chip.
> - Statistics and Prediction History removed; `readProfile` no longer reads picks, fixtures and teams.
> - Old `?tab=` links redirect on the server. ⚠ The emails' "Notification Settings" link (`?tab=settings`)
>   used to land on Statistics; it now reaches Notifications.
> - Guards: `lib/profile/__tests__/doors.test.ts`. Text-size ratchet 533 → 528.
>
> **Checked live, signed in:** the hub at 1440 and 390 in dark; all eight doors link correctly;
> `?tab=settings` → Notifications with its 7 switches; Trophy Room 13 badges · 33 earned; no console errors.
>
> **Step 2 — Seasons, LIVE 2026-12-19** (Ryan: "Yes, push"): `3abab67b`, pushed `c6e09732..3abab67b`, Vercel success.
> `/profile/seasons` = the app's grouping (`lib/profile/seasons.ts`, held to `mobile/lib/profileHub.ts` by
> `seasons.parity.test.ts`) over the app's own pool cards (`lib/profile/seasonsRead.ts`). The tile reads
> "5 live · 1 finished". Checked live signed in: 6 competitions, 13 pools, no console errors.
>
> **Step 3 — Scouting Report, LIVE 2026-12-19** (Ryan: "Yes, push"): `4f1793a1`, pushed `3abab67b..4f1793a1`, Vercel
> success. `/profile/scouting` = the app's self-scout (`components/scouting/SelfScoutReport.tsx`), read by
> `readSelfScoutDossier` (`lib/scouting/selfScout.ts`), which GET `/api/me/scouting` now calls too — one read for both.
> Guard `lib/__tests__/selfScoutCopy.guard.test.ts` (the web report's sentences are the app's). Checked live signed
> in: 3 cards, 21 league pools, the app's API unchanged (200, same keys, 263 picks). All eight doors open.
>
> **Step 4 — Trophy Room, LIVE 2026-12-19** (Ryan: "Yes, push"): `bed57917`, pushed `4f1793a1..bed57917`, Vercel
> success. The app's two shelves: Podium finishes (2-1-3 podium + each finish) and Badges (where each came from;
> click → every unlock). Rules `lib/profile/trophies.ts`, held to the app's by `trophies.parity.test.ts`; read
> `lib/profile/trophyRead.ts` (podium from `readMyAppCards`, shared with Seasons). The hub tile counts titles.
> Checked live signed in: 3× 2nd, Badges · 33 (13 badges), Oracle list opens, no console errors.
>
> ✅ **THE PLAN IS DONE (all four steps live 2026-12-19).** The website Profile is the app's Profile, door for door.
> **Rollback:** revert `c6e09732` (the old `?tab=` links fall back to the tabs).

### 👤 The website Profile reads the shared pool cards — LIVE 2026-12-13

> Item 9, step 8. Ryan: "All non-archived" (which pools count), then "Push".
>
> **Shipped:** `ee979254`, pushed `4405d80c..ee979254`. Deploy `dpl_3gK6ARba…` Ready at 18:35 UTC. Website only;
> the app's Profile already reads the shared cards. Merged into local master (`186c645e`).
>
> - **Before:** the website Profile (`app/profile/page.tsx`) built its statistics with its own loops, one pool
>   after another: a member count, the entry's picks, the pool's settings, every fixture of the tournament,
>   and the entry's picks again. Two of those reads were never used (pool settings; teams and conduct), and
>   its "of N matches" count covered every tournament.
>   - It knew nothing about league pools: 0 points, rank "--", 0 predictions.
>   - It chose each pool's entry by points; every other surface chooses by rank.
>   - It counted archived pools, which its own Archived tab says don't count.
>   - It scored accuracy in the browser from raw scorelines, ignoring knockout and penalty rules.
>   - Its points left out adjustments and duel points.
> - **Now:** `lib/profile/profileRead.ts`.
>   - **Pools:** the member's non-archived pools, finished ones included.
>   - **Facts:** each pool is described by the shared card read (`lib/pools/cardRead.ts`, as Home, Pools
>     and the app use). That gives the leaderboard's points, the rank, the entry chosen by rank, entries as
>     the field, and picks made. League pools are included; Last Man Standing shows no points or rank.
>   - **Accuracy:** counts the stored per-match score types, the same rows the app's accuracy counts.
>   - **Prediction History:** reads the chosen entries' picks, the fixtures and the teams in batched reads,
>     through the owning modules (`lib/predictions/entryPicks.ts`, `lib/fixtures/worldCupFixtures.ts`).
>   - **Headline:** Pools, Total Points (leaderboard totals), and Predictions (scored, the app Profile's
>     number).
> - **Checked before pushing:**
>   - Read-only on 3 real accounts:
>     - 13 pools, 9 of them league;
>     - 5 pools with bracket pools and 2 entries;
>     - 3 progressive pools.
>
>     In each, the pool count equalled the non-archived memberships, accuracy equalled
>     `entry_match_score_summary` exactly, history equalled the entries' picks, and knockout names resolved.
>   - Local preview with made-up pools.
>   - Tests: 3,620 pass. The type check shows only the 3 known local-only FormData errors. Lint errors in
>     the page went from 21 to 0.
> - **After deploy:** the home page loads, and `/profile` and `/pools` send signed-out visitors to the login
>   page. No errors in the logs.
>
> ⚠ **Not checked:** a real signed-in Profile view. The Vercel CLI here only returns the latest 50 log rows,
> and the Vercel connector needs team access approved before it can search further back.
>
> ⚠ **The Xcode Cloud workflow "OfficePools" fails on pushes to master.** It failed on all five pushes checked
> (`7ecb1e3d`, `586e9023`, `42807899`, `4405d80c`, `ee979254`), so it predates these website changes. It's a
> GitHub status separate from Vercel. Not investigated.
>
> **App follow-ups — LIVE by OTA 2026-12-13** (Ryan: "Build", then "Publish and push"):
> - **Shipped:** `02b64afe`, pushed `ee979254..02b64afe` (Vercel Ready 19:15 UTC). OTA on runtime 1.3.0 from a
>   clean worktree: iOS group `20256849`, Android group `8db0ee7a`. Both are the newest groups on `production`,
>   at full rollout.
> - **What changed:**
>   - The app Profile's Pools count (and its Predictions sum) now uses `allPools`: non-archived, finished pools
>     included, matching the website.
>   - `usePodium` takes the caller's archived list, so the hub reads archived pools once.
>   - Removed the unused `mobile/lib/bestEntry.ts` and its test.
>   - Guard: `mobile/lib/__tests__/profileReads.guard.test.ts`.
> - **Checks:** tests 3,611 pass; app type check unchanged (7 errors, none in these files); lint clean.
>   ✅ **Seen on a device:** Ryan confirmed on his phone, 2026-12-13 ("Yep it's worked now").
> - **Merged into local master** (`93442c06`, Ryan: "Merge to local master"). Another session's uncommitted
>   edit to `mobile/app/(tabs)/profile.tsx` (two developer tiles) was saved, set aside for the merge and
>   re-applied. Its added lines are identical to before, and it is still uncommitted for that session.
> - **What Ryan's own Profile should now show** (read-only, from his account's data):
>   - App: Pools 9 → **13**, Predictions 0 → **312**.
>   - Website: **13 pools, 44,155 points, 312 predictions** (his 7 archived pools are excluded).
> - **Not tested in the simulator:**
>   - the shared iPhone 17 Pro had another session's app open;
>   - it has no SportPool Expo build;
>   - the only account with real pools to show is Ryan's, which isn't to be signed into.
>
> **Still open:** neither platform counts league picks in "Predictions", or shows league Prediction History.
>
> **Rollback:** revert `ee979254`.

### 🏅 One pool read and one set of award rules for the app — LIVE 2026-12-12

> Item 9, step 7. Ryan: "Use recommended" (award rules), then "Push".
>
> **Shipped:** `4405d80c`, pushed `42807899..4405d80c`. Deploy `dpl_Gp7BLoae…` Ready at 14:55 UTC. Website only;
> the app needs no update, because it draws whatever the route sends. Merged into local master (`843c72ce`).
>
> - **Before:** the website leaderboard and the app's `/leaderboard` route each had their own award rules,
>   reading the same stored stats (`entry_xp_state`), so they could name different winners:
>   - the website broke ties in whatever order the stats rows arrived; the app used leaderboard order;
>   - the website's Crowd Follower chip had no minimum (one match at 100% could win it);
>   - Sharpshooter was a card only on the website;
>   - two website captions were wrong: "N misses in last N+2" (invented) and "% picks against consensus"
>     (it was counting wins).
>
>   The app route also made its own reads for a World Cup pool (fixtures, members, entries, scoring rows,
>   stats rows, one match's scores) on every pool open and after every scoring broadcast.
> - **Now:**
>   - **One set of rules,** `lib/pools/awards.ts`, used by both:
>     - the better leaderboard place wins a tie;
>     - Crowd Follower needs 3+ finished matches, chip and card;
>     - Sharpshooter gets a chip, and the chip reads "Ice Cold (n)";
>     - cards read "N misses in a row", "N contrarian wins" and "Up/Down N places", with no "this matchday";
>     - no awards for bracket picker or any league pool.
>
>     The website still works its awards out in the browser, because its board takes live ranks mid-match.
>     It runs the same code.
>   - **One pool read:** the app's World Cup body (`lib/pools/worldCupLeaderboard.ts`) is built from the
>     website's cached pool read (`getPoolData`, keyed on migration 209's version), so an unchanged pool costs
>     the database nothing there. League pools keep the league engine's read.
>   - **A failed pool or members read** in `getPoolData` now throws on the cached path, rather than caching an
>     empty pool until the pool next changes.
>   - Website legend gains Sharpshooter. Corrected an out-of-date app comment: Showdown has its own board and
>     never showed awards.
> - **Checked before pushing:**
>   - Read-only on 24 production pools, old route code against new. Rows, totals, ranks, matchday MVP and
>     progress were identical in 23. In the largest (192 entries), only the order of 15 unranked 0-point rows
>     at the foot differs, which was arbitrary before too (same sort rule).
>   - Award changes are the chosen ones:
>     - the website gains a Sharpshooter chip in 21 of 21 World Cup pools;
>     - on the website, the winner changes for Contrarian King in 4 pools, Crowd Follower in 3 and Ice Cold
>       in 3 (ties or the 3-match minimum);
>     - on the app, one tie flips, and bracket picker pools lose their MVP chip.
>   - The shared pool read is 0.5–1.6 MB on the three largest pools, under the cache's 2 MB limit.
>     ⚠ **Corrected 2026-12-13 (full code review, R10-01):** that was the largest pools by entries, not
>     by bytes. Two bracket-picker World Cup pools, 8dbe7793 and b38ede4f, are over the limit on their
>     bonus rows alone (≈2.6 and ≈2.3 MB), so they are never cached.
>   - Local preview with made-up members.
>   - Tests: 3,610 pass. The type check shows only the 3 known local-only FormData errors.
>   - Guards:
>     - `awards.test.ts` (each rule; both callers must import the rules and word no card themselves);
>     - `worldCupLeaderboard.test.ts`;
>     - `stopWastedReads.guard.test.ts` and `retired-filter-guard.test.ts` (the route reads `getPoolData`,
>       never `pool_entries` itself).
> - **After deploy:** the site loads, the route refuses signed-out callers (401), pool pages send them to the
>   login page. No errors, no `pool_read_key` warnings and no "pool read failed" in the logs.
>
> ⚠ **Not checked:** a real signed-in pool page or app leaderboard call. None had arrived by 14:58 UTC.
>
> **Rollback:** revert `4405d80c`.

### 🔁 A pool page refreshes when the pool changes, not on a timer — LIVE 2026-12-12

> Item 9, step 6, part 2 of 2. Ryan: "Which ever your recommend" (build the version table), then "Apply and push".
>
> **Shipped:**
> - Migration 209 `a_pool_page_refreshes_when_the_pool_changes` applied 00:44 UTC (schema_migrations
>   `20261212004408`).
> - Code `42807899`, pushed `586e9023..42807899`. Deploy `dpl_8duqEKTo…` Ready at 00:47 UTC. Website only.
>   Merged into local master (`69611d59`).
>
> - **Before:** the website's pool read (`lib/poolData.ts`) was cached for 45 s and cleared early only by the
>   writers that called `invalidatePoolCache`. Writers that never cleared it:
>   - joining (a new member could find no entry of their own for up to 45 s);
>   - entry create, rename, retire and restore;
>   - picks submit;
>   - points adjustments, roles, fees, pool settings, names and avatars.
>
>   Shadow totals, the XP sweep and league scoring could also land *after* the clear and be cached stale. A
>   quiet pool was re-read every 45 s regardless.
> - **Now:** each pool has a version (`pool_read_version`). Fixtures, conduct and the podium raise a
>   tournament version instead (`tournament_read_version`).
>   - 42 statement-level triggers raise the right version in the same transaction as any write that changes
>     what the pool read returns. UPDATEs are diffed against the columns the read uses.
>   - The cache keys on `pool_read_key` (`"<pool>.<tournament>"`), with a 15-minute backstop for what no
>     trigger sees: `teams`, `sync_settings`, and an admin's after-the-match pick unlock.
>   - With no key, it falls back to the old 45 s by itself.
> - **Picks saves don't count.** `predictions_last_saved_at` is excluded, so a busy pool at kickoff isn't
>   re-read on every view. The page reads the viewer's own "Saved 3m ago" fresh. One viewer's seen/read
>   markers and every `updated_at` are excluded too.
> - **Proved before applying** (rolled back on production):
>   - Nine writes that must not count left both keys at 0.0.
>   - Six that must count moved only their own half, once per statement.
>   - Key read 0.58 ms. Trigger cost about 35 ms on a 4,269-row rescore, about 1 ms for one pool.
> - **After applying:**
>   - The live function fingerprints match the file (rows `bf96a4a2`, diff `80e741fc`, bump `8bdc872f`,
>     key `21499c08`). All 42 triggers are enabled.
>   - Both tables are RLS-on with 0 policies; the anon client gets an empty table.
>   - Over the API, the server client gets `"0.0"` for a World Cup pool and a league pool. Anon is refused
>     (42501).
>   - No database errors since the apply.
> - Guards: `poolReadVersion.guard.test.ts` (every table the pool read uses has a trigger or a written
>   reason; picks-save markers stay excluded; no FK) and `poolReadKey.test.ts`.
>
> ⚠ **Not checked:** a real pool page view on the versioned key (nobody had opened one by 00:50 UTC), and
> the first real bump (no writes yet). Check the production logs for `pool_read_key unavailable`, and
> `pool_read_version` for rows, after Saturday's matches.
>
> ✅ **14:58 UTC:** the first real bumps have happened (3 pools, version up to 5, latest at 13:07 UTC). There
> have been 0 `pool_read_key unavailable` warnings and 0 errors in the 15 hours since the deploy. A real
> pool page view on the versioned key has still not shown up in the logs.
>
> **Rollback:** revert `42807899` (the page goes back to the 45 s key). To remove the database side, drop the
> `pool_read_*` triggers, the five functions and the two tables; nothing else reads them.

### 🏟 A league pool skips the World Cup reads — LIVE 2026-12-11

> Item 9, step 6, part 1 of 2. Ryan: "Which ever your recommend" (push part 1, build the version table).
>
> **Shipped:** `e4b48425` + `586e9023` (comment), pushed `7ecb1e3d..586e9023`, deploy `dpl_8ShicSUk…` Ready
> 20:37 UTC, 0 errors in the next 10 minutes. Website only. Merged into local master.
>
> - **Before:** every league pool's page read (`lib/poolData.ts`) still fetched the whole `teams` table, an
>   empty fixture list, the per-match accuracy RPC, the bracket flag and the podium, then threw them away
>   (the page fills fixtures and teams from the league season). It also read `league_entry_totals` a second
>   time to put back ranks that `readEntryScoring`'s league arm already sets. That second read is how a
>   Last Man Standing rank leaked (step 3).
> - **Now:** a league pool (`league_season_id` set; all 21, and only they) skips all of them. World Cup
>   pools' teams and fixtures are read in one parallel slot after the pool row.
> - **Measured on production, read-only, old vs new:** all 21 league pools and 3 World Cup pools came out
>   identical, except `teams`/`matches` (replaced on the page) and `bpProvisionalScoring` (read only inside
>   bracket picker pools, `LeaderboardTab.tsx:227`). League pool read 620–945 ms → 244–427 ms; World Cup
>   pools unchanged.
> - **Kept:** `entry_xp_state`. Six league entries have level-1 stub rows, and the leaderboard receives the stats.
> - Guard: `lmsHasNoStandings.guard.test.ts` now holds that no second league rank read exists.
>
> **Rollback:** revert `e4b48425`. **Part 2** (the version table, migration 209) is built separately and
> needs its own apply and push.

### 📱 The app's pool cards come from the website's card read — LIVE 2026-12-11 (route + app update)

> Item 9, step 5 of 8. Ryan: "Use recommended rules", then "Push".
>
> **Rules (Ryan, 2026-12-11, "Use recommended rules"):** where the two apps disagreed, one rule each.
> - **Bracket picker progress** = bracket picks out of 92 (the app's rule). This also fixes the website. Nobody
>   sees it yet, since no bracket pool is open.
> - **Level before the first scored match** = derived from picks, the highest across the member's entries
>   (the website's rule).
> - **League cards** gain form dots and the matchweek in play (the website's rule). The in-play week wins the
>   Matchweek tile, then "Season over", then the open week.
> - "Still to pick" stays the app's own rule, now fed by the card read's answers (`bestEntrySubmitted`,
>   `openRoundUnsubmitted`, `leagueHasSubmitted`).
>
> **Shipped:** `7ecb1e3d`, pushed `27f54f5b..7ecb1e3d`, deploy `dpl_CFqcHaMc…` Ready ~13:34 UTC. Merged into
> local master (`7cac30d3`). `/api/me/pool-cards` went 404→401. The old
> `/api/users/[user_id]/home-scoring` still answers (401) and **stays until no app build uses it**.
>
> - **Before:** the app's `useHomeData.ts` (1,053 lines) made a dozen or more reads from the phone and
>   re-implemented the card rules.
> - **Now:** one request, `fetchPoolCards()` → `/api/me/pool-cards` → `readAppPoolCards`
>   (`lib/pools/appCards.ts`) → the same `readPoolCards` as the website. Options: `faceAvatars`,
>   `countFinishedPicks`, `accuracy` (Profile's accuracy and streak). The hook is now ~400 lines.
> - The archived-pool filter moved into the route (`.is('pools.archived_at', null)`).
> - New shared reads: `countBracketPicks` (`lib/predictions/pickCounts.ts`) and `readScoreSummaries`
>   (`lib/scoring/scoreSummary.ts`, now also used by the old home-scoring route).
> - Guards:
>   - `cardRead.test.ts` (19);
>   - `appCards.test.ts` (7);
>   - `appPoolCards.guard.test.ts`, which checks the wire types match field for field and that the hook has no `.from(`;
>   - `appMatchweekBlock.parity.test.ts`;
>   - `mobile/lib/__tests__/poolSummary.test.ts`.
>
> **Measured on production (read-only):**
> - **Level:** changes on 3 of 4,763 World Cup app cards.
> - **Rings:** bracket and picks rings are unchanged. All 872 bracket cards already used 92, and no member is
>   near the old 1,000-row cap.
> - **Last Man Standing:** no league entry carries `current_rank`, so no rank can leak.
> - **Sort:** league and progressive pools the member has finished now sort below unfinished ones.
> - **Test run:** six members covering every game, run as the admin client: correct results, 1.4–3.7 s from
>   a Mac.
>
> **App update (Ryan: "Push"):** production / runtime 1.3.0, commit `7ecb1e3d` on both, clean worktree, no `*`.
> iOS group `0d45f8eb`, Android `9fc759e2`. Supersedes `d7e11692`/`c2a9ab3a`. Each bundle contains
> `/api/me/pool-cards` and no `home-scoring`. ⚠ **Not checked signed in** or on a device. Xcode Cloud's "OfficePools" check fails on every app commit since 9 Dec. That is the
> Swift `ios/` app, not this. **Rollback:** republish `d7e11692` (iOS) / `c2a9ab3a` (Android), which call the old route, then revert `7ecb1e3d`.

### 🃏 One pool card read, showing the leaderboard's total — LIVE 2026-12-10

> Item 9, step 4 of 8. Ryan: "Push".
>
> **Decision (Ryan, 2026-12-10):** "They should show the same number. But each type of pool card will
> show different information because some information is not applicable to all pool types." Every card's
> points = the pool leaderboard's total, `seasonTotalPoints` (picks + bonuses + adjustments + Showdown duel
> points). The tiles stay per game (`kpiTiles`): Showdown leads with duel points, Last Man Standing has no
> points or rank, Table shows the table score.
>
> **Amended (Ryan, 2026-12-18: "Yes, show the total"):** Showdown no longer leads with duel points. The
> rank has been built on picks + duels since migration 121 (31 Aug), so duel points alone beside it
> disagreed with it. In the Prem pool, #2 had 3,000 duel points and #3 had 3,500, and the same entry read
> 7,200 on Home and 3,000 on Pools. The Showdown card's second block is now **Points**, the leaderboard
> total. Record (W-T-L) and Form carry the duel. Web and app change together (`lib/pools/appCardBlocks.ts`,
> `mobile/lib/poolCardBlocks.ts`), and the app's Profile › Seasons rows follow. Commit `38ab7c2b`, checked on
> local dev signed in (Home "7,500 pts" = Pools "#2 · 7,500 Points" = DB 4,500 + 3,000). ✅ **Website LIVE
> 2026-12-19** (Ryan: "Yes, push"): pushed `005c1235..38ab7c2b`, Vercel deploy succeeded, live Pools page
> checked signed in ("#2 of 12 · 7,500 Points · 5-2-3 W-T-L", no console errors). ✅ **App OTA LIVE
> 2026-12-19** (Ryan: "Yes, publish OTA"): production / runtime 1.3.0, commit `38ab7c2b` on both, no `*`, iOS
> group `fe3f5410`, Android `b88ef1b0` (supersede `26ec8f0e`/`f817b979`, an ancestor). Bundle: "Duel pts" = 0.
> Not seen on a device. ✅ **Fixed 2026-12-19** (Ryan: "Yes, fix it" / "Yes, push"): the web Scoring Rules tab's Showdown
> tie-breaker card said "Three a win, one a tie … everything below is the tiebreak". It now reads 1. Total points
> (picks + duel points, 500/250/250/0 imported from `duelPoints.ts`), 2. Points from your picks — migration 121's
> ORDER BY. `5a39344e`, pushed `bed57917..5a39344e`, Vercel success, checked live on Prem 2026/27 Showdown. Guard in
> `lib/league/__tests__/showdownLateJoiner.test.ts`.
>
> **Shipped:** `27f54f5b`, pushed `90534742..27f54f5b`, deploy `dpl_2mcEipdw…` Ready ~19:36 UTC. Website only
> (the app's Home card already showed this total). Merged into local master (`50fdc7b3`).
>
> - **Before:** Home and Pools each had their own ~250-line copy of the card code. Home showed picks +
>   bonuses + adjustments, Pools picks + bonuses, and neither added duel points.
> - **Now:** both call `readPoolCards` (`lib/pools/cardRead.ts`). Each page still picks its pools (Home:
>   open, not archived; Pools: not archived, now filtered before the read).
> - **Fixed on the way:** Pools' "6 of 10 picked" read 0 for any World Cup entry with an XP snapshot. Picks
>   are now head-counted only where a card shows the count. No World Cup pool is open, so nobody sees it yet.
> - **Fewer reads:** Home no longer downloads every team, conduct row and match of each shown World Cup
>   competition (unused since the cards read stored scores).
> - The confined tables go through owning modules: `lib/predictions/pickCounts.ts`,
>   `lib/fixtures/matchCounts.ts`, `lib/rounds/roundProgress.ts`.
> - Guards: `cardRead.test.ts` (11), `oneCardRead.guard.test.ts`.
>
> **Numbers that changed** (production, all pools not archived): Home 11 cards, all in the one open
> Showdown pool (up to +3,000 duel points). Pools 169 cards in 30 pools: those 11 plus 158 finished World
> Cup cards gaining their admin adjustments. One finished pool's admin added 100,000,000 points ("WINNER");
> that card now shows it, as the leaderboard already did.
>
> ⚠ **Not checked signed in.** **Rollback:** revert `27f54f5b`.

### 🧟 Last Man Standing shows no rank, on web or app — LIVE 2026-12-10

> Item 9, step 3 of 8. Ryan: "Push all of step 3".
>
> **Shipped:** `90534742`, pushed `615f1d20..90534742`, deploy `dpl_G9iXLXGH…` Ready ~14:14 UTC. App update
> (production, runtime 1.3.0, `90534742` on both, no `*`): iOS group `d7e11692`, Android `c2a9ab3a`. They
> replace `cd1db45a` / `02ce0060` (item 8). Also carries step 2's two comment-only app edits.
>
> **The leak.** LMS has no rank (survival is binary), but the engine writes `final_rank` for every LMS
> entry, in entry-id order. `readEntryScoring` nulls it for LMS; `lib/poolData.ts` then copied it straight
> back from `league_entry_totals`. That ranked LMS players in the admin member list (#N), the Banter
> sidebar's leaderboard (medals), member levels in Banter and "Drop Standings". 14 entries in 3 LMS pools
> carried a rank. The restore now skips LMS.
>
> **The buttons.** "Drop Standings" (website: empty-chat button and + menu) and "Share standings" (app:
> Banter sheet and full-screen Banter) are left out in LMS, and each handler refuses too. The full-screen
> app Banter hides its + when the menu is empty. One rule, `hasStandings(leagueMode)`, on web
> (`lib/leagueModeInfo.ts`) and app (`mobile/lib/leagueStandings.ts`); `lmsHasNoStandings.guard.test.ts`
> keeps them alike. No `standings_drop` had been posted in an LMS pool.
>
> ⚠ **Not checked signed in or on a phone.** Full-screen app Banter reads the mode from Home's pools; a pool
> Home doesn't hold keeps the action, as before. **Rollback:** revert `90534742`; republish
> `cd1db45a` / `02ce0060`.

### 🔢 Entries are counted by pool, in one read — 208 APPLIED, LIVE 2026-12-10

> Item 9, step 2 of 8. Ryan: "Yes do it in the order that it needs to be done in".
>
> **Shipped:** migration `208_entries_are_counted_by_pool` applied first (version 20261210140314), then
> `615f1d20` pushed (`bf1c536b..615f1d20`), deploy `dpl_FuG6f6C9…` Ready ~14:06 UTC. Website only.
>
> - **What:** `pool_entry_facts(pool_ids)` returns, per pool, the entry count ("of Y" in "Rank X of Y")
>   and whether any entry has scored (the Rank tile's gate), grouped by `pool_entries.pool_id`, plus an
>   index on that column. Security invoker: the caller's access rules decide what is counted.
> - **Used by** website Home (shown pools only, league gate too), the Pools list, and the app's Home
>   route (`/api/users/:id/home-scoring`). These were a count query per pool, and the website's gate was
>   a row per scoring entry, which PostgREST cuts at 1,000 without an error (largest today: 203).
> - **Same rows as the old join:** attached entries only (`member_id IS NOT NULL`).
> - Five stale comments saying `pool_entries` has no `pool_id` corrected (two in the app, comment only).
>
> **Verified:** dry run, then live after applying: 572 pools with entries, 0 mismatches against the old
> join as the service role, and 0 for three signed-in members in a dry run. Signed out gets 401
> (permission denied). Home 200, `/dashboard` and `/pools` 307, the route 401.
>
> ⚠ **Not yet seen serving a real visitor** (no calls in `pg_stat_statements` at 14:15 UTC, off-season),
> and not checked signed in. **Rollback:** revert `615f1d20`, then
> `drop function public.pool_entry_facts(uuid[]); drop index public.pool_entries_pool_id_idx;`.

### 🧹 Website Home and the leaderboard route stop reading what they throw away — LIVE 2026-12-10

> Item 9, step 1 of 8, of `drafts/2026-12-09_finishing_the_open_recommendations_plan.md`
> (recommendation 8). Ryan: "Yes push and start step two".
>
> **Shipped:** `bf1c536b`, pushed `9e60c281..bf1c536b`, deploy `dpl_4tmr1jax…` Ready ~13:31 UTC. Website
> only. Checked after: Home 200, dashboard 307, API 401.
>
> - **Home** made about seven reads for every pool a member is in, then kept only open, unarchived
>   pools. The same filter now runs before the loop. 4,835 of 4,885 memberships (99%) are in pools
>   Home doesn't show.
> - **`/leaderboard`** (the app's World Cup leaderboard) read the tournament's teams, its match-conduct
>   records and the pool's scoring settings on every call and used none of them. Removed.
> - Output identical by construction: the same filter rule, and the removed values had no reader.
>   Guard test `lib/__tests__/stopWastedReads.guard.test.ts`.
>
> ⚠ **Not checked as a signed-in user.** **Rollback:** revert `bf1c536b`.

### 📱 The app's pool screen reads less: shared entries, tabs on first open, a shared cache — LIVE 2026-12-10

> Item 8 of `drafts/2026-12-09_finishing_the_open_recommendations_plan.md` (recommendation 9, steps 2–4).
> Ryan held step 1, had steps 2 and 3 built on top of it, then said "Ship them all".
>
> **Shipped together** (`9e60c281`, pushed `e5affae1..9e60c281`; website unchanged, deploy `dpl_37VofHqe…`
> green). App update: production, runtime 1.3.0, `9e60c281` on both, no `*`, ~03:41 UTC. iOS group `cd1db45a`,
> Android group `02ce0060`. They replace `0b0158bb` / `10c8aeed` (item 7, `e5affae1`, the base).
>
> **Step 1 — one entries read, one user-id read** (`57e0c93a`):
> - Up to four tabs used the entries hook, each running three sequential reads on open and after every
>   leaderboard push. Now it is one shared react-query entry, and the user id is cached once per session
>   (`mobile/lib/appUser.ts`).
> - Both hooks keyed on the `user` object, which is new on every token refresh, so every token refresh
>   reloaded the screen. They key on the auth user id now.
>
> **Step 2 — tabs load when first opened** (`6e91d010`): only the landing tab's content mounts; the rest
> mount when first opened and stay. Page wrappers, scrolling, the collapsing Showdown header and
> `enableScreens(false)` are unchanged. A tapped tab mounts 350 ms after its slide (an iOS commit
> mid-animation freezes the pill); a swiped tab mounts at once. A spinner shows meanwhile.
>
> **Step 3 — the remaining reads on a shared cache** (`9e60c281`, `mobile/lib/screenQuery.ts`): pool detail,
> member list, rounds, scoring settings, both form-stats reads, the Fees tab and the scout report.
> - Copies share one entry; the member page and duel page no longer re-read the pool underneath.
> - Pool detail, entries, rounds, form and the scout report re-read on mount only when older than 30 s.
> - Live leaderboard numbers are patched into the cache, keeping its read time, so the stats re-read
>   after a push still happens. A message heard by several copies causes one re-read.
> - `loading` is the first load only: a re-read no longer blanks a tab.
>
> **Requests, traced through the code** (World Cup pool):
> - Opening a pool on Leaderboard: about 17–21 → 4 (5 the first time in a session).
> - A leaderboard push: about 17 → 6.
> - A token refresh: about 17 → 0.
> - Predictions + Members open, a member's page, then back: about 12 → 7 (the plan said ~5; the pool
>   screen still re-reads its header on return, kept so changes made on a sub-page show at once).
>
> ⚠ **Not checked on a phone.** No development build here. The first open of each tab now shows a brief
> spinner. Measure with the development request counter (Metro console, item 5) when a dev build exists.
>
> **Rollback:** republish `0b0158bb` / `10c8aeed`.

### 👥 Members, Needs-you items and matches leave the change feed — 206 APPLIED, app LIVE, 207 after the gate

> Item 7 of `drafts/2026-12-09_finishing_the_open_recommendations_plan.md`. Ryan: "Do all three".
>
> **Why:** the app's pool screen and member list each listened to every `pool_members` write in their
> pool. About ten of every eleven writes are read markers, so one member opening Banter reloaded the
> pool screen and member list on every co-member's phone.
>
> **Migration 206, APPLIED 2026-12-10 02:38 UTC** (version 20261210023812): a join, a leave, or a role,
> paid or payment change is sent to `pool:{id}` as `member_change {op, user_id}`. Read markers and the
> how-to-play flag never fire it. The message carries no member data (payment notes are admin-only).
> Live function matches the file (md5 `93e8439d…`). Dry run before applying, rolled back: read marker,
> how-to-play and same-role updates sent nothing; a paid flip, a join and a leave sent one each.
>
> **App update LIVE** (production, runtime 1.3.0, `e5affae1` on both, no `*`, ~02:44 UTC): iOS group
> `0b0158bb`, Android group `10c8aeed`. They replace `0234d41b` / `a3e6d8e4` (item 6, the parent). Pushed
> `9a48051a..e5affae1`; website unchanged, deploy `dpl_67wFTbXt…` green.
> - The pool screen and member list reload on `member_change`, debounced 0.5 s plus up to 1 s of jitter
>   (`mobile/lib/memberChanges.ts`).
> - Needs-you items refresh on a push while open, on returning to the foreground, and after the app's
>   own actions. Every server writer pushes right after inserting (`lib/push/badges.ts`,
>   `lib/push/deadline-warnings.ts`; no database function inserts). With push off, new items show on
>   the next foreground.
> - Both World Cup `matches` listeners are removed (nothing written since 27 July). See the World Cup
>   jobs note: build a `tournament:{id}` channel before the next tournament or any correction.
> - **No code on the website or in the app listens to the change feed any more.** The guard test
>   `lib/__tests__/changeFeedEmpty.guard.test.ts` fails if one comes back.
>
> ⚠ **Not checked as a signed-in user on a phone.**
>
> **Still to ship (one gate for 205 and 207):**
> 1. **Gate:** most app launches on this update (`eas update:insights`), and a day of
>    `realtime.subscription` empty with sessions open.
> 2. **205 + 207** (their own yes): drop all five tables from `supabase_realtime`, each refusing while a
>    subscription to it is open (202's pattern).
> 3. **Final check (the plan's correction):** Realtime's polling count stays flat over a day with
>    sessions open. If it does not, there is another fix to find.
>
> **Rollback:** app: republish `0234d41b` / `a3e6d8e4`; 206: drop both triggers and the function (in
> the file). Old clients keep working until 207.

### 💬 Chat leaves the change feed — 204 APPLIED, website + app LIVE, 205 after the gate

> Item 6 of `drafts/2026-12-09_finishing_the_open_recommendations_plan.md`. Ryan chose option (a), pool
> channels ("Go with (a)"), then "Do all three".
>
> **Why:** a change-feed listener makes the database decode every change and check it against every
> listener's access rules. The website and the app held them on `pool_messages`,
> `pool_pinned_messages`, and my own `pool_members` rows (read markers). The `pool:{id}` channel
> already carries every message and reaction (022), and only members can join it.
>
> **Option (a) over (b), with today's numbers:** the heaviest app user follows 13 pools (Home's list;
> the plan's 20 counted archived pools), against a limit of 100. (b) would have copied each message
> ~10 times (last 90 days; the plan's 29 was the World Cup average), mostly to people without the app.
>
> **Migration 204, APPLIED 2026-12-10 02:13 UTC** (version 20261210021322): every pin, edit and unpin
> is also sent to `pool:{id}` as `pin_change {op, record}`. Live function matches the file (md5
> `bc0e8868…`). Dry-run before applying, signed in as a pool admin, rolled back: 4 private sends, right
> topic. No one has ever pinned (0 rows), so it is silent for now.
>
> **Website LIVE** (`9a48051a`, pushed 02:13 UTC, `dpl_3ZbJxVw1…` ready; home 200, dashboard 307 to sign-in,
> league API 401 unsigned):
> - `lib/realtime/broadcastLease.ts` ports the app's lease. The browser client is a singleton that
>   dedupes channels by topic, so three holders of `pool:{id}` on one page would cut each other off.
> - The unread counter, the Banter tab and the pinned card lease `pool:{id}`.
>
> **App update LIVE** (production, runtime 1.3.0, `9a48051a` on both, no `*`, ~02:20 UTC): iOS group
> `0234d41b`, Android group `a3e6d8e4`. They replace `867ff6c8` / `02e2f8bd` (item 5, on `0e510e10`, the
> parent). Neither bundle contains any of the four old listener names.
> - `HomeDataProvider` leases `message_insert` on each Home pool, bumps Home's badge and announces the
>   message in-app (`lib/chatEvents.ts`).
> - The Banter hook announces a read marker when it writes one; pending actions refetch on both.
> - Four change-feed listeners are gone: `home-data-banter`, `pending-actions-banter`,
>   `pending-actions-member`, `pool-banter-read`.
> - Trade-off: reading a chat on the website no longer clears the app's dots while the app is open.
>
> **Rollback:** app: republish `867ff6c8` / `02e2f8bd`; website: revert `9a48051a`; 204: drop the trigger
> and function (in the file). Old clients keep working until 205, because the tables stay published.
>
> ⚠ **Not checked as a signed-in user** on either the website or a phone.
>
> **Still to ship:**
> 1. **Gate:** most app launches on the new update, and a day with no change-feed subscriptions to
>    `pool_messages` or `pool_pinned_messages` (`realtime.subscription`).
> 2. **Migration 205** (its own yes): drop both tables from `supabase_realtime`, refusing while any
>    subscription to them is open (202's pattern). Rollback: add them back.

### 💬 Banter on the app loads its chat once, when the sheet first opens — LIVE 2026-12-10

> Item 5 of `drafts/2026-12-09_finishing_the_open_recommendations_plan.md`. Ryan: "Push and publish".
>
> **Before:** opening a pool on the app loaded its chat twice, before anyone tapped Banter. One copy was
> for the button's unread number and one was inside the hidden sheet. That was about 22 of the ~43
> requests a World Cup pool open takes.
>
> **Now** (`0e510e10`, pushed 2026-12-10 01:56 UTC; website deploy `dpl_H4N6i7bB…` green, app-only change):
> - The Banter button shows Home's unread count for the pool, the same number as the pool card.
> - The sheet starts its chat when it first finishes opening (gorhom `onChange`), never on the tap,
>   so the load cannot stall the iOS open animation. A spinner shows while that first load runs. It
>   stays loaded after, so a reopen is instant. The first open skips the extra refresh.
> - Opening the sheet clears Home's count even when the sheet's own count is 0 (it leaves out blocked
>   members; Home's does not).
> - `pool:{id}` is held through `realtimeLease`, so one holder leaving no longer ends live chat for
>   another.
> - Development builds print one line per burst of requests to the Metro console
>   (`lib/devRequestLog.ts`). The plan said Profile › Developer; that screen had another session's
>   uncommitted edits.
>
> **App update** (production, runtime 1.3.0, `0e510e10` on both, no `*`): iOS group `867ff6c8`, Android
> group `02e2f8bd`, published ~02:00 UTC. They replace `e0089a22` / `da6310d4` (item 4, on `00f100b9`,
> the parent). Both bundles contain the new code; the production channel serves them.
>
> **Corrections to the plan:**
> - The "live bug" was not reachable from inside the app: nothing opens the full-screen Banter page
>   any more (the push tap opens the sheet). Only an outside link reaches it.
> - Small change: the button now counts messages from blocked members, as Home's card always has.
>
> ⚠ **Not checked on a phone:** neither simulator has a SportPool development build, and native builds
> cannot be made on this Mac. Guard tests pin each part of the change.
>
> **Measure:** the baseline is the 24 h before the ship, app requests only (`x_client_info`
> `supabase-js-react-native`), off-season, 3 people: 13 chat page loads (`pool_messages … limit=50`),
> 13 reaction reads, 8 member-list reads. After the update, chat page loads should come only from
> Banter opens, about one per opened sheet rather than two per pool open.
>
> **Rollback:** republish `e0089a22` / `da6310d4`.

### 📡 A fixture update goes out once per season, not once per pool — 203 APPLIED, website + app LIVE, per-pool sends still on

> Item 4 of `drafts/2026-12-09_finishing_the_open_recommendations_plan.md` (recommendation 10). Ryan:
> "Yes push and then apply the migrations".
>
> **Before:** `broadcast_league_fixtures()` (125) sent the same `fixtures_update` to every live pool
> on a season, one send per pool. On 6 Dec that was 3,679 sends for 1,485 updates; the Premier League
> has 8 live pools.
>
> **Migration 203, APPLIED 2026-12-09 20:54 UTC** (version 20261209205444):
> - The function also sends each update once to `season:{id}:fixtures`, only for seasons a live pool
>   plays. The live body matches the file (md5 `6aff98b5…`).
> - The per-pool sends stay on, so nothing an existing client hears has changed. Until they go off,
>   each update goes out one extra time.
> - A read-only rule lets any signed-in user join `season:{uuid}:fixtures`. There is no write rule.
> - The trigger is unchanged.
> - Switches in `sync_settings` (none written; absent = on): `league_fixture_broadcast_season_topic`
>   and `league_fixture_broadcast_per_pool`.
> - Before applying, a dry run on temporary copies with a recording stub in place of `realtime.send`
>   gave the right counts under every switch combination, and silence for a liveness-only stamp.
>
> **Website LIVE** (`00f100b9`, `dpl_6ZEWyVcG…` ready 20:56 UTC; Ryan: "Push it please"):
> - The Showdown duel card listens on the season topic, only while a week is in play. The pool channel
>   no longer binds fixture updates.
> - The league route sends `league_season_id`.
> - Checked: the league route still refuses unsigned calls; pages behave as before.
> - ⚠ Not yet seen: a duel card updating from a season message. The first one comes with the next
>   kickoff.
>
> **App update LIVE** (production, runtime 1.3.0, commit `00f100b9` on both, no `*`; Ryan: "Publish
> it"): iOS group `e0089a22` and Android group `da6310d4`, published 2026-12-10 ~01:05 UTC. They
> replace `fe2b0630` / `3afdfd78` (on `55f5c3a1`, an ancestor; only item 4's 8 app files changed).
> - The match feed and the live duel listen on the season topic. The duel falls back to the pool
>   topic when a cached league payload has no season id yet.
> - Checked: both bundles carry the season topic; the production channel serves the new groups.
> - ⚠ Not yet seen on a phone: a score arriving through the season topic.
>
> **Still to ship:**
> 3. **Gate:**
>    - the website live 48 h;
>    - most app launches on the new update, on both platforms;
>    - a full weekend of both sends with matching counts.
>
>    Then a settings write turns `league_fixture_broadcast_per_pool` off. That write is its own yes.
> 4. **Weeks later:** a cleanup migration removes the per-pool loop.
>
> ⚠ **Not yet seen:** a real season send. There was no fixture movement in the 24 h before the apply.
> The next kickoff is Fri 11 Dec 19:30 UTC (Premier League: Sat 12 Dec 15:00). Count with 203's VERIFY
> query: the season count should equal the number of different updates.

### 🔑 One sign-in check per API call, not two — LIVE 2026-12-09

> Item 3 of `drafts/2026-12-09_finishing_the_open_recommendations_plan.md` (recommendation 11). Ryan
> skipped the signed-in test-account check, then said "Yes push".
>
> **Before:** every website API call ran two sign-in lookups against Supabase Auth: one in the
> proxy (`updateSession`) and one in the route itself.
>
> **Now** (`57bf37a3`, `dpl_5AvVhkSu…` ready 20:49 UTC):
> - In production the proxy skips its lookup for `/api/*`, through `lib/proxyApiSkip.ts`.
> - The route's own check stays, and it refreshes an expired token itself. Route handlers can set
>   cookies.
> - The decision reads only the path and the server's own environment, never anything the caller
>   sends.
> - Wherever the tester gate is on (the dev preview with its allowlist), API routes still go through
>   the proxy as before.
>
> **Checked:**
> - Unit tests (7) pin the rules.
> - A local run with production settings behaved as before.
> - On production after the deploy:
>   - an unsigned API call gets the route's 401;
>   - pages still redirect to `/login`;
>   - the harness still returns 404;
>   - signed-in API calls return 200 (Activity, home scoring, crews, avatar);
>   - the only 4xx responses on the new deployment were my four probes.
>
> **Baseline to measure against:** about 758 `/auth/v1/user` lookups in the 24 h before the deploy,
> all from the server.
>
> ⚠ **Not checked:** a cookie token that had expired, refreshed by a route. The route's client
> refreshes it before checking, and no member has been refused since the deploy.

### 📦 A league pool's all-picks download skips the World Cup path — LIVE 2026-12-09

> Item 2 of `drafts/2026-12-09_finishing_the_open_recommendations_plan.md` (recommendation 4, step
> 4). Ryan asked what it saves; the answer was "honestly, not much today". Then he said "Yes push".
>
> **Before:** a league pool's `/bulk` went through the World Cup path first: the cache switch, the
> pool read twice, the entries read twice, and a World Cup picks read that always came back empty.
> The league reads then ran one after another.
>
> **Now** (`7d0ac13d`, `dpl_8ib2kyqL…` ready 18:00 UTC), in `lib/pools/bulkResponse.ts`:
> - the entries are read once, by `pool_entries.pool_id`;
> - everything else is fetched together;
> - the reveal gate and response keys are the same. Older app builds still read `predictions` and
>   `outcomes`, and league Banter reads `matchScores`;
> - World Cup pools are unchanged.
>
> **Checked:**
> - `scripts/verify-bulk-lighter.ts` ran 105 comparisons (every member as viewer, plus a super admin,
>   across all 21 league pools; 89,882 rows): 0 differences.
> - Database requests per call fell from 10.07 to 6.07.
> - A route test pins the reads and the gate.
>
> **Scale:** about 5 calls a day today, from league Banter on the website and old app builds. The
> saving is wait time and growth, not database load.
>
> **Dropped from the old plan:**
> - "Stop sending `matchScores`" (league Banter needs it).
> - "Chunk by 200" (the largest pool still calling `/bulk` has 12 entries).

### 🔒 The pool page stops sending members' email addresses — LIVE 2026-12-09

> Item 1 of `drafts/2026-12-09_finishing_the_open_recommendations_plan.md` (from recommendation 8 of
> *SportPool data from database to screen*). Ryan: "Yes start and work though each of these items",
> then "Yes please push to production".
>
> **The leak.** `getPoolData` (`lib/poolData.ts`) selected `users.email` for every member with the
> admin client. Its result goes into `PoolDetail`, a client component, so every viewer's browser
> received every co-member's address, and the 45-second cache held them. Nothing on the page used it.
>
> **Fix** (`45f5a782`, `dpl_7jvzebKu…` ready 17:46 UTC):
> - the field is dropped from the select and from the two page types;
> - the analytics route's member read, which only counts entries, drops it too.
>
> **Checked.** Old and new reads were run side by side on the five largest pools (192, 156, 12, 10
> and 10 members). They are identical apart from the field. The largest pool used to send 192
> addresses, and the new read carries no email-shaped string. Guard test
> `lib/__tests__/poolDataNoEmail.guard.test.ts` fails on the old select.

### ✅ Presence keeps its heartbeats and leaves the change feed — DONE 2026-12-09

> Recommendation 6 of *SportPool data from database to screen*, which is also step 2 of
> recommendation 2. Plan: `drafts/2026-12-09_presence_off_the_change_feed_plan.md`. Ryan chose
> "Keep heartbeats (Recommended)" over the doc's Realtime Presence, then said "Push", then "Apply
> the migration".
>
> ⚠ **This departs from the doc**, which said to move presence to Realtime Presence. Presence ran on
> Realtime Presence until 9 June (`b9a6cf8c`) and moved to heartbeats after iPhone Safari bugs: a
> suspended page kept a dead websocket that looked open (`153777a5`, `048b104f`). A change-feed
> listener was added on top for instant dots (`6aa34ba1`). Supabase also caps Presence at 50 messages
> a second per project on Pro with the spend cap.
>
> **Where the cost was** (all database time since April: 24,391 minutes). Heartbeat writes: 3.68
> million, 111 minutes (0.46%). The 10-second read: 143,549 calls, 9.2 minutes (0.04%). Change-feed
> decoding: 5,933 minutes (24.3%), of which presence was 64% of the writes on 2 September. Today it is
> near zero (2 people in 21 hours); this readies the next crowd moment.
>
> **Step 1, live** (`ae425546`, pushed `0cb34f47..3e9194db`, `dpl_EKdg4QiC` at 04:17 UTC).
> - The website's `user-presence-changes` listener and its member cache are gone. Dots change on the
>   10-second read, up to 10 s later instead of within a second.
> - That read asks only for members online now (`user_presence!inner`, active, seen in the last
>   60 s). Checked on production against SQL.
> - Guard test `components/presence/__tests__/presenceNoChangeFeed.guard.test.ts` fails on the old file.
> - The live bundle has the new filter and no listener. No app change: the app only writes heartbeats.
>
> **Step 2, applied 14:33 UTC** (version `20261209143344`, `presence_leaves_the_change_feed`):
> migration `202_presence_leaves_the_change_feed.sql` dropped `user_presence` from
> `supabase_realtime`. The feed now carries 5 tables: matches, pool_members, pool_messages,
> pool_pinned_messages, user_pending_actions. Its guard found 0 subscriptions to the table, and 0 in
> all, before and after. Heartbeats still write to the table; Realtime no longer decodes them.
> Rollback: `alter publication supabase_realtime add table public.user_presence;`.
>
> ⚠ **Not checked:** the dots in a signed-in browser.

### 📥 The Activity feed's XP rows come from the server — LIVE 2026-12-09

> Recommendation 5, **step 2 of 2**. Plan: `drafts/2026-12-09_activity_without_per_entry_calls_plan.md`.
> Ryan asked "why don't we finish recommendation 5 step two?", then said "Apply 201", "Run the
> backfill", "Push it", "Publish the app update", and "Push it" for the zero-XP fix.
>
> **Why.** After step 1 the app still called `/analytics` once per World Cup entry, only to rebuild
> the feed's "+XP" and badge rows. The scoring path already worked those events out when it stored
> each entry's XP, and threw them away.
>
> **What shipped.**
> - **Migration 201** (applied 03:37 UTC): `entry_xp_state.xp_events`, the XP events behind
>   `total_xp`. The scoring path now stores them.
> - **Backfill:** `scripts/backfill-xp-events.ts`, silent, writes only that column. It wrote only
>   where a fresh total matched the stored one. Result: all 3,341 entries, 282,655 match rows and
>   88,679 bonus rows; `updated_at` untouched.
> - **`/activity?v=2&xp=1`** returns `xp_items` (`lib/activity/xpRows.ts`) with the phone's ids,
>   titles and links. A badge row takes its real unlock time unless that's the 12 July backfill.
> - **The app** (`55f5c3a1`, iOS `fe2b0630` / Android `3afdfd78`) uses `xp_items` and skips the
>   membership read and the fan-out. With an older server it builds the rows itself as before.
> - **All or nothing:** while any of a player's entries with XP has no stored events, the server
>   sends nothing and the app builds the rows itself.
>
> **Checked.** The full comparison: all 524 World Cup pools, 3,978 entries, 382,076 rows. 3,970
> entries are identical apart from badge dates; 4,958 badge rows now carry real unlock times. The
> other 8 are Top Dog holder differences and one Legend.
>
> **⚠ A gap found after the push, fixed (`0cb34f47`, live 04:09 UTC).** The scoring path never stores
> events for an entry with no picks or for a bracket entry. 559 never-played World Cup entries and
> 998 bracket entries, all with zero XP, held **1,439 of 4,485 players** on the old path. Zero stored
> XP now counts as no events: **49 players** remain on the old path, none with the app. They own the
> 46 out-of-date entries (below) and three like them. Ryan chose not to fix those 46.
>
> **Also fixed:** the backfill's "already stored" check compared JSON text, but Postgres reorders
> jsonb keys, so it never matched (`99d625cb`).
>
> **To measure:** `/analytics` calls per `/activity` load against step 1's baseline of 7.8.
>
> ⚠ **Not checked:** the feed on a device.

### 🟡 League matches in the RN app — BUILT 2026-09-02, ✅ DEPLOYED 2026-09-11 (app: runtime-1.2.0 OTAs from 2026-09-28)

> Added 2026-09-02. **Ryan confirmed it rendering on his device in the Expo dev app.** Full detail,
> including what is *not* claimed, in *📱 The RN league build → What landed on 2026-09-02*. Commits
> `7b2e8a6` · `5cab382` · `e0ddc21` · `b147948` · `05f99de` · `199fa31`, merged at `8c42d1d`.

- **Three silent blanks, one cause.** All three mobile match surfaces read the `matches` table; a
  league fixture is not in it and never will be. Results said **"No Matches"** over a 380-fixture
  season, Home said **"0 matches today"** on a ten-game Saturday, a tap said **"Match not found"**.
  None raised an error.
- **`GET /api/users/[user_id]/fixtures`** — on `getLeagueSeasonCached`, shaped by `fixtureToMatch`.
  ⚠ It exists for the **shaping**, not for RLS: the calendar tables are world-readable
  (050:383-386); the club fields are positional, so a mis-mapped key renders "TBD" with no crest
  rather than throwing.
- **It fixed the web too.** `status_detail` + `original_kickoff_at` were hard-coded `null` in
  `fixtureToMatch` since it was written, and `getMatchStatusBadge` keys on exactly those two — so **a
  postponed league fixture rendered its kickoff time as though the game were on, on both surfaces.**
- **`mobile/` has tests for the first time** — 26, six of them World Cup regression guards, reachable
  because the list logic moved into two files with no React Native imports.
- **The Results `ScrollView` is now windowed in rows**, grown outward from the live/next section,
  `ROW_BUDGET = 120` chosen so a 64-match World Cup list still renders whole.
- ⚠ **Read-only by decision** — the Pick'em screen was reverted (*Decision 14*). League pushes still
  dead-end. No formal device QA beyond Ryan's look.

### 🟡 Showdown, end to end — BUILT 2026-08-30 → 2026-09-02, ✅ DEPLOYED 2026-09-11

> Added 2026-09-02. **~150 commits in four days**, and this document had no entry for any of it. The
> 2026-08-28 audit described a league backend with no front end; that is no longer the shape.

> ⚠ **2026-10-04: the heading was stale** *(corrected the same day)*. **Showdown is live**, on
> production since 2026-09-11, with a real 3-member pool since 2026-09-25. The draw rule has also changed. See **2026-10-04 — the draw waits for the pool**
> at the end of this section.

- **The duel is the page.** One-page layout is the default (`?layout=tabs` rolls it back), headed by
  a persistent `ShowdownBand` shell that survives every surface and collapses on scroll.
- **The sealed draw, and a reveal worth waiting for.** You cannot see your opponent until you press
  Reveal; the reveal is a **one-way door**; it holds a day after the last game (129) and lands at a
  watchable hour (128). `DuelRevealCeremony` + `DuelRevealCorridor` are the walkout — out of the
  tunnel, then 0-0 and a clock to the first game.
- **A duel is worth half a perfect week** (121) — 500/250/0, replacing 3/1/0, and duel points now
  feed the **season leaderboard** rather than a side table.
- **The recap** — `DuelRecapSheet` + a decision page: the news headline, the banter quote (their last
  word before kickoff), four lines on what decided it, shown once (122).
- **Live without a deploy.** Migration **126** lets the engine score a live fixture without waiting
  for one; **125** has the match tell the pool it moved, over broadcast; `/api/pools/[id]/duel-live`
  is a purpose-built delta so the duel card's numbers move during a match instead of freezing at page
  load. **124** is a SQL aggregate for the season charts — written the right way round.
- **Banter became its own surface**, not a sheet — a floating button with an unread count, the page
  frozen behind it, and the keyboard problem solved by moving the *page* rather than the sheet.
- **Avatars, partially.** `components/ui/Avatar.tsx` is the shared circle, hashed from `user_id` so a
  person is the same colour in the chat and on the card; faces are on the pool cards and the duel.
  ⚠ This is **not** *Avatars v1* — there is still no Storage bucket, no `avatar_url` column and no
  upload. It is the initials-and-gradient half, done once instead of four times.
- **Last Man Standing** — the pick remembers the fixture it was judged on (115), and the card leads
  with the week **in play** rather than the week open.
- **A tester gate in the app, not at the edge** (`lib/testerGate.ts`) — dev.sportpool.io shares the
  **production** Supabase project, so an unrecognised signup would create pools in the live database.
  The load-bearing line is that it **refuses to arm on production** whatever the env var says.
- **Verification:** the suite is **1,178 tests across 82 files, all green** (was 625 on 2026-08-28),
  including new guards `denyAllTables.guard.test.ts`, `duelPoints.guard.test.ts`,
  `bandStateOrder.guard.test.ts` and `duelRecap.guard.test.ts`.
- ⚠ **What "built" does not cover, and it is the same caveat every time:** none of it has been
  exercised by a member, because none of it is deployed. *(2026-10-04: deployed 2026-09-11, and
  members have used it since; see 2026-10-04 below.)* The three things this section is *known* to
  be carrying are **R21** (the deploy gap), **R23** (the read path) and the 121-vs-`DuelsTab` scale
  mismatch that is live in production right now.

#### 2026-10-04 — the draw waits for the pool (`fdc1ba73` and the copy `11ae5f9a`, deployed 2026-10-04; migrations 164 and 165 applied)

**What was wrong.** Ryan's own pool, *Prem 2026/27 Showdown*, chose matchweek 6 as its start. It was
drawn and revealed the moment the second member joined (2026-09-25). KevC joined on 2026-10-04, six
days before matchweek 6 locks, and got no matchweek-6 duel. Until 164, every later joiner was shut
out of the week the pool was created for. The rule that replaces this is *Decision 15 → Amended
2026-10-04*.

**Built, and verified.** In each case I name who checked it.

- **Draws are stored.** `league_duels.drawn_at` is stamped once, by a one-minute cron, when a week's
  reveal passes. A stamped duel stays visible even if the reveal clock later moves, which closes the
  re-seal hazard 138's header warned about. *I checked read-only in production 2026-10-04:* the column
  exists and 45 duels carry a stamp, matching the commit's before/after count. *Not verified by me:*
  that the cron job exists, because the `cron` schema is not reachable read-only from here. No reveal
  has passed since 164 was applied, so the stamp is **unexercised**. Its first live run is Ryan's
  matchweek 6, at Fri 9 Oct 11:30 UTC. Check that those rows have `drawn_at` after that time.
- **The round-robin remembers who has met.** Each undrawn week takes the circle round whose pairs have
  met least. A round repeating last week's pair, or last week's bye, loses the tie-break. Then comes a
  per-pool hash, never `random()`. *I read Ryan's pool's provisional matchweeks 6–15 from production.*
  No pair and no bye repeats in consecutive weeks, and each 3-week pass is a full round-robin.
- **The first draw is per pool** (`league_showdown_first_matchweek_for`, `league_duel_reveals_at`,
  164). *I checked in production:* the function answers 6 for Ryan's pool, and its matchweek-6 reveal
  is `2026-10-09 11:30 UTC`.
- **165: the stored start week is the answer, not an input.** 164 re-derived it from the fixture
  list, so a kickoff moved earlier could drop a week whose provisional rows would still be scored. *I
  checked in production:* both seeded pools are backfilled to matchweek 2, and Ryan's is 6.
- **Create route** (`app/api/pools/create/route.ts:302-337`). It stores every Showdown pool's start
  through the same SQL function, so a week whose draw has passed rolls to the next one. ~~Committed,
  not pushed.~~ **Deployed 2026-10-04:** `origin/master` is `11ae5f9a`, and Vercel production
  `dpl_GNdVmRRjNuWLiwKJUrBMfPc3aB7R` is READY at that sha (Vercel API, checked by me). *(Production
  moved on to `2265c5d9` at 23:11Z, which still carries it.)* It is unexercised
  until a Showdown pool is created inside a draw window. See **R37**.
- *Per the building session, not re-run by me:* both migrations were hash-checked against these
  files, and `scripts/verify-showdown.ts` passed after its rewrite for 164/165, 500/250/0 and the 075
  entry cap.

**Found: migration 138 was never applied.** From 2026-09-07 until 164, production ran 137's throwaway
hold of **6h46m58s**, not the 24h Ryan chose (129, 2026-09-01). 164 restores 24h. *I confirmed it
independently.* 164's backfill stamped *Showdown Duels* matchweek 6 at `2026-09-21 00:07:59 UTC`.
That is 6h46m59s after matchweek 5's `ranks_snapshot_at` (`2026-09-20 17:21:00`). Under 24h, the same
row now computes a reveal of `2026-09-21 17:21`. So the 24h that *Decision 15* gate-checked on
2026-09-28 was not what production was running. The member copy said **two days** throughout (**R38**).

**Ryan's pool, by his choice.** Matchweek 6 was redrawn. 164's backfill deliberately left it
unstamped, which re-sealed the old pairing. It reveals **Fri 9 Oct 11:30 UTC** with **IZZETmagic v
KevC and mhcaldwell11 on a bye** (*checked in production:* the rows are unstamped, and the entries
resolve to those usernames). The redraw mints new duel ids, so the walkout plays again.

**Still owed.**

| | What | State |
|---|---|---|
| **(a)** | Push `fdc1ba73`, so the create route matches 164/165 | ✅ **Done 2026-10-04, on Ryan's approval.** `origin/master` is `11ae5f9a`. The push carried `fdc1ba73`, `a62e09fa` (this programme's edits) and `11ae5f9a` (the copy), plus two other-session commits Ryan approved in the same push: `30d230d6` (mobile sign-out) and `8dc59ea3` (the password-reset plan). Production `dpl_GNdVmRRjNuWLiwKJUrBMfPc3aB7R` is READY and aliased to sportpool.io. **R37**'s main case is closed |
| **(b)** | The create wizard shows each start week's draw time (web `components/pools/CreatePoolModal.tsx`, RN `mobile/app/create-pool.tsx`) | ⛔ **Still blocked** (`git status`, 2026-10-04). Another session's uncommitted edits to both files are still in the tree. Since the deploy, what this item prevents is **live**: a late creation is moved to the next week, and nothing says so at creation. Pool Info states the true start afterwards (**R37**, now 🟡) |
| **(c)** | ~~Duel-tab copy for a pool still filling up, and for a member who joined after a draw~~ | 🚫 **Dropped by Ryan, 2026-10-04 (relayed by the coordinator; I did not see the call). Not owed.** No new Duel-tab states, and no *"you joined after this week's draw"* line. *His reason: the existing sealed phase already covers both.* I checked it against the code. The phase function sends a member with no live duel and a sealed week ahead to `sealed`, with that week's countdown (`lib/league/duelPhase.ts:249-256`). After a draw, a late joiner therefore counts down to the first week they are actually in. 164 gives the sealed card the pool's own clock: `league_first_sealed_matchweek` asks `league_duel_is_revealed`, and for the pool's first duel week it has no predecessor to wait on (`lib/migrations/164_the_draw_waits_for_the_pool.sql:381-420`). So a forming pool counts down to its own first draw. The web band says as much: *"a pool mid-season and a pool that has never played land on the same screen"* (`app/pools/[pool_id]/DuelsTab.tsx:1262-1264`). A pool with no visible duel rows gets the empty state (`DuelsTab.tsx:1019-1032`), whose copy `11ae5f9a` changed. *Read in code, not exercised.* ⚠ The empty-state line the drop leans on was slightly wrong. *"Everyone in the pool by then gets an opponent"* is false in an odd-sized pool, where one member sits out each week, as Pool Info itself says (`lib/leagueModeInfo.ts:152-153`). It is **fixed in `1975b699`** (*"everyone in the pool by then is in it"*), ~~which is committed and **not pushed**, so production still shows the old line~~ **on production since 2026-10-04 23:11Z** (`dpl_B3ZDxGLYtvAWR1B1WzF7XqMhoTMG`, READY at `2265c5d9`, aliased to sportpool.io; corrected the same day). It is web only: the line is in `app/pools/[pool_id]/DuelsTab.tsx:1027`, and the app has no copy of it, so no OTA is owed for it. The guard does not cover it |
| **(d)** | Replace Pool Info's *"the whole season is drawn when the pool is created"*, which is false for any pool that grew | ✅ **Done in `11ae5f9a`**, across every surface that carried it, with the guard rewritten. Live on the web, and in Pool Info on both surfaces. The app's four bundled surfaces wait on an OTA that nobody has published (**R38**) |

### Shadow read-path cutover — all 623 pools `Infra` `Scoring` — SHIPPED 2026-07-28/29
> Added 2026-07-30. **This document had no entry for it** — the largest change since the podium
> remediation, recorded only in passing inside other items. It is what makes several older statements
> in this programme read the wrong way round (see **Gate B**, **R4**, delivery step **3a**).
- **What changed:** every web and RN read path now goes through `lib/scoring/readSource.ts`, and
  `sync_settings.shadow_read_enabled_pools` is an **explicit list of ~623 pool IDs** (prod-verified
  2026-07-30) — was `[]` on 2026-07-26 after the 07-20 rollback. **`prod_scoring_enabled` is still
  `true`**, so both engines compute; **shadow is what members see.**
- **Landed with it:** migration **037** (SQL aggregation) and the `/live` delta — 12,683 kB → 33 kB;
  the C1 `point_adjustment` fix in both the finalizer and the reconciler (one member's 223 points);
  all 164 point adjustments verified; migrations 027/028 moving the podium into SQL (**R4** closed).
- ⚠️ **What "verified" does and does not cover here** *(inherited from the cutover's own record, not
  re-tested on 2026-07-30)*: a green build is not a browser, and the `/live` merge cannot be exercised
  until a match is actually live — 19 unit tests stand in for it. Rollbacks live in
  `drafts/2026-07-29_*`.
- **Why it belongs in the record and not only in the engine register:** three separate entries in this
  document were written on the assumption that shadow reads were off. Anything that changes *which
  engine a member reads* changes where every future scoring fix has to land.

### Podium bonus remediation `Scoring` `Bug` — SHIPPED 2026-07-21
> Added 2026-07-26. This incident and its remediation were **missing from this document entirely** —
> the largest scoring correction the product has run, absent from the single source of truth. R4
> depends on it.
- **What broke:** the tournament podium was scored off `tournament_awards` (empty) plus, in progressive, a phantom cascaded bracket. **669 podium bonus rows / ~324,375 pts owed**, concentrated in **~73 pools**; 50 saw rank changes and **13 changed their #1**. `full_tournament` was always correct.
- **What shipped:** `lib/podium.ts` is now the single owner — `resolveActualPodium()` derives the podium from the completed final / third-place matches with `tournament_awards` demoted to an optional admin override, and `resolveEntryPodiumPick()` dispatches on a **required** mode discriminant (no default). Commit `ea8d9da`, deployed, then a full re-score over all **524 classic pools**. Final audit `ADD=0 / REMOVE=0` on all six lines. Rollback snapshots `_podium_before_20260721` / `_pool_entries_before_20260721` left in place.
- **Landed with no comms, by decision.** Runbook + full evidence: `drafts/2026-07-21_podium_remediation_runbook.md`. Re-audit with `npx tsx scripts/audit-podium.ts`.
- ⚠️ **Two live consequences:** (1) the shadow engine still carries the **pre-fix** podium logic — see *Shadow scoring engine* and **R4**; (2) the re-score is what *surfaced* the Delete Pool data loss (one pool's predictions had already been destroyed, so 26 members correctly zeroed and were restored from snapshot) — see **R1**.
- **Lesson worth keeping:** prod↔shadow parity was blind to this, because shadow carried a hand-fork of the same bug. Parity between two implementations is not an oracle; validate against the domain.

### HTTP security headers + security.txt `Infra` — SHIPPED 2026-07-11
- **What:** production HTTP hardening in `next.config.ts` `headers()` — `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=()/microphone=()/geolocation=()` on all routes; `X-Frame-Options: DENY` + CSP `frame-ancestors 'none'` on everything except `/tv/*` (frame-exempt via `/((?!tv/).*)`); plus a `security.txt`. Commit `d6d6042`, verified live on sportpool.io.
- **Watch for:** new embeddable surfaces must be added to the `/tv/*` negative-lookahead or they'll be frame-denied; `camera=()` will silently block future in-app photo *capture* (Avatars) until `camera=(self)` is allowed.

---

## 🔥 Now — active, can't wait

### Account deletion destroys everything before it checks `Bug` `Data-loss` 🔥
> ⚠️ **Retitled 2026-09-02. The Delete Pool half of this item is DONE** — the button is gone from
> web (`app/pools/[pool_id]/admin/SettingsTab.tsx:1297`) and mobile
> (`mobile/components/pool-detail/SettingsTab.tsx:128`), replaced by a reversible archive
> (migrations 040/041/044, routes `/archive` and `/restore`), which is exactly the *archive, not
> delete* decision of 2026-07-25. **R1 is closed.**
>
> ✅ **2026-10-04: the fix below was made on 2026-09-02 (`6aa2831`) and has been on production since
> 2026-09-11 (R22).** What remains of this item is R22's two stated gaps: the check-then-act is not
> transactional, and this door still hard-deletes (Gate A2). It still sits in 🔥 Now, and the count
> of 6 is unchanged by this pass.
>
> 🔴 **What is left is the third bullet below, and it is a five-line fix that nobody has made.**
> `app/api/account/delete/route.ts` destroys match scores, bonus scores, predictions, group
> predictions, special predictions, player scores, entries and memberships at **lines 36–85**, and
> only asks *"do you still administer a pool?"* at **line 94** — returning 400 **after** the
> destruction. A pool admin who tries to delete their account keeps the account and loses every
> prediction and every score in every pool. It also **bypasses `retired_at` entirely**, so R12's soft
> delete does not defend this door. **Move the ownership check above line 36.** Tracked as **R22**.
>
> The original item is kept below as the record of the incident it came from.

#### *(historic)* "Delete Pool" destroys every member's predictions
- **Is:** `app/pools/[pool_id]/admin/SettingsTab.tsx:232-302` runs five un-transactional PostgREST deletes from the **browser**, predictions first. An RLS asymmetry makes it catastrophic: `predictions` DELETE is `is_pool_admin(pool_id)` (an admin can delete **everyone's**) while `pool_entries` has **no** admin DELETE policy, so step 2 silently deletes only the admin's own entry and **returns no error**. Any abort after step 1 leaves the pool alive with every member's predictions gone.
- **Impact:** **6 pools / 41 entries already destroyed**, the earliest in June — this has been happening quietly for weeks. **Pools with an admin, one click away: 458 or 535** — 458 comes from the 2026-07-21 draft, 535 from a 2026-07-30 re-count (distinct `pool_id` with a `role='admin'` row). ⚠️ **The methods differ and the earlier one was never written down; both are recorded until someone reconciles them.** Risk is elevated post-tournament, when people tidy up pools.
- ⚠️ **There is a second door, on mobile (added 2026-07-26; line corrected 2026-07-30).** `mobile/components/pool-detail/SettingsTab.tsx:223` runs its own `supabase.from('pools').delete().eq('pool_id', …)` — a different shape (one statement, relying on FK cascades) reached from the same admin Settings screen. It is **not** covered by the zero-deploy mitigation below, and "remove Delete Pool from admins entirely" is therefore **two** removals, not one. Whether the cascade completes or errors depends on FK definitions that are prod state — unverified.
- **Also:** `app/api/account/delete/route.ts` deletes predictions/entries/memberships across all pools at lines 33-85, then only checks "are you still a pool admin?" at line 90 — a pool owner who tries to delete their account keeps the account and loses everything everywhere.
- **Zero-deploy mitigation (verified safe, policy has one consumer):** `drop policy "Pool admins can delete predictions" on predictions;` → the **web** button then fails loudly having destroyed nothing. It does not touch the mobile path, which deletes `pools` rather than `predictions`.
- **Proper fix:** server-side transactional delete (single Postgres function / soft-delete), move the account-delete guard to the top, add real `ON DELETE CASCADE`, and an alarm for non-`bracket_picker` pools with submitted entries but zero predictions.
- **Detail + full evidence:** `drafts/2026-07-21_delete_pool_data_loss.md`
- **Decision 2026-07-25:** the fix is **archive, not delete** — Delete Pool is removed from admins entirely, replaced with a reversible archive that keeps history; true deletion becomes a support action. Rationale: it destroys *other people's* data irreversibly on one person's tap, and once Crews keep history (*Project: Multi-sport platform → Decision 1*) it erases part of the crew's permanent record for everyone in it.
- **Status:** documented only, by decision 2026-07-21. **Not mitigated — still live.**

### Post-tournament feedback surveys — send them `Ops` ⏳
- **Is:** the two survey emails to pool admins (477) and non-admin players (3,652). Ready to fire, and time-boxed — the plan was "within ~1 week of the final."
- **Prep done 2026-07-21:** three blockers found and fixed, none of them visible from the "✅ built" status this item carried. **(a)** Every segment in `lib/email/segments.ts` silently truncated at PostgREST's 1,000-row cap — the player survey resolved to **146 recipients out of 3,958**, and a dry run would have reported that as the audience. Now paged via `fetchAll()` (all 15 segments, not just these two). **(b)** Both Tally forms were still **DRAFT** — every CTA 404'd. Published, and the "Anything else?" box that was marked required despite reading "Optional." is now optional. **(c)** No `maxDuration` on a ~41-batch send whose idempotency key is written *before* the first email; now `300` with 600 ms inter-batch pacing.
- **Also:** new `past_predictors_non_admin` segment so the 306 admin-and-player people get the admin survey only, never two emails. By decision, **no Resend topic** is attached — maximum reach, so per-category opt-outs aren't honored on these two sends.
- **Touches:** `lib/email/segments.ts`, `app/api/admin/send-template/route.ts`, `scripts/preflight-feedback-survey.ts`, super-admin **Templates** tab.
- ⚠️ **Blocker corrected 2026-07-26 — "the fix is local" is no longer true.** All four commits are on `origin/master` (`a5cdf0e` paging, `68a48ec` branding, `bb50f5d` runbook, `71e0a44` sender), pushed 2026-07-25; the only unpushed commit on `master` is `a1e1ef4` *(2026-10-04: on `origin/master` too, and the paging fix is in every production deployment from 2026-07-31 on)*. The original hazard still stands in principle — the Templates tab runs against prod, so sending *before* the deploy is live resolves the old truncated audience **and** burns the idempotency key — but the remaining question is now **"is the deploy live?"**, which is prod state and unverified here, not "has the code been written?". Check the deploy, then send.
- ⏰ **Past its time box:** the stated window was "within ~1 week of the final" (16 Jul), i.e. ~23 Jul. Every further day costs response quality. See **R8**.
- **Runbook:** `drafts/2026-07-21_feedback_survey_send_runbook.md` — pre-flight, expected counts, and partial-send recovery.
- **Done when:** `npx tsx scripts/preflight-feedback-survey.ts` passes, both sends report 477/477 and 3,652/3,652, and responses are landing in Tally.

### Scoring config is internally inconsistent `Bug` `Scoring` 🔥
- **Is:** four defects in the pool-scoring settings, all verified in code 2026-07-25.
  1. **Three default sets disagree.** `app/api/pools/create/route.ts:5` gives new pools `group_exact_score: 100`; the engine fallback (`app/pools/[pool_id]/results/points.ts:69`) and the admin **Reset to defaults** button (`app/pools/[pool_id]/admin/ScoringTab.tsx:21`) both say `5`. **Pressing reset on a live pool rescales it ~20×** while leaving `bonus_champion_correct` at 1000 — turning the champion pick from ~10 group matches into ~200, and the other 103 fixtures into decoration.
  2. **The reset ladder is non-monotonic** — r16 `2`, QF `3`, **SF `2`**, 3rd `1.5`, final `3`. One click makes a semi-final worth less than a quarter-final.
  3. **`round_32_multiplier` is missing** from `SCORING_DEFAULTS` entirely — every new pool's first knockout round is priced by an unexamined column default.
  4. **Two settings are stored, editable, and read by zero scoring code** — `bonus_best_player_correct` / `bonus_top_scorer_correct`. **Web is honest about it:** they sit under a greyed *"Coming Soon"* header (`ScoringRulesTab.tsx:375`). **Mobile is not:** `mobile/app/pool/[id]/scoring-config.tsx:442` renders them as ordinary editable `PointsField`s alongside the working bonuses, so a mobile admin can set a value that will never pay out. *(Corrected 2026-07-25 — an earlier version of this item overstated the web case.)*
- **Decision 2026-07-25:** **100/75/50 is canonical** — collapse to one exported constant. **Delete** the two dead bonuses from the UI and defaults. Fix the ladder's monotonicity and add `round_32_multiplier`. Longer term these are replaced by named presets (*Project: Multi-sport platform → Decision 6*).
- **Touches:** `app/api/pools/create/route.ts`, `app/pools/[pool_id]/results/points.ts`, `app/pools/[pool_id]/admin/ScoringTab.tsx`, `app/pools/[pool_id]/ScoringRulesTab.tsx`, `app/api/admin/branded-pools/route.ts`.
- **Effort:** ~half a day for 1–4; presets are a separate, larger piece.
- **Done when:** one constant defines defaults for every consumer, reset is non-destructive, the multiplier ladder is monotonic and validated on save, and no member-visible rule is unreachable by the scoring engine.

### XP has two writers — the level shown to users is whichever ran last `Bug` `Scoring` 🔥
> Added 2026-07-26 from the analytics read-path parity pass. **R13** (the bug) and **R14** (the
> rollout order). ✅ **R13 CLOSED, prod-verified 2026-07-30:** migration 026 applied
> (20260729010101), 4,980 rows carry the ratchet, **0 violations**, all 623 pools backfilled, parity
> clean. **The item stays open on two counts.** (1) **R19** — the analytics-sweep cron the decision
> below says must not be registered **is registered and firing every minute in `pg_cron`**, writing
> `total_xp` / `current_level` / `highest_level_reached`; that needs Ryan's ruling. (2) **R14's**
> ordering was discharged by that release — the backfill ran and moved 697 entries up — but **whether
> a level-up push burst fired to those 697 members was not checked**, and that was the whole point of
> the constraint. Unverified, not done.
- **Is:** `entry_xp_state.total_xp` / `.current_level` were written by two independent paths computing **different quantities**, both compared against the same `LEVELS.xpRequired` thresholds, last-writer-wins. `lib/push/badges.ts` (pre-fix, old line 400) wrote `Σ match_scores.total_points + badgeXP` — **scoring points**. `lib/analytics/entryAnalytics.ts` writes `computeFullXPBreakdown` XP — `BASE_XP[tier] × STAGE_MULTIPLIERS` + crowd/streak bonus events + badge XP. Not two implementations of one formula; two formulas.
- **Already user-facing.** `app/pools/page.tsx:95` and `app/dashboard/page.tsx:188` both read `current_level` and show it on pool cards. Two members with identical performance can be shown different levels depending only on whether their pool was recalculated after the last analytics backfill.
- **Evidence (prod, drafts-sourced):** `scripts/verify-analytics-parity.ts` → **187 of 331 entries mismatched**, split perfectly by mode (5/5 `progressive` clean, 5/5 `full_tournament` wrong). Proof it is Writer A's formula: `stored − Σ match_points` yields a clean badge residual, and two entries with the identical badge set both give exactly **355**. Alternatives ruled out by re-running with the crowd refactor stashed (identical), checking input freshness, membership drift, and `numeric(5,2)` rounding (real, cosmetic, 0 failures).
- ~~**Why nobody caught it:** `vercel.json` is `{}` — the analytics-sweep cron has **never been registered**, so `badges.ts` is the de facto owner.~~ ⚠️ **FALSE, corrected 2026-07-30 (R19).** `vercel.json` **is** `{}`, and the route header **does** still say it isn't registered — but the job was registered in **`pg_cron`**: jobid **15** `analytics-sweep`, `* * * * *`, **active**, **2,880 successful runs in 48 h**, `analytics_sweep_enabled = true`. So `badges.ts` is **not** the sole owner, and `analytics_updated_at` is not recording the other writer — it is recording this one. The original diagnosis of the *bug* stands; the explanation of *why it survived* was wrong, and it was wrong because only one of two scheduling mechanisms was ever checked.
- ~~**What's written (local, uncommitted):**~~ **What shipped** *(applied to prod 2026-07-29, verified 2026-07-30)*: `badges.ts` consumes the shared value and omits the columns entirely when it can't compute one, rather than guessing (`lib/push/badges.ts:213`); `everReachedLevel` added to `computeFullXPBreakdown` (`xpSystem.ts:570`); `lib/migrations/026_entry_xp_highest_level.sql`; `scripts/reseed-entry-xp.ts`; two new test files (`lib/push/__tests__/badges.xp-ownership.test.ts`, `lib/__tests__/xpSystem.level-ratchet.test.ts`). Suite **157/157 green**, no type errors in any touched file.
- **Decisions 2026-07-26:** **levels never demote** — the corrected formula moves 1,048 entries and **231 of them down**, so a ratchet mirrors the keep-once rule `badge_unlocks` already applies to badges (the real run moved **697 up, 0 down**); `total_xp` stays honest and may fall; and **the analytics-sweep cron is not to be registered** — scoring maintains the columns, and a second writer path is precisely what caused this. ⏳ **That third clause is being violated in production (R19) and needs a ruling: reverse the decision, or deactivate jobid 15. Not decided here.**
- ✅ ~~🔒 **Blocked on a release, in a fixed order (R14)**~~ — **the release happened 2026-07-29** (026 applied, 623 pools backfilled, parity clean). The order was: apply 026 → deploy the `badges.ts` fix → run `scripts/reseed-entry-xp.ts` **immediately** → re-run the parity check. Deploying before the migration means PostgREST rejects the whole `entry_xp_state` upsert on the unknown `highest_level_reached` column — **as of 2026-07-26 that now fails loudly and skips the push** rather than silently, so the consequence is quiet badge/level pushes and a log line, not repeat notifications. Skipping the reseed still fires **~817 level-up pushes** in one burst.
- **Two defects in this fix were found after it was called done** — the missing `entryAnalytics` hoist (R15) and the unchecked upsert (R14) — both raised by this register, confirmed by Ryan against the code, and fixed 2026-07-26. Tests and typecheck re-run **after** those fixes: 157/157, clean.
- **Effort:** the code and the release are done. What's left is a ruling on **R19** (minutes) plus the header fix (minutes), and a check on whether the 697 level-ups pushed.
- **Done when:** ~~parity comes back clean~~ ✅ (331/331, 2026-07-29), `/pools` and `/dashboard` show a level with one definition behind it ✅, **`entry_xp_state` has exactly one writer by decision *and* in `pg_cron`**, and it is confirmed that no user received a level-up push for a formula change.

### Group-standings bonuses show a raw enum to every member `Bug` `Scoring` `Mobile`
> Found 2026-07-31 during the web redesign of the points-breakdown modal. Web has a display-side
> stopgap (`e906fc4`); **the data and the app are still wrong**. Not destructive and points are
> correct — this is wording only — but it is on every pool.
- **Is:** the shadow engine writes the bonus `description` as the bonus-type identifier. `lib/migrations/028_shadow_podium_use_view.sql:102` builds it as `('Group '||gp.group_letter||': '||x.bt)`, where `x.bt` is the enum, so a member's breakdown reads **"Group A: group_winner_only"**.
- **Evidence (prod, 2026-07-31):** **33,774 of 33,774** `shadow_bonus_scores` group-standings rows are the raw shape; **0 of 139,677** legacy `bonus_scores` rows are. Every *other* shadow category still writes prose (`bp_group` → "Group A 1st position: Correctly predicted Mexico"; `tournament` → "Champion correct"). **`group_standings` is the only category that regressed.**
- **Why it surfaced now:** it was latent until the read cutover pointed all 623 pools at the shadow table (*Shadow read-path cutover*, shipped 2026-07-28/29). The old table's sentences also carried the **team name** — "Group A: Correct winner (Mexico)" — which the shadow column drops entirely.
- **Precedent:** the same class of defect was already fixed once for bracket-picker in `lib/migrations/036_shadow_bp_descriptions.sql`. That pass did not cover `group_standings`.
- **Not just web.** The RN app reads the same column and renders the same raw text, so the stopgap in `lib/bonusDescription.ts` fixes one surface of two. The team name cannot be recovered at display time on either.
- **Decision 2026-07-31 (Ryan):** log it, don't touch prod yet. A fix is a migration correcting 028's expression plus a backfill of the 33,774 rows.
- **Touches:** `lib/migrations/028_shadow_podium_use_view.sql`, a new migration + backfill, `lib/bonusDescription.ts` (delete the stopgap once the data is right), `mobile/app/pool/[id]/breakdown.tsx` (no change needed if fixed at source).
- **Effort:** ~half a day — the wording exists verbatim in `lib/bonusCalculation.ts:160–184`; the work is re-deriving the team names in SQL and backfilling.
- **Done when:** `shadow_bonus_scores.description` is prose for every category, the app and web read it unformatted, and `lib/bonusDescription.ts` is deleted rather than left as a permanent shim.

### Submitting an entry is a step that shouldn't exist `Feature` `Design` `Bug` 🔥
> Added 2026-08-25 on Ryan's instruction, while fixing the league weekly picking flow. **The ask:**
> a member never presses Submit. Picks stay open and editable until their deadline, the deadline
> decides what counts, and "submitted" stops being a thing anyone does and becomes a fact the backend
> derives. Auto-submission already exists and is already promised to members —
> `app/pools/[pool_id]/HowToPlayTab.tsx:81` tells them *"drafts are auto-submitted when the deadline
> passes"* — the UI just doesn't behave that way.

- **Is:** three different submission models in one product, and only the newest one matches the ask.
  1. **`full_tournament` / `bracket_picker` — press once, locked out.** The submit endpoint refuses a
     partial entry (`app/api/pools/[pool_id]/predictions/route.ts:453` → 400 *"Not all matches
     predicted"*), then sets `has_submitted_predictions = true` (`:466`). From that moment **saving is
     refused** — `:238` returns 403 *"Predictions already submitted"* — even if the deadline is weeks
     out. The only way back is an **admin** (`predictions/unlock/route.ts:28` requires
     `role = 'admin'`). So a member who commits early cannot change their mind about anything, and a
     member who hasn't filled in all 104 matches cannot commit at all.
  2. **`progressive` — per round, same shape.** `entry_round_submissions` per round, and the manual
     round-submit also sets the legacy flag (`predictions/round/route.ts:157-166`) because half the app
     reads that flag to decide "submitted or not".
  3. **`league` — already derived, by design.** The league write path must never write
     `has_submitted_predictions` (the containment constraint), so submission is computed from the picks
     instead: `deriveRoundSubmissions` (`lib/league/read.ts:402`) says a matchweek is submitted once
     `done >= total` — *"a fact about the picks rather than a flag that can drift from them."*
     **The model being asked for is already built; it is just not the one two of the three modes use.**
- **It is biting the live PL season right now.** Because league submission is *derived* rather than
  pressed, the shared `isRoundSubmitted → read-only` rule meant a member's **tenth tap silently froze
  all ten picks**, days before the matchweek locked, with the database still willing to accept a change
  (migration 058's trigger is the real gate) and **the admin unlock unable to reopen it** — that unlock
  writes `entry_round_submissions`, which the league path deliberately never writes. Patched in the
  working tree by exempting matchweeks (`components/predictions/ProgressivePredictionsFlow.tsx`,
  uncommitted at the time of writing). **That patch is the symptom; this item is the cause.**
- **The flag is load-bearing — this is a migration, not a delete.** `has_submitted_predictions` is read
  in **68 TS/TSX files** (59 web/API, 9 mobile) and 11 migrations. The consumers that change meaning:
  - **Scoring** — `lib/scoring/recalculate.ts:195` scores **only submitted entries**. Getting this wrong
    has precedent: filtering on the flag alone made manual progressive submitters invisible on group-stage
    day 1 — **99 entries across 21 pools stuck on 0 points** (`recalculate.ts:186-196`).
  - **Nudges** — deadline pushes (`lib/push/deadline-warnings.ts:80`) and pending-prediction emails
    (`app/api/admin/send-pending-reminders/route.ts:94`) both define their audience as *unsubmitted*.
  - **Reveal / Results** — `app/pools/[pool_id]/ResultsTab.tsx:111` (already carrying a league special-case).
  - **Tiebreak** — `predictions_submitted_at` is a rung of the ranking cascade, and **has no league
    definition today** (one of the seven open calls in the league plan's §6). If everyone is submitted by
    the deadline, that rung goes flat and ranking falls through to the next one. **That is a scoring
    semantics change and needs a ruling before, not after.**
  - **Entry deletion** — `app/pools/[pool_id]/PoolDetail.tsx:425` allows deleting an entry only while unsubmitted.
- **Auto-submission is not currently a guarantee, and it has to become one.** `vercel.json` is `{}` — the
  auto-submit cron is **not registered there** (whether a `pg_cron` job covers it is prod state, unverified
  here; the same assumption was wrong once already, see *XP has two writers* → R19). The fallback is a
  **per-request side-effect on the pool page** (`app/pools/[pool_id]/page.tsx:414-421`): an entry is
  auto-submitted when somebody happens to open the pool after the deadline. It also **skips entries with
  zero predictions** (`lib/auto-submit.ts:103-118`). If the deadline is the only submission event, the
  deadline must actually fire — which points at the database (the lock triggers already live there:
  `trg_enforce_prediction_before_kickoff`, migration 058) rather than a cron nobody registered.
- **⚡ Cost constraint — set by Ryan 2026-08-25: do not pay for this at read time.** The World Cup lesson
  is measured and in this document: `SELECT predictions.*` alone was **111.3 DB-hours, 33% of all DB time
  across 30.0M calls**, and the top four statements were **76.4%** — reads, not compute. Replacing a stored
  boolean with a per-request "count the picks" would rebuild exactly that. The rules for this item:
  - **Derive from rows already fetched, or store it once on write.** The league precedent costs **zero extra
    queries** — `deriveRoundSubmissions` runs over picks the page already loaded. A trigger-maintained column
    is the other acceptable shape. **A per-entry `COUNT` on the read path is not.**
  - **Fix the N+1 while we're here.** `lib/auto-submit.ts:103` runs **one COUNT per entry per sweep** — the
    same shape as the `computeCrowdPredictions` defect (2.6M iterations on the largest pool). One set-based
    statement replaces the loop.
  - **Don't regrow the payload.** Step 3 took the pool payload **7,721 kB → 457 kB**; no new pool-wide array,
    and the leaderboard keeps reading precomputed rows (*Scoring engines → the rule*: backend computes and
    stores once, front ends only display).
  - **Don't invalidate more.** Submission state changes at most once per entry per round; it must not become
    a new cache-buster on every save.
- **Disclosure gate:** passes, and it *removes* a manufactured task rather than adding one. The tooltip is the
  mechanism: *"Whatever you've picked when the deadline hits is what counts."* The nag class changes with it —
  "submit your predictions" becomes "you have 4 matches without a pick", which is a fact about the member's
  picks instead of about a button. Keep the receipt: `predictionsAutoSubmittedTemplate` /
  `roundAutoSubmittedTemplate` already exist, so the confirmation moment survives without the chore.
- **Open calls for Ryan:**
  1. **Zero-pick entries** — in the leaderboard at 0, or out? Today they are invisible to scoring and skipped
     by the sweep, so the answer is currently "out" by accident, not by decision.
  2. **What `predictions_submitted_at` means** once nobody submits — first save, last save, or the deadline?
     It is a live tiebreak rung (and see the league plan's §6).
  3. **Derived or retired** — does `has_submitted_predictions` stay as a derived/trigger-maintained column
     (68 files keep working), or does it go and every consumer learn to ask about picks?
  4. **Does admin unlock survive?** With nothing locking early there is nothing to unlock — but it is also
     today's only escape hatch for the WC modes.
  5. **What replaces the "Submitted" badge** in the UI — progress ("10 of 10 picked") is the honest label.
- **Touches:** `app/api/pools/[pool_id]/predictions/route.ts`, `.../predictions/round/route.ts`,
  `.../predictions/unlock/route.ts`, `lib/auto-submit.ts`, `lib/scoring/recalculate.ts`,
  `lib/league/read.ts` (the pattern to copy), `components/predictions/PredictionsFlow.tsx` +
  `ProgressivePredictionsFlow.tsx` + `BracketPickerFlow.tsx` + `RoundStatusCard.tsx`,
  `mobile/app/pool/[id]/entry/[entryId].tsx`, `mobile/components/pool-detail/*Wizard.tsx`,
  `StageNavBar.tsx`, `lib/push/deadline-warnings.ts`, `app/api/admin/send-pending-reminders/route.ts`.
- **Subsumes:** *Pending-submissions logic (multi-entry)* `#EntrySubmission` — "have all my entries been
  submitted?" stops being a question the member can get wrong.
- **Effort:** the live league trap is already patched locally (hours). The model change is ~2–3 days across
  web + mobile + the sweep, **plus** a ruling on the tiebreak rung before any of it ships. Sequence it with
  **L-B/L-C** in the league plan — it is the same screens.
- **Done when:** no surface asks a member to submit; a member can change any pick right up to that pick's own
  lock; every "submitted" surface reads one derived fact; scoring counts any entry with at least one pick
  without consulting a flag; auto-submission is guaranteed by a scheduled or database-level mechanism rather
  than by someone loading a page; and the derivation adds **zero** per-read queries measured against the
  pool-detail baseline.

> Beyond that and the **recurring knockout ops** below, the master fix list from the June outages is fully resolved (verified in code 2026-07-12). Its residual threads are tracked as their own items: *Badge batch*, *Mobile*, *Post-deadline lock*, *IO reduction*.

### ✅ Completed (verified against code, 2026-07-12)
| Item | What shipped — evidence | Note |
|---|---|---|
| WC incident master fix list `Bug` `Ops` | Opening-day outage fixes all landed: per-match recalc (`app/api/cron/sync-fixtures/route.ts:401` → `recalculatePool({matchId})`), sweep overlap + time-box guard (`try_acquire_sweep_lock` RPC, `sweep_time_box_enabled` flag), phantom-diff fix, badge fraction bug (commit `4e920b0`). | Tracking snapshot, not a work item — residual threads live under other items below. |

## 🔁 Recurring each knockout round — **dormant; nothing outstanding for WC 2026**

> Not "done"-able — re-run **before every knockout round** or scores don't sync / pools don't open.
> ⚠️ **Heading corrected 2026-07-30.** It read *"SF/Final upcoming"* **fourteen days after the final
> (16 Jul)**. The World Cup is complete and **no knockout round is outstanding**. This section is a
> playbook, not a work queue — it wakes up at the **next knockout competition**, which on the current
> plan is *not* the EPL (a league has no knockout rounds; matchweek deadlines and auto round-opening
> are the equivalent, and they are step **3e**, unbuilt). The per-round records below are kept as the
> WC 2026 log.

### Knockout fixture API-linking `Ops`
- **Is:** Knockout matches must be manually linked to the live data feed each round, or scores never sync.
- **Touches:** `scripts/map-knockout-fixtures.ts` (writes `external_match_id` onto `matches`); the api-football sync cron reads it. Auto-link path also exists (`lib/integrations/apiFootball/linkKnockoutFixtures.ts`) but only fires once api-football publishes the fixture.
- **Effort:** ~15–30 min per round.
- **Done when:** every knockout match for the round has an `external_match_id` and live scores flow. WC 2026 log: R32 (06-28), R16 (07-04), QF (07-07 + #100 07-12), **both SFs linked 2026-07-12 (#101 France–Spain `1585131`, #102 England–Argentina `1586077`)**, and #103 (3rd place) + #104 (final) linked 2026-07-16. ✅ **Nothing remaining — the tournament finished 2026-07-16** *(the closing entry is from the round's own ops record, not re-queried on 2026-07-30)*.

### Progressive round-open playbook `Ops`
- **Is:** Each round opens per-pool; super-admin bulk-opens the rest and (optionally) emails members.
- **Touches:** `pool_round_states` UPDATE (guard `state='locked'`); announce via `scripts/notify-r16-open.mjs` (Resend "Pool Activity" topic).
- **Effort:** ~30–60 min per round.
- **Done when:** all pools for the round are open by deadline. WC 2026 log: R16 (07-04, 194 pools/796 emails), QF (07-07, 250 pools), SF + final/3rd place opened through 07-16. ✅ **All rounds complete; recurs at the next knockout competition, not the EPL** *(closing entry from the round's ops record, not re-queried 2026-07-30)*.

---

## ⏭️ Next — WC stability & scale

> These four overlap — they're one coordinated "get off expensive compute and scale to thousands" program, not four separate efforts.

### Leaderboard precompute (read-path flip) `Infra`
- **Is:** The leaderboard recomputes per-entry analytics on *every* page load; that's what saturated the DB in the June 16 outage. Precompute it once per score-change instead of per-view.
- **Touches:** read path `app/api/pools/[pool_id]/leaderboard/route.ts` + `app/pools/[pool_id]/LeaderboardTab.tsx`; storage = extra columns on `entry_xp_state`; writer = `analytics-sweep` cron + `lib/analytics/entryAnalytics.ts`. Backfill/cron **already live and verified no-op** (M1/M2 done); remaining is the **M4 read-path flip** (read columns, drop `force-dynamic`, add cache) behind flag `analytics_read_from_columns`.
- ⚠️ **Audit 2026-07-12:** M4 confirmed **not started** — the leaderboard route still imports `computeStreaks`/`computeFullXPBreakdown` and recomputes per-read (zero `entry_xp_state` reads); flag `analytics_read_from_columns` appears only in prose, never in code. The cited design doc `drafts/M4_read_path_flip.md` is **missing from the repo** — recreate it or drop the reference.
- ✅ ~~🔒 **Blocked 2026-07-26 — the parity pass was run and it FAILED**~~ (187 of 331 mismatched, cause **R13**) — **unblocked 2026-07-29 and prod-verified 2026-07-30**: 026 applied, 623 pools backfilled, parity **clean 331/331**, 0 ratchet violations. The leaderboard now reads the stored row (step 7 of *⚡ Performance & caching*). Result: `drafts/2026-07-26_analytics_parity_result.md`; checker: `npx tsx scripts/verify-analytics-parity.ts`.
- ⚠️ **The writer named in this item is wrong in both directions — corrected 2026-07-30.** The item says the writer is "the `analytics-sweep` cron + `lib/analytics/entryAnalytics.ts`". The 2026-07-26 correction then said that cron *"has never been registered"* because `vercel.json` is `{}`. **Both are now known to be off:** the sweep **is** registered — in **`pg_cron`**, jobid 15, `* * * * *`, active, 2,880 runs/48 h (**R19**) — so the columns have **two** maintainers again: the scoring path via `lib/push/badges.ts` → `computePoolEntryAnalytics`, *and* the sweep. Ryan's 2026-07-26 decision was **not to register it**. Until R19 is ruled on, **this item cannot state who owns the freshness guarantee**, which is the one thing a read-path flip depends on.
- ⚠️ **`analytics_read_from_columns` exists in prod as a `sync_settings` row set `false`** (2026-07-30) — the earlier note that it "appears only in prose" is half-right: it is still absent from application code, but it is no longer drafts-only.
- **Effort:** ~2–3 days (calm-window deploy + load test), **plus** the R13 release ahead of it. Bracket pools need a **separate** parallel-analytics track (~2–3 days more) — they score via `bonus_scores`, not `predictions`.
- **Done when:** backfill-vs-live parity = 0 diffs, the ~516ms leaderboard query drops to ~20ms, and a match-night load test holds on Medium compute.

### Scale downgrade XL→Medium `Infra` — ✅ DONE 2026-07-12
- **What happened:** Ryan downgraded XL→Medium himself as the tournament winds down. **Live-DB check 2026-07-12:** Phase-B was already 2/3 live — `pool_cache_enabled` **ON** and `scoring_diff_writes_enabled` **ON** in prod `sync_settings` (the earlier audit read the *code default* off, not the live value); only `sweep_time_box_enabled` remains off. Phase A hygiene applied 2026-06-30.
- **Still open (folds into other items):** flip the last flag `sweep_time_box_enabled` (crash fix), and **Phase D durable** — leaderboard precompute read-path flip + per-pool realtime broadcast, which is what keeps Medium comfortable at Showdown/EPL scale. See runbook `drafts/2026-07-12_xl_to_medium_downgrade_runbook.md`.
- **Watch:** CPU headroom / replication lag on the next live-ish window; the Phase-B flags are the rollback lever (bump compute back to XL if needed).

### Tournament IO reduction `Infra`
- **Is:** Punch list of background-IO cuts. **Largely done** — api-perf writer trimmed, policies consolidated, sync fan-out batched, per-match recalc + RLS initplan shipped; predictions auto-save is already a single round-trip (`predictions/route.ts:260`).
- **Touches:** Remaining open: drop 6 duplicate + 33 unused indexes (mechanical); realtime publication diet (remove tables that don't need live events — overlaps the broadcast migration).
- **Effort:** ~1 day for the index + realtime trims (pure DB migrations — no repo artifact to confirm).
- **Done when:** duplicate/unused indexes gone, realtime publication carries only tables that need it, no regression on a live day.

### Kickoff write spike `Infra`
- **Is:** At kickoff, a synchronous calc+write burst briefly spikes CPU (~4.3 on 2 cores) and replication lag. Recovered fine, but should be smoothed.
- **Touches:** the scoring sweep in `lib/scoring/recalculate.ts` + `app/api/cron/sync-fixtures/route.ts`; fix direction = precompute / batch / queue the burst.
- **Audit 2026-07-12:** `recalculate.ts` already batches (`batchSize = 50`, sequential `inBatches`, paginated reads) — the gap is a real queue/precompute, not zero mitigation. Folds into the precompute + scale work above.
- 🟠 **This path gained a new tenant on 2026-07-26 (R15) — and the O(n²) on it is fixed, but the tenancy isn't going away.** `detectAndPushBadgesForPool` — fired from `recalculate.ts:93` and `:322` on every recalc — now calls `computePoolEntryAnalytics` for the whole pool (`lib/push/badges.ts:156`), because that function is the single owner of `entry_xp_state`. Its per-entry crowd rebuild (~2.6M iterations on the largest pool) **is fixed** — hoisted at `lib/analytics/entryAnalytics.ts:201`. What remains by design is a **full-pool prediction pull per recalc** (~3.8 MB on the largest pool). It is fire-and-forget (`void`), so it doesn't block the recalc's return, but it burns the same function's CPU at the same moment. **`entryAnalytics.ts`'s header now says so** — *"ON THE SCORING PATH: treat added work here as scoring-path cost"* — which is the durable half of the fix, because the stale "DRAFT, not imported by any live code path" header is what made the regression easy to add.
- **Effort:** ~1 day incremental. *(The R15 hoist itself is done, in code, 2026-07-26.)*
- **Done when:** kickoff no longer produces a CPU/replication spike on the Supabase graph.

### Shadow scoring engine `Infra` 🔒
- **Is:** A set-based, DB-native replacement for the Node recalc, running in parallel as a validation tool (not customer-facing). Match + bonus + rank parity-verified for group + R32; fully automated via reconciler crons.
- **Touches:** `shadow_*` tables (all 5 confirmed present: `shadow_resolved_brackets`, `shadow_score_diffs`, `shadow_match_scores`, `shadow_bonus_scores`, `shadow_entry_totals`) + RPCs, `lib/scoring/shadowBrackets.ts`, `app/api/cron/shadow-materialize/route.ts`, and reconciler **pg_cron** jobs (`drafts/2026-07-0*_shadow_*.sql`). Migration plan is read-path-first, reversible, pilot = mobile + one web pool via `shadow_read_enabled_pools`.
- **Effort:** low urgency near-term — it's a parallel tool. The durable knockout resolver that was deferred here **landed early (2026-07-11)** as part of the tie-break bug fix (shared prediction-only resolver); `shadow_resolved_brackets` was rebuilt on it (0 backfill errors).
- ✅ **Knockout parity RE-VERIFIED clean 2026-07-12:** fresh shadow-vs-live compare showed 392 knockout mismatches that were **100% staleness** (shadow last materialized 2026-07-10 18:47, before the 2026-07-11 tie-break live recalc). A forced `shadow_apply_changes` re-materialize dropped them to **0** (69,852 knockout match-score rows agree; end-to-end totals 3,416/3,418, the 2 residuals being orphan unsubmitted-entry rows). Shadow's knockout **logic is correct**.
- ✅ **Ground-truth correctness audit 2026-07-13:** validated the shadow bracket against **actual results** (not just vs live, which only proves reproduction): 0 scoring violations across 36,678 full_tournament knockout rows (0 false awards, 0 false denials, 0 points-on-wrong-teams); resolver qualification = exactly the 32 teams that reached R32; actual standings match an independent points/GD/GF ranking on all 48 group positions. Shadow bracket is **ground-truth-correct through the QF**, not merely live-parity.
- ✅ **Cutover-hardening shipped 2026-07-13** (DB objects live; `recalculate.ts` + `shadow-materialize` route changes pending a deploy — *2026-10-04: nothing on `master` is unpushed, so any committed form of those changes is on production; which deploy carried them was not traced*): **(#4)** `v_shadow_worker_runs` repointed off the retired `shadow-drain-queue` to the live jobs; **(#3)** automated parity alarm `shadow_detect_diffs()` + `shadow-parity-alarm` pg_cron (jobid 21, `*/15`) writes `entry_total_mismatch` rows + reports coverage-by-mode; **(#2)** `shadow_dirty_pools` marker closes the bulk-recalc staleness gap — `recalculatePool` full recomputes (no `matchId`) flag the pool, the shadow-materialize cron drains + re-scores it (re-scoring completed matches so fresh brackets take, change-only so it's cheap).
- ⚠️ **Out of shadow scope (#1):** `bracket_picker` pools (1,012 entries / ~20%) have **no shadow arm** — scored by the separate `lib/bracketPickerScoring.ts`. The parity alarm's coverage report surfaces this (`bracket_picker: live 1012 / shadow 0`) so it can't be silently assumed covered at cutover. A bracket_picker shadow arm is a separate project, deferred.
- 🔴 **The read-path cutover happened, and this document did not record it (added 2026-07-26).** The line below said the pilot was "deliberately deferred". In fact the full machinery shipped and was flipped: `f843788` (Phase A fidelity + read helper), `9e6db6e` + `e90db3c` (production-scoring kill switch), `96b996c` (rollback runbook) — all on `origin/master`. `lib/scoring/readSource.ts:48` gates reads per pool on `sync_settings.shadow_read_enabled_pools`; `lib/scoring/prodScoringFlag.ts:29` can disable the Node engine outright. `drafts/2026-07-19_caching_infrastructure_plan.md:20` records the state on 2026-07-19 as *"`shadow_read_enabled_pools = [all pools]` (shadow is the sole scorer as of the 2026-07-19 cutover)"*; the rollback path is `drafts/2026-07-19_prod_scoring_rollback.sql`. ~~**Which engine is scoring right now is a live flag value and is unverified here.**~~ ✅ **Answered, prod-verified 2026-07-30:** `prod_scoring_enabled = true` **and** `shadow_read_enabled_pools` is an explicit list of **~623 pool IDs** — **both engines compute; shadow is what every member reads.** See *Shadow read-path cutover* under ✅ Recently shipped, and **Gate B**.
- ✅ ~~🟠 **Shadow's podium logic is the pre-fix version.**~~ **FIXED, prod-verified 2026-07-30.** Shadow's bonus SQL used to `JOIN tournament_awards` (`drafts/2026-07-02_shadow_calculate_bonuses_scoped_changeonly.sql:164`) — the exact root cause of the ~324k-point error remediated on 2026-07-21. Migrations **027** `tournament_podium_view` and **028** `shadow_podium_use_view` are applied and shadow now scores off the derived view; podium bonuses are stored at full strength (837 / 738 / 167 entries). **R4 closed**; **Node-retirement gate 2 cleared.** ⚠️ Keep the warning that produced it: this was filed as *"latent, because shadow reads are off"* on 2026-07-26, and shadow became the read source for all 623 pools three days later.
- **Done when:** predicted brackets resolved once at entry submission (removing re-materialization); ~~shadow's podium arm matches `lib/podium.ts`~~ ✅ (027/028); and a read-path flip is validated **per pool** before any wider customer-facing flip — ⚠️ **note that the 2026-07-29 re-cutover again went to all 623 pools at once**, which is the second time this *Done when* has been overtaken by the flip it describes.

### EAS OTA pending `Mobile` — ✅ SHIPPED 2026-07-12
- **What shipped:** production OTA of the Jul 11 tie-break resolver (`bracketResolver.ts`, `tournament.ts`, `usePredictions.ts`) to runtime `1.0.0` (last prod build 2026-07-06, unchanged runtime — verified via `eas build:list`; branch had zero prior updates). Published **native-only** (see *Mobile web-export* bug below): iOS update group `283a68d0…`, Android `5307e504…`, branch `production`.
- **Done:** testers on the ≥ Jul 6 build pull the update; mobile bracket display now matches the shipped web tie-break correction.

## ⚡ Performance & caching

> Opened 2026-07-26. Scope came from Ryan: *"optimize the entire site so we do not have unneeded
> requests, unneeded calculations, or even when requesting data the app or web only requests exactly
> what is required — coupled with caching, web to mobile."* Three drafts:
> `drafts/2026-07-26_performance_optimization_audit.md` (what to stop doing),
> `drafts/2026-07-26_caching_strategy.md` (where to put what's left), and
> `drafts/2026-07-26_analytics_parity_result.md` (the blocker it found). Supersedes the caching-only
> scope of `drafts/2026-07-19_caching_infrastructure_plan.md`, which stays valid as the layer design.
>
> **Framing that ordered the work:** caching a wasteful query makes the waste cheaper, not smaller.
> Stop asking for data we don't use → stop asking repeatedly for unchanged data → stop recomputing
> what we already computed → *then* cache what's left.
>
> ⚠️ **Was:** *"Everything below is local and uncommitted."* **No longer true as of 2026-07-29** —
> steps 2, 3 and most of 7 are on `origin/master` (`db508ce`, `37ed969`, `4b3063a`), and the
> database-side changes (migrations 026/038, the analytics backfill, the C1 fix, the shadow read
> widening to all 623 pools, the leaderboard broadcast trigger) were applied directly to prod and
> did not need a deploy. Steps 1, 4, 5, 6 and the new 8 remain untouched.

### Measured baseline `Infra` — 2026-07-26
- **Where DB time goes** *(pg_stat_statements on `ujthamlehjyubbzxbnes`, cumulative since an unknown counter reset — **prod-sourced, unverifiable from this repo**)*: 337.5 total DB-hours. `SELECT predictions.*` **111.3h / 33.0% / 30.0M calls** · realtime WAL decoding 80.9h / 24.0% · `row_to_json(pool_members)` 34.5h / 10.2% at **404–450ms mean** (slowest by mean) · `match_scores` 31.0h / 9.2%. **Top four = 76.4%.**
- **Realtime WAL decoding at 24% is flagged and deliberately NOT addressed** — it is a publication-configuration question, not app code. It deserves its own pass; it is not in this one.
- **The distribution that drives every caching decision:** 623 pools, 4,809 memberships, **median pool = 1 member**, mean 7.7, 70% ≤5 members, **only 4 pools ≥100** (max 192); 288,029 predictions across 4,985 entries. *(Re-counted 2026-07-30: 623 / **4,805** / **287,789** / **4,981** — drift of well under 1%, no conclusion changes.)* High key cardinality, near-1:1 read-per-fetch for 90% of pools, extreme concentration in four. A cache only pays when one fetch serves many reads — so the strategy is **"cache the few genuinely shared things, precompute the rest"**, not "cache pool data".

### What landed locally `Infra` — verified in code 2026-07-26
- **`predictions.select('*')` → 8 named columns.** `lib/poolData.ts:247` now uses the shared `PREDICTION_COLUMNS` constant (`lib/poolData.ts:43`). `predictions` has 11 columns; `PredictionData` consumes 8, so `confidence_level` / `created_at` / `updated_at` were being `json_agg`'d and discarded on the single most expensive statement in the product. Measured effect on the largest pool: **5,420 kB → 3,854 kB (29%)** *(prod measurement)*.
- **13 of 14 whole-table `match_conduct` reads scoped**, via new `lib/matchConduct.ts` (filters through the `match_conduct → matches` FK in one round trip, and paginates so it cannot be truncated). Count verified by reading every call site: 7 web routes/pages + `lib/scoring/recalculate.ts` + `lib/scoring/shadowBrackets.ts` ×3 + 2 mobile hooks = 13 fixed; `app/api/admin/advance-teams/route.ts` deliberately not (**R16**).
- **Why that one mattered more than performance:** `match_conduct` has **no `tournament_id` column**, so an unfiltered read is inherently cross-competition *and* silently capped at 1,000 rows by PostgREST. 206 rows today; PL adds ~760 → 966; the competition after that truncates in silence. **Four of the 14 were inside scoring engines**, where truncation means wrong bonuses and wrong conduct tiebreaks with no error raised.
- **`computeCrowdPredictions` split** into `computeCrowdConsensus` (pool-wide, once) + `applyCrowdOverlay` (per entry) — `app/pools/[pool_id]/analytics/analyticsHelpers.ts:345`/`:435`, with `computeCrowdPredictions` kept as the composition so single-entry callers are untouched. It had been called once **per entry**, each call re-scanning every prediction in the pool: 192 × 13,385 ≈ **2.6M iterations** on the largest pool, in the leaderboard API route *and* client-side in `LeaderboardTab.tsx` and `CommunityTab.tsx`. Converted in **all four** — the fourth, `lib/analytics/entryAnalytics.ts`, was missed on the first pass and is the one that landed on the scoring path; hoisted 2026-07-26 (`:201` consensus, `:223` overlay) after this register flagged it. See **R15**. The two remaining `computeCrowdPredictions` callers (`AnalyticsTab.tsx:127`, `entries/[entry_id]/analytics/route.ts:224`) are genuinely single-entry — verified, not an oversight.
- **The badge snapshot upsert now fails loudly** (`lib/push/badges.ts`, 2026-07-26). It was unchecked; it now captures the error, logs it, and **returns before pushing** — because that snapshot is the diff basis for "what's new", so a silent write failure would make the next run re-derive the same badges and levels as new and push them again. **Silence is the safe failure**, and it is the same class of bug as the swallowed `pool_members` error that made this pipeline a no-op for months. Reduces **R14** from a code defect to a release-ordering constraint.
- **Also in the same change:** `teams` was unscoped in `bracket-picks/calculate`, `dashboard/page.tsx` and `profile/page.tsx` — now filtered by tournament.
- **Verification:** vitest **157/157 pass**, `tsc --noEmit` shows **no error in any touched file** (the only errors are the known local phantoms — `mobile/` resolved through the root tsconfig, the `FormData` false positive, and an iCloud `routes.d 2.ts` duplicate). Both re-run **after** the R14/R15 fixes on 2026-07-26, not just before them.
- **Two of this section's own defects were found by the register and fixed the same day** — the R15 hoist and the R14 error check. Recorded because it is the argument for auditing a performance change against the code rather than against its own summary: both were in the change that was described as complete and tested.

### Open work, in the sequence Ryan set `Infra`
| # | Step | State |
|---|---|---|
| 1 | **Mobile client cache (react-query)** | Not started. Mobile has **no** client cache at all — hand-rolled `useState`/`useEffect`, six surfaces refetching on `useFocusEffect`, so every tab switch re-runs a full load including the uncached leaderboard route. Largest untapped mobile win; needs no server change |
| 2 | **Fix the 30s full-page poll** | ✅ **Shipped 2026-07-29** (`db508ce`). The poll no longer refreshes the page — it calls the `/live` delta, and the interval is now adaptive: 30s while a match is live, 5 min otherwise. ~198 MB/hour of "nothing changed" removed for 50 concurrent viewers |
| 3 | **Shrink the pool payload below 2 MB** | ✅ **Shipped 2026-07-29** (`db508ce`). **7,721 kB → 457 kB** measured on the 192-entry pool, now well inside the 2 MB cache limit. Note the 3,854 kB figure quoted here was the ON-DISK size; the wire size was 12,683 kB before the column narrowing. Both pool-wide arrays left pool open: the leaderboard reads precomputed rows, the remaining consumers fetch per tab behind `/api/pools/:id/bulk` |
| 4 | **Tagged SWR cache on the mobile API routes** | Not started. 30s staleness budget (decided). Replaces today's `expire: 0` invalidate-on-every-score, which hard-expires every affected pool at exactly the moment traffic peaks |
| 5 | **`s-maxage` + SWR on `/play/*`, `/tv/*`** | Not started. The only CDN change recommended |
| 6 | **React `cache()` request-scoped dedup** | Not started. Free; removes repeat `isPoolCacheEnabled()` / `requireAuth()` / `getScoringSource()` lookups. Mobile separately re-resolves `auth_user_id → user_id` in **11 files** for a value that is constant for the session |
| 7 | **Flip analytics reads to `entry_xp_state`** | 🟡 **Unblocked and half done, 2026-07-29.** R13 cleared: migration 026 applied, all 623 pools backfilled (697 levels up, 0 down), parity **clean** 331/331. The **leaderboard** now reads the stored row. Form and Banter still compute live — they show the XP *breakdown* and derive badge objects — but both now pass the ratchet floor so every surface agrees on a member's level (`4b3063a`). Remaining: their badge lists would need a parity check before reading `earned_badge_ids` |
| 8 | **Mobile: live leaderboard via the broadcast** | ✅ **Shipped to the repo 2026-07-29 — needs an OTA to reach devices.** ⚠️ **The premise recorded here yesterday was WRONG and is corrected:** mobile was *not* paying the per-row CDC fan-out. Every mobile `pool_entries` subscription is filtered to the user's **own** `member_id` (`usePoolEntries.ts:124`) — one or two rows, not 192. The real finding is worse and more useful: **mobile's leaderboard was never live at all.** Its only realtime channel on that screen watches `pool_members` (joins/leaves), so during a match the standings sat still until the user navigated away and back (`app/pool/[id].tsx:153` refreshes on focus). `usePoolDetail.ts` now subscribes to `pool:{id}:leaderboard`, applies points/ranks from the payload and re-sorts, with a jittered refresh behind it for the stats half. **`pool_entries` still belongs in the `supabase_realtime` publication** — those filtered subscriptions are legitimate and unrelated |
| 9 | **Banter: read stored badges** | 🔴 **BLOCKED — parity checked 2026-07-29, `drafts/2026-07-29_banter_badge_parity_result.md`.** 266 of 341 members differ, and every difference has a named cause. (a) `badges.ts` is a *slim* implementation that SKIPS `dark_horse` — flipping today would strip 🐴 from 78% of members; now cheap to fix because migration 039 provides the crowd split it lacked. (b) `legend` stored for 9 who no longer derive it — stored is CORRECT, levels ratchet. (c) `top_dog` stored for 4 who are no longer #1 — needs a product ruling: does Top Dog mean you ARE #1 or you REACHED #1? `xpSystem`'s displayedBadges says the first, the keep-once principle says the second. Banter is the last consumer pulling the pool-wide arrays for an aggregate reason |
| 10 | **Form tab: precompute the analytics, display only** | 🔵 **DIRECTION SET BY RYAN 2026-07-29 — deliberately NOT done for the World Cup.** WC is finished, and league analytics will be a different shape, so building it against WC semantics would be building it twice. **The design is settled**: do to Form what was done to the leaderboard — the BACKEND computes every analytic once when a score changes and writes it down; the front end (web AND mobile) just reads rows and renders them, computing nothing. Half the inputs already exist: `entry_xp_state` stores hit rate, exact count, streak, last-five, level and total XP, and migration 039 stores the per-match crowd split (both live, both already read). What is still computed at request time: the XP BREAKDOWN line items (which match earned what), accuracy-by-stage, and the badge set (see step 9's `dark_horse` gap). Those are the pieces a league version needs to define first — the storage pattern is proven, only the analytics themselves change |
| 11 | **Nightly self-healing re-score (01:00 UTC)** | 🔵 **DEFERRED BY RYAN 2026-07-29 — record it, do not build it yet.** No competition is running, so there is nothing to heal; add it before the EPL season starts. **What it is:** `SELECT shadow_finalize_totals(null)` on a cron at **01:00 UTC**, re-scoring and re-ranking every pool. **Why it is worth having:** measured 2026-07-29 at **9.5 seconds for all 623 pools** (287,789 predictions, 287,066 score rows) — cheap enough to run blind — and that single test run **corrected 12 genuinely stale rows** in *Mastek Asylum project* whose ranks no reconciler had revisited. The reconcilers (jobid 19/20) are event-driven: a pool whose inputs shifted in a way the detector does not watch keeps stale ranks indefinitely. ⚠️ **The parity alarm cannot catch this** — `shadow_detect_diffs` compares TOTALS only and was green throughout. Write-safe by construction: `shadow_finalize_totals` is diff-aware, so a correct pool is not rewritten and fires no broadcast (that run rewrote 12 of 4,272 rows and sent 1 message). ⚠️ Pick the hour against the fixture list when leagues start — 01:00 UTC is quiet for the World Cup, not necessarily for the EPL |

- **Effort:** each step is order-of-magnitude ~0.5–2 days; steps 1–3 hold most of the value and need no new infrastructure. **Not a commitment.**
- **Done when:** the top-four statement share falls materially against a fresh `pg_stat_statements` baseline, mobile stops refetching on every focus, and the pool payload fits a shared cache.

### Decisions settled 2026-07-26 (infrastructure) `Infra`
> Recorded here rather than under *Project: Multi-sport platform* — those eight are **product**
> decisions and are not renumbered by these.
1. **Staleness budget for cached reads: 30 seconds.** Matches the existing poll cadence and the recorded "predictions app, not a score tracker" principle. Drives the step-4 TTL.
2. **Mobile client cache: react-query.** Takes the dependency; buys focus-dedup, TTL, background refetch and request de-duplication — all four of which the hand-rolled hooks need.
3. **CDN is never for pool detail.** Keeps exactly three jobs: static assets, images, and the genuinely public `/play/*` and `/tv/*` boards. The numbers back the call: median pool = 1 member ⇒ ~0% edge hit rate; many isolated PoPs multiply cold misses on 623 low-traffic keys; and the content is auth-gated and viewer-shaped (own picks, admin visibility, the reveal gate), so a shared object either leaks picks or fragments the key per user and takes hit rate to zero.
4. **Redis: hold.** Not justified by current numbers, and steps 1–4 change the shape of the problem. When it is revisited, the case is specific: a leaderboard **is** a sorted set (`ZADD`/`ZREVRANGE`/`ZRANK` give top-N and a member's rank in O(log n)) — adopt it as the leaderboard *data structure*, not as a generic blob cache.
5. **Levels never demote** and **the analytics-sweep cron is not to be registered** — both recorded on the *XP has two writers* item above, since that is where they bite.

---

## ⏭️ Next — scoring correctness & data integrity

### Badge batch — persistence + semantics `Scoring` ⏳
- **Is:** The blatant fraction bug (Dark Horse/Upset Caller firing for everyone) is **already fixed** (commit `4e920b0`, verified live in `xpSystem.ts:256`/`:416`). What's left: (a) badges vanish on recompute because there's no persistence, and (b) a few badges whose copy ≠ logic.
- **Touches:** persistence = new append-only `badge_unlocks` table (see *Badge unlock history*); semantic fixes in `app/pools/[pool_id]/analytics/xpSystem.ts` — Contrarian Win (copy says "75%+", logic checks "differs from majority"), Lightning Rod (no deadline check), Quick Draw (24h measured from pool creation, not join); award-on-completion-only gating in `recalculate.ts` + `lib/push/badges.ts`; mirror every change into `lib/push/badges.ts` (push parity).
- ⚠️ **Audit 2026-07-12:** confirmed — `badge_unlocks` table **does not exist** (persistence not started; the only store is the *mutable* `entry_xp_state.earned_badge_ids` array, which shrinks on recompute); all 3 semantic mismatches still present; no completion gating (`detectAndPushBadgesForPool` fires after every write).
- **Effort:** persistence ~1–2 days; semantic copy/logic fixes ~0.5 day; completion-gating ~0.5 day.
- **Done when:** an earned badge never disappears across recalcs; each badge's copy matches its trigger; push and analytics never disagree.

### Post-deadline prediction lock `Bug` — ✅ SHIPPED 2026-07-12
- **What shipped:** DB trigger `trg_enforce_prediction_before_kickoff` on `public.predictions` (fn `enforce_prediction_before_kickoff`) — a `BEFORE INSERT OR UPDATE` row trigger that **silently skips** (returns null) any write to a match that has kicked off (`match_date <= now()`) or is completed. Migration `prediction_kickoff_lock`; SQL in `drafts/2026-07-12_prediction_kickoff_lock.sql`.
- **Why a DB trigger, not the route/RPC guard originally scoped:** predictions have four write paths with no shared app chokepoint — web `POST /predictions` → `save_predictions_batch` (SECURITY INVOKER), the web client's **full-set autosave** (`PredictionsFlow.tsx:377`), and **mobile's direct `.upsert()` in `usePredictions.ts` which bypasses every API route**. Only the row write is common to all. Silent-skip (not raise) is deliberate so a full-set batch still persists the still-open matches instead of failing wholesale.
- **Verified in prod:** a write to an upcoming match persists; a write to a completed match is skipped. Pre-fix footprint: 2,599 post-kickoff writes across 478 entries (latest 2026-07-11).

### Empty-bracket bonus inflation `Bug` `Scoring` ⏳
- **Is:** entries that predicted almost nothing collect most of the group bonuses. With no predictions a group's teams are all `played 0 / points 0 / GD 0`, so `calculateGroupStandings` falls through every tiebreaker to criterion 8, **FIFA ranking** (`lib/tournament.ts:398-414`) — and the resulting "predicted" table is just the seeded order, which is roughly what really happens. `calculateGroupStandingsBonuses` (`lib/bonusCalculation.ts:120`) gates only on the real matches being *complete*, never on the member having *predicted* them.
- **Same class as the podium's fabricated pick**, fixed in `ea8d9da` via `requireExplicitPick` (`lib/tournament.ts:641`); the group-standings path never got the equivalent gate. Criterion 8 is right as a cascade fallback, wrong as evidence of an opinion.
- **Measured (prod 2026-07-21):** 155 entries with 1–5 predictions all tournament — 66 full_tournament (avg **1,881** bonus vs **56** match pts) + 89 progressive (1,340 vs 233). A near-zero predictor earns **~77% of a full predictor's bonus** with ~2% of their match points. Tells: **994 `group_winner_and_runnerup` rows across 139 entries ≈ 7.2 of 12 groups called exactly right**, and `75pct_qualified_correct` fired for **140 of 140**. ≈ **243,000 pts** inflated.
- **Fix:** require the group's 6 matches (and, for the qualification bonus, all 48) to have been predicted before awarding; better, make an unpredicted group return an explicitly *unresolved* table so the phantom standings can't leak to any consumer. Regression test: zero group predictions ⇒ zero group/qualification bonuses.
- **Why deferred:** fixing it retroactively demotes ~155 real people (~87 pools move). Do it **before the next competition**, not during this one's wind-down.
- **Detail:** `drafts/2026-07-21_empty_bracket_bonus_inflation.md` · **Status:** deferred by decision 2026-07-21.

### Recalc orphan-row cleanup `Bug`
- **Is:** When an entry is un-submitted after being scored, its `match_scores` rows are left behind (11 seen in June).
- **Touches:** delete-scope logic in `lib/scoring/recalculate.ts` (currently only touches current entryTotals).
- ⚠️ **Audit 2026-07-12:** confirmed — deletes are scoped to `allEntryIds` derived from *submitted* entries only (`recalculate.ts:482`); an un-submitted entry drops out of that set, so its old `match_scores` are never touched. A one-off sweep is also needed to clear existing orphans.
- **Effort:** ~0.5 day.
- **Done when:** zero orphan `match_scores` rows for unsubmitted entries after any sweep.

### Perfect-group bonus `Scoring`
- **Is:** New optional scoring rule — bonus for nailing all 4 positions in a group. (Carson's feedback, May 2026.)
- **Touches:** scoring config (`ScoringRulesTab.tsx` + settings), bonus calc (`lib/bonusCalculation.ts` / `lib/scoring`), and the shadow engine mirror.
- **Audit 2026-07-12:** TODO — no perfect-group setting or award logic exists (`calculateGroupStandingsBonuses` only rewards winner/runner-up).
- **Effort:** ~1 day.
- **Done when:** admins can toggle it, it awards correctly on group completion, and shadow parity holds.

### Penalty-prediction redesign `Scoring`
- **Is:** Rework the "goes to penalties" knockout bonus so it can't be gamed by blanket check/uncheck. (George's feedback, May 2026.)
- **Touches:** ⚠️ **corrected 2026-07-12** — the gameable logic lives in `lib/bracketPickerScoring.ts:306` (+ emitted via `lib/scoring/bracket.ts`), **not** `lib/bonusCalculation.ts` as previously noted. It's a bracket_picker-mode rule; the full_tournament/progressive PSO path (`points.ts` `calculatePsoPoints`) predicts the actual shootout score and isn't gameable the same way. Interim workaround remains admins setting `bp_penalty_correct=0`.
- **Audit 2026-07-12:** TODO — logic still awards points whenever `predictedPenalty === actualWentToPenalties` (blanket strategy scores).
- **Effort:** ~1–2 days (needs a scoring-design decision first).
- **Done when:** the bonus rewards genuine skill, not a blanket strategy; verified against sample entries.

---

## 🚀 Post-WC near-term — Showdown / EPL launch (target Aug 2026)

### Showdown mode `Feature`
- **Is:** The flagship post-WC product — a head-to-head pick'em league. Every matchweek you face one other pool member; beat their accuracy to take the points (3 win / 1 draw / 0 loss, 38-week season). Creates a personal league with named rivals and a "Banter Cup" side-pot. ⚠ **The pairing is a round-robin drawn at pool creation, NOT a weekly random draw** — the May concept's *"randomly paired"* fails gate 5 and was overturned 2026-08-24. Since 2026-08-30 the draw is also **sealed**, opening one matchweek at a time, which is a disclosure choice and not a variance one. Design + mockups: artifact *Showdown Fight Night*.
- **Touches:** new pairing engine + duel-scoring model + `pool_templates`-style mode; reuses office mini-league, WhatsApp share, QR join, and OG-preview infra. Sub-tracks: **prep** (pairing engine, duel scoring, Banter Cup logic, schema on paper) · **animations** (Remotion server MP4 for the tunnel walk-out reveal, `next/og` previews, Reanimated + Skia in-app, Lottie hand-off) · **notifications** (below).
- **Audit 2026-07-12:** TODO — zero engine code (no pairing/duel/Banter-Cup/`pool_templates`); spec-only.
- **Effort:** multi-week epic — core ~1–2 wks, prep ~1 wk, animations ~1 wk.
- **Done when:** a 10-person pool can run a full season of weekly duels with correct scoring, standings, tiebreakers, and the Monday pairing reveal.

### Showdown notifications `Feature`
- **Is:** The engagement loop for Showdown — pairing-reveal push, duel-result push, Banter Cup standing-change push, plus deep links into the matchup card → reveal animation. Closes the virality loop (push → tap → reveal → screenshot → share).
- **Touches:** `expo-notifications` + existing `/api/notifications/*` endpoints + Resend; 4 new email templates; deep-link routing in the Expo app.
- **Audit 2026-07-12:** TODO — depends on Showdown mode; generic notification infra exists but nothing Showdown-specific is wired.
- **Effort:** ~4 days (launch-critical for Showdown).
- **Done when:** a completed gameweek fires the right pushes/emails and each deep-links to the animated matchup card.

### Avatars v1 `Feature`
- **Is:** Real profile avatars with an initials fallback. Gates Showdown matchup-card personalization.
- **Touches:** Supabase Storage bucket + `<Avatar>` component + upload UI (Expo + web) + profile screen.
- **Audit 2026-07-12:** TODO — only **initials-fallback placeholders** exist; no `avatars` bucket, no `avatar_url` column, no image upload (grep for `expo-image-picker`/`uploadAvatar` = 0).
- **Effort:** ~3–5 days.
- **Done when:** a user can upload an avatar that renders across web + mobile, with initials fallback when none is set.

### Match-day recap emails `Feature`
- **Is:** Replace the weekly recap with a per-match-day recap.
- **Touches:** `lib/push/recaps.ts` + `lib/email/resend.ts` + `AutomatedEmailsTab.tsx`; re-enable the email crons when a competition is live.
- ⚠️ **Audit 2026-07-12:** the matchday recap is **already built — but as an APNs push, not email** (`firePendingMatchdayRecaps` in `recaps.ts`, `app/api/cron/push-matchday-recap`, dedup table `push_matchday_recaps_sent`). No recap **email** template exists, and the **weekly** recap it was meant to replace is **still present** (`firePendingWeeklyRecaps` + `push-weekly-recap`). Remaining: decide push-vs-email, build the email template if wanted, retire weekly, confirm the cron is scheduled/enabled.
- **Effort:** ~1–2 days.
- **Done when:** a match day triggers one accurate recap (email if that's the decision); crons re-enabled and verified.

### ✅ Completed (verified against code, 2026-07-12)
| Item | What shipped — evidence | Note |
|---|---|---|
| Post-tournament feedback plan `Feature` | Both survey emails built — `poolAdminFeedbackSurveyTemplate` + `playerFeedbackSurveyTemplate` (`lib/email/templates.ts`), send route `app/api/admin/send-template/route.ts` (segments `pool_admins` + `past_predictors_non_admin`), super-admin UI `TemplatesTab.tsx`. | ⚠️ **"Built" was not "sendable" — see 2026-07-21 below.** Now ready; the two sends are the only remaining (ops) step. |

## 📋 Features — medium priority

### Badge unlock history `Feature`
- **Is:** Append-only record of badge unlocks so we can show "10× Lightning Rod" and per-badge timelines. (Also the persistence half of the Badge batch.)
- **Touches:** new `badge_unlocks` table + write on badge detection + read in the badge UI.
- ✅ **SHIPPED 2026-07-12 (capture half):** append-only `badge_unlocks` table (migration `badge_unlocks_history`; SQL `drafts/2026-07-12_badge_unlocks_history.sql`) + write in `lib/push/badges.ts` (idempotent upsert on every recalc) + one-time backfill of **15,934** existing unlocks. RLS: pool members can read their pools' unlocks.
- ✅ **Read half — web SHIPPED 2026-07-12:** `computeFullXPBreakdown` now takes `everEarnedBadgeIds` and unions them into the displayed badge set (display-only — XP/level stay on the live set; transient `top_dog` excluded). Wired in the web AnalyticsTab (lazy `badge_unlocks` fetch) + the entry-analytics route (so any mobile client consuming `/analytics` benefits server-side, no OTA).
- ✅ **Mobile also covered — no OTA (verified 2026-07-12):** the mobile FormTab, banter badge-flex, and activity feed all read badges from the **same `/analytics` route** (`FormTab` → `useEntryAnalytics` → `fetchEntryAnalytics` → `data.xp.earned_badges`); grep confirms **no mobile file reads `entry_xp_state.earned_badge_ids` directly**. So the server-side union reaches mobile as soon as the deploy is live.
- ✅ **Bracket-picker (`bp_*`) SHIPPED 2026-07-12:** `computeFullBPXPBreakdown` gained the same `everEarnedBadgeIds` display-only union; the `/bracket-analytics` route now **writes** earned `bp_*` badges to `badge_unlocks` (idempotent — both the pre-tournament submission-badge path and the full path) and passes ever-earned for the display union; web `AnalyticsTab` fetches + passes them. **Capture is server-side** (on any `/bracket-analytics` compute — mobile always hits it); the one edge is a web-only BP entry never computed server-side (no scoring-time BP badge path exists to hook, unlike full/progressive's `badges.ts`). **No BP backfill** — BP badges were never persisted anywhere to backfill from, so they populate lazily on next analytics view.
- **Done when:** unlocks recorded permanently + cumulative counts render — persistence, backfill, and the full/progressive **and** bracket-picker display all done. Remaining polish only: the profile trophy-case / cumulative-count *UI*, and the semantic/XP items under *Badge batch*.

### Super-admin project dashboard `Feature`
- **Is:** A lightweight visual of this roadmap inside super admin.
- **Touches:** a super-admin page reading `SPORTPOOL_PROGRAMME.md` (v1) — later possibly a `roadmap_items` table.
- **Audit 2026-07-12:** TODO — no roadmap tab in `SuperAdminDashboard.tsx`; no `roadmap_items` table.
- **Effort:** ~1–2 days (v1 read-only).
- **Done when:** the roadmap renders in super admin without hand-editing HTML.

### Creative pool-name award `Feature`
- **Is:** Admin-curated "hall of names" honouring great pool names. Lowest priority.
- **Touches:** a badge on the pool card (v1 = no voting/algorithm).
- **Audit 2026-07-12:** TODO — no code found.
- **Effort:** ~1 day.
- **Done when:** an admin can flag a pool name and a badge shows on its card.

### Enhanced super-admin stats `Feature`
- **Is:** New super-admin metrics — number of pool admins, average pool size, and how many users have deleted their account. `#SuperAdmin`
- **Touches:** the super-admin dashboard/stats page + aggregate queries over pools / members / deleted accounts.
- ✅ **SHIPPED 2026-07-12:** added to `app/api/admin/stats/route.ts` + surfaced in `StatsTab.tsx` — pool-admin count (`role='admin'` memberships: 606), average pool size (`totalPoolMembers / totalPools`), deleted-account count (`users.is_active = false`). Shown as overview-card subtitles (Users → "N deleted", Pools → "avg N", Predictions → "N admins").
- **Done when:** super admin shows admin count, average pool size, and deleted-account count, accurately — done.

### Lifetime trophy tracker `Feature`
- **Is:** Split the profile page's statistics section into its own navigable page with an achievements area — including cumulative counts of how many of each trophy/badge a user has earned. `#Achievements`
- **Touches:** profile page (web + mobile) → a dedicated stats/achievements sub-page; reads cumulative badge counts — depends on *Badge unlock history*'s append-only table for accurate lifetime totals.
- ✅ **Web v1 SHIPPED 2026-07-12:** the `badge_unlocks` gate is now satisfied (table built + backfilled). Added a **Trophy Case** section to the profile Statistics tab (`ProfilePage.tsx` `AchievementsSection`) — reads the user's `badge_unlocks` directly (RLS-safe), renders a tier-styled grid of every badge earned with cumulative "N×" counts (full/progressive + bracket-picker; Top Dog excluded as transient). Data path verified against real users (richest = Oracle 5× / Lightning Rod 5× / Stadium Regular 5×).
- ✅ **Per-badge timeline added 2026-07-12:** tapping a badge opens a modal listing which pools you earned it in (grouped by pool, with per-pool counts) + the date, via the `badge_unlocks → pools` FK. Data path verified (e.g. Oracle → Alabamaron22 ×3, Rochester ×2).
- **Known limitation:** timeline dates are the **backfill date** for pre-existing badges — accurate going forward; the *pool breakdown* is what's meaningful now.
- ✅ **All three follow-ups SHIPPED 2026-07-13:** (1) **left-pool fix** — additive `badge_unlocks` self-read RLS policy (`user_id` → `auth.uid()` via `users.auth_user_id`; migration `badge_unlocks_self_read`, draft `drafts/2026-07-13_badge_unlocks_self_read.sql`), so a user sees their own unlocks even in pools they've left; (2) **dedicated page** — the Trophy Case is now its own profile tab (`?tab=achievements`), moved out of Statistics with a full header; (3) **mobile** — a Trophy Case section on the mobile profile (`profile.tsx` `TrophyCaseSection`) reusing the `badgeIcon` medallions + cumulative counts (ships via OTA).
- **Remaining:** only the live-auth visual confirmation (can't render locally — types + data paths verified) and the mobile OTA push.

### Home-screen widgets `Feature` `Mobile`
- **Is:** Widgets so users see key info without opening the app — current pool rank, upcoming-match countdown, predictions still to make, recent leaderboard movement.
- **Touches:** iOS/Android home-screen widget extensions (WidgetKit / Expo) + a lightweight read API for the surfaced stats.
- **Audit 2026-07-12:** TODO — no widget/extension/app-group config anywhere.
- **Effort:** ~3–5 days.
- **Done when:** a user can add a widget showing at least rank + next-match countdown + outstanding predictions, refreshing sensibly.

### In-progress pool landing page `Feature`
- **Is:** A landing screen tailored to pools already underway (mid-tournament), surfacing what matters during play — current standings, recent results/movement.
- **Touches:** pool detail (web + mobile) — a mid-tournament layout variant keyed off pool/tournament state.
- **Audit 2026-07-12:** PARTIAL — the app already **defaults to the live leaderboard** on both platforms and rank-delta arrows exist (`LeaderboardTab.tsx:1106`, mobile `LeaderboardPodium.tsx:93`), but there's **no tournament-state-keyed layout variant** — the same static default serves pre/in-progress/completed pools alike.
- **Effort:** ~2–3 days.
- **Done when:** an active pool opens to an in-progress view that leads with live standings + recent movement.

### 2nd Chance Cup — full-tournament redemption `Feature` `Scoring`
- **Is:** A redemption side-game for `full_tournament` players whose locked bracket is busted. When the knockout stage starts, eligible players redraw predictions for the remaining matches and compete on a separate leaderboard — keeping busted players engaged.
- **Touches:** `full_tournament` mode — a second prediction set + separate leaderboard/scoring track + eligibility + an entry window at knockout start; scoring engine + shadow mirror.
- **Audit 2026-07-12:** TODO — no code found.
- **Effort:** ~1–2 weeks (new scoring track).
- **Done when:** after the knockout stage opens, eligible players can submit a fresh remaining-matches bracket that scores on its own leaderboard without affecting the main one.

### ✅ Completed (verified against code, 2026-07-12)
| Item | What shipped — evidence | Note |
|---|---|---|
| Admin member-management actions `Feature` | `app/pools/[pool_id]/admin/MembersTab.tsx` — view / adjust-points / unlock / promote / demote / remove / delete-entry; `point_adjustments` audit trail; mode-aware branches; mobile member-detail (`mobile/app/pool/[id]/member/[memberId].tsx`). | Full parity across all three modes. |
| Pool Info tab + non-admin leave `Feature` | Read-only Pool Info tab both platforms (web `PoolInfoTab.tsx`, mobile `PoolInfoTab.tsx`); leave via `/api/pools/[pool_id]/leave` (audit row + sole-admin guard); mobile stop-participating fix. | The PoolInfoTab 400-fix + leave are **in the pending EAS OTA** — live on web, not yet on testers' phones. |
| Activity tab — XP gains `Feature` | Mobile Activity tab real — `mobile/lib/useActivity.ts` synthesizes `xp_gain` items (match/bonus/badge XP), rendered in `ActivityCard.tsx`. | Mobile only; the web activity route stubs `xp_gain` ("NOT computed here yet") — web parity optional. |

## ⚽ Live match & rich football data

> A cluster from the board's "Others" column — richer team/player/match data plus live-match state. Mostly new api-football pulls + new detail screens; grouped so they can be built as one content system. **Audit theme (2026-07-12):** the api-football client only fetches fixtures/events/teams; the five "rich data" items below are all TODO and DB-gated. The live-state items are further along on **mobile** than web. ⚠️ **Half-superseded 2026-09-12:** the client now also speaks **line-ups, team statistics, standings, head-to-head and teams**, and `/fixtures?ids=` bundles per-player stats into a call the sync already pays for — so "rich data is DB-gated" is no longer the blocker on this cluster. What is still true is the **surface** gap: the data mostly exists and mostly renders on **mobile only**. Read each item's own dated note, not this line.

### Detailed team page `Feature`
- **Is:** Tap a team anywhere (fixtures, standings, predictions) to open a team detail page with its own tabs — squad list, honours/trophy history, etc. Parent for several items below.
- **Touches:** new team-detail route (web + mobile) + team data from the sports API (api-football).
- **Audit 2026-07-12:** TODO — no team-detail route; teams render as non-tappable flags+names.
- **Effort:** ~3–5 days.
- **Done when:** tapping a team opens a detail page with at least a squad tab and an honours/history tab.

### Full team squad `Feature`
- **Is:** A tab on the detailed team page showing the full team squad.
- **Touches:** the team-detail page (above) + squad endpoint from api-football.
- **Audit 2026-07-12:** TODO — no squad UI; api-football client has no squad/players endpoint.
- **Effort:** ~1 day (once *Detailed team page* exists).
- **Done when:** the team-detail page lists the full current squad.

### Player detail page `Feature`
- **Is:** Tap a player (from a squad, starting lineup, etc.) to see that player's history and detail.
- **Touches:** new player-detail route (web + mobile) + player data from api-football.
- **Audit 2026-07-12:** TODO — no player route or endpoint.
- **Effort:** ~3–5 days.
- **Done when:** tapping a player opens a page with their key history/details.

### Match line-ups `Feature`
- **Is:** A tab showing each team's line-up on a pitch appropriate to the sport (football pitch; formations like 4-4-2 / 4-2-3-1).
- **Touches:** match detail page + lineup endpoint from api-football + a pitch/formation renderer.
- ~~**Audit 2026-07-12:** TODO — no lineup/formation code or endpoint.~~
- ⚠️ **Audit superseded 2026-09-12 — the 2026-07-12 note is stale and was wrong to keep reading as TODO.** `getFixtureLineups` and `lineupsToRows` both exist, `match_lineups` is populated for **100% of completed fixtures across five leagues**, and [`mobile/components/match/LineupsTab.tsx`](mobile/components/match/LineupsTab.tsx) renders both sides on a real pitch from each player's `grid` — wired into [`mobile/app/match/[matchId].tsx:257`](mobile/app/match/[matchId].tsx). **Mobile is DONE. Web has nothing** — `grep` for `match_lineups`/`startXI`/`lineup` across `app/` and `components/` returns **zero** hits. The remaining work is the web surface only, not the data.
- **Effort:** ~1 day for the web surface (mobile's renderer is the reference; the rows are already there).
- **Done when:** ~~the match-detail page shows both line-ups on a pitch with formations~~ — met on mobile; **web match detail** shows the same.

### Probable XI — the line-up before the team sheet `Feature`

- **Is:** On a fixture whose team sheet has not been published, both sides shown on the pitch as a **Probable XI** — the XI each club last started, with anyone reported injured removed and a replacement promoted into the vacated shirt. Visually distinct from a confirmed line-up, labelled with its own accuracy, and replaced by the real team sheet automatically the moment the feed publishes one.
- **Why it is ours to build:** api-football has **no predicted-line-up endpoint on any plan** — probed live 2026-09-12 on our Pro key. `/predictions` is a match-*outcome* model (winner %, over/under, `advice`) and carries no player data whatsoever. `/fixtures/lineups` answers `results: 0` at 24h out; the real XI lands ~1h before kickoff, which is what `getFixtureLineups`' own comment already says. The gap between *"members are picking"* and *"a team sheet exists"* is therefore **the entire week**, and no plan upgrade closes it.

**⭐ It costs almost nothing, because we already own the raw material.** `match_lineups` holds **every completed fixture in all five leagues** — Premier League, La Liga, Serie A, Ligue 1, Bundesliga — each player carrying the provider's own `grid` "row:col". And the pitch is already drawn: `LineupsTab.tsx` + `PitchMarkings` + `lib/lineupLayout.ts` render from exactly that shape. This is **a new derivation over existing rows, on an existing renderer** — not a new data pull and not a new screen.

**⭐⭐ THE MODEL IS THE BORING ONE, AND THAT IS A MEASURED RESULT, NOT A PREFERENCE.** Backtested 2026-09-12 over **242 consecutive-fixture pairs** across the five leagues:

| model | correct starters |
|---|---|
| **repeat the XI the club last started** | **8.76 / 11 — 79.6%** |
| recency-weighted top-11 over the last 5 matches | 8.68 / 11 |
| recency-weighted, slotted by position | 8.62 / 11 |

Both cleverer models are **worse than doing nothing clever**. At three or four matches of history the frequency signal is noise and the weighted models spend it. ⚠ **Do not "improve" this into the sophisticated version without re-running the backtest on a deeper season** — the ordering may well flip once clubs have twenty starts on record, but today it does not, and the naive model is also the only one explainable in a single sentence.

Formation repeats **68.2%** of the time — and `formation` is a caption anyway. ⚠ **Position comes from `grid`, never from the formation string**, which is the rule `LineupsTab` already documents and enforces.

**⭐ The one genuinely forward-looking input is `/injuries`, and it is a hard exclusion.** Measured across 12 Premier League fixtures: **88 unique flagged players, and every single one was absent from the matchday squad** — not starting, not benched. Zero false positives. Recall is **47%** (of 15 previous starters who vanished, 7 were flagged; the other 8 were rotation, rest or tactics, which no feed predicts and this feature must not pretend to). On 24 club-sides the filter made **7 correct removals and 0 wrong ones**.

That asymmetry *is* the design: a removal is **never** a loss, because the removed player genuinely was not starting. Every vacancy the filter opens is free upside — filling it well gains, filling it badly gains nothing and costs nothing.

**⚠ `/injuries?fixture=` RETURNS EVERY PLAYER TWICE** — 14 rows for 7 players, verified live. Dedupe by `player.id`.

**⭐ One call covers a whole league.** `/injuries?league=39&season=2026` returned **451 rows spanning 40 fixtures and 122 players, unpaginated**. The feature's entire provider cost is ~1 call per league per refresh, against 7,500/day. The line-up history costs nothing — it is already in the DB.

- **Touches:** a new **pure** derivation module (last XI → injury exclusion → replacement pick) reading `match_lineups`; an `/injuries` pull added to the sync that already runs; the mobile pitch renderer, reused and given a "probable" state; web match detail (which per the item above has no line-up surface at all yet); and the scout sheet as the natural entry point.

**The disclosure gate — passes.** The one-sentence tooltip is *"This is the XI Arsenal last started, minus anyone reported injured. It's right about 8 times out of 11."* Saying the accuracy out loud does not kill the feature — it is the reason to trust it. And all the uncertainty is inherited from the sporting event, so **Decision 8's fifth gate is clear**: we add no randomness of our own.

**⚠ Traps, all already known and all already written down somewhere:**
- **Do not read `match_player_stats.is_starter`** — known-wrong; the provider sends `substitute: false` for whole squads. `match_lineups.players[].starter` is the honest source.
- **A substitute has `grid: null`** by design, so a promoted replacement must be given a slot explicitly — it inherits the vacated player's `grid`.
- **August is the weak point.** Three or four matches of history is the thinnest this model is ever asked to work from, and it strengthens every week. Launching in the opening fortnight of a season shows it at its worst.

- **Effort:** ~2–3 days on top of the existing renderer — the derivation is pure and testable, and the pull is one line on a cron that already runs.
- **Done when:** a fixture with no published team sheet shows both Probable XIs on the pitch, marked as probable, with reported-injured players excluded — and the real line-up replaces it automatically with no deploy.

**Open calls — none of these are settled:**
1. **Where it surfaces** — behind the scout sheet as a fifth card, on match detail, or both.
2. **Whether the accuracy is stated numerically** (*"8 of 11 typically right"*) or qualitatively (*"usually close"*). The gate is satisfied either way; the number is stronger and harder to walk back later.
3. **How a vacancy is filled.** Recency-weighted starts at that position is the proposal — but *"leave the shirt empty and mark it doubtful"* is a legitimate and more honest alternative that never invents a name. Given the backtest result, the humbler option deserves a real hearing.
4. **Whether it ships for all five leagues at once.** The data supports it; appetite is a separate question.

### Match events `Feature`
- **Is:** A tab (or section on the match-detail page) for in-match events — goals, red/yellow cards, subs — whatever the API exposes.
- **Touches:** match detail page + events endpoint from api-football.
- **Audit 2026-07-12:** TODO — `getFixtureEvents` IS fetched by the sync cron, but only **Card** events are kept (→ `match_conduct` for scoring); goals/subs are discarded, and there's no `match_events` table or events UI.
- **Effort:** ~1–2 days.
- **Done when:** the match-detail page lists match events (cards, goals, subs) for a live/completed match.

### Live match minutes (min / HT / FT) `Feature`
- **Is:** Show live match state — current minute elapsed, an HT indicator at halftime, FT at full-time.
- **Touches:** match cards/detail + live minute/status from api-football (`matches.live_minute`/`live_period` already populated).
- ✅ **Web SHIPPED 2026-07-12:** new shared `lib/matchStatus.ts` `getLiveClock` wired into the Results `MatchCard` — renders `45'`/HT/ET/PENS with the pulsing LIVE dot. Data already flowed (poolData `select('*')`); added the fields to `MatchData`/`ResultMatch` + mapping.
- ✅ **Bracket surface added 2026-07-12:** live clock + status wired into `BracketResultsTab` (knockout cells + Final/3rd-place cards), reusing `lib/matchStatus.ts`. StandingsTab intentionally skipped — it's group-stage standings and the group stage is complete (no live group matches). Remaining polish: explicit "FT" (currently implicit via the final-score box).
- **Done when:** live matches show the running minute, HT at halftime, and FT at full-time on **web** too — met for the Results tab.

### Match status notes (delayed / postponed / cancelled) `Feature`
- **Is:** Surface exception statuses — delayed, postponed, cancelled, abandoned, rescheduled — instead of assuming every match kicks off on time.
- **Touches:** match cards/detail + status detection (`matches.status_detail` + `original_match_date`; badging added in `00c4ae2`).
- ✅ **Web SHIPPED 2026-07-12:** `getMatchStatusBadge` (in the new shared `lib/matchStatus.ts`) wired into the Results `MatchCard` — Delayed/Postponed/Suspended/Cancelled/… render as amber/red pills. Mobile already had it.
- ✅ **Bracket surface added 2026-07-12** (`BracketResultsTab` cells + Final cards). StandingsTab skipped (group stage complete).
- **Done when:** a non-normal match clearly shows its exception status to users on **web** too — met for the Results tab.

### Key-match indicator (per player, in-pool) `Feature`
- **Is:** Flag a player's "key" matches in a pool — e.g. a very tightly predicted match, or one where the user's pick differs from the majority — to draw attention to high-leverage games.
- **Touches:** predictions/leaderboard views + a per-user/per-match calc comparing the user's pick vs the pool distribution.
- **Audit 2026-07-12:** TODO — only retrospective contrarian awards exist; nothing flags an upcoming/in-play match as key.
- **Effort:** ~1–2 days.
- **Done when:** a user sees their high-leverage matches flagged (contrarian pick and/or tight margin) in the pool.

### ✅ Completed (verified against code, 2026-07-12)
| Item | What shipped — evidence | Note |
|---|---|---|
| Live match indicator `Feature` | Web animated cues — `MatchCard.tsx` `animate-ping` "LIVE" dot, `StandingsTab`/`BracketResultsTab` `animate-pulse`; mobile LIVE cue on `LiveMatchCard`/`MatchResultRow`/detail header, all keyed off `status='live'`. | Mobile dot is static (not animated) — minor polish vs web. |
| Penalty-shootout scores on results `Feature` | Web `MatchCard.tsx:222` renders `PSO: h-a`; mobile `MatchResultRow.tsx:220` + match-detail header render `(h-a PSO)`; `home/away_score_pso` selected in read hooks. | ✅ **Already shipped** — supersedes the earlier "candidate to build" note. |

## 💬 Social & messaging

> Board "Others" cluster — connect players beyond a single pool's chat. Reuses the realtime Broadcast-from-DB infra from the July 2026 banter migration.

### Boost banter engagement `Feature` `Design` `Mobile`
- **Is:** Deepen engagement with the pool chat (banter) we already shipped — turn a mostly one-way feed into back-and-forth conversation and lift the share of members who ever post. A cluster of independently-shippable levers, not one build.
- **Why (data 2026-07-19):** organic banter = ~1,383 real typed messages from ~315 people across 118 pools — but only **~7% of members ever type**, **half of chatters post exactly once**, a **~30-person core drives a third** of all chat, and **~67% of the feed is auto "share cards" (badge-flex / standings-drop) that draw almost no replies**. Replies (<1%), @mentions, and reactions-on-text (from ~7 people total) are effectively unused. Activity spikes on match days → it's second-screen behaviour, so match-moment nudges are the biggest lever.
- **Levers (pick + sequence):**
  - **Match-moment push → chat** *(first slice)*: nudge members into banter at live beats (kickoff, goal, red card, full-time, big rank swing) via the existing push infra, deep-linking straight into the pool chat.
  - **Make share-cards conversational:** badge-flex / standings-drop / prediction-share cards should invite an inline reply or one-tap reaction instead of reading as a wall; consider auto-prompts ("Anyone catching Melanie? She just hit L9").
  - **Close the notification loop:** push/notify on @mention + reply so threads continue — today both are silent, so conversations die after one message.
  - **Discoverability:** surface the reaction / reply / @mention affordances on text messages (reactions come from ~7 people — the control is likely hard to find).
  - **First-message activation:** empty-state prompt + a re-engagement nudge for the 50% who posted exactly once.
- **Touches:** banter surfaces (mobile `usePoolBanter.ts` + `BanterSheet`, web `CommunityTab.tsx`); the rich-card types in `pool_messages.message_type` (`badge_flex` / `standings_drop` / `prediction_share`); push/email via `/api/notifications/*` + Resend + the match-day push cron; realtime Broadcast-from-DB infra (migration `022`).
- **Effort:** ~1–2 weeks for the full set; match-moment push ≈ 2–3 days as the first standalone slice.
- **Done when:** the share of members who post and the reply/reaction rate per message both climb against the 2026-07-19 baseline (illustrative targets: text-posters 7% → 15%, replies <1% → 10%).

### Direct messaging (1:1) `Feature`
- **Is:** Private 1:1 messaging between users, separate from pool chat. Today all chat is pool-scoped — no private conversations.
- **Touches:** a new DM data model + inbox UI (web + mobile); reuses realtime broadcast infra.
- **Audit 2026-07-12:** TODO — no DM/conversation table (confirmed no `direct_messages` table); all chat is `pool_messages`.
- **Effort:** ~1–2 weeks.
- **Done when:** two users can hold a private 1:1 conversation outside any pool.

### Admin messaging to pool members `Feature`
- **Is:** Let a pool admin message all members at once — announcements, reminders, nudges. Admins have no group channel today.
- **Touches:** an admin broadcast path → pool chat and/or push/email (reuses `/api/notifications/*` + Resend) + an admin UI entry point.
- **Audit 2026-07-12:** TODO — the only broadcast paths are **super-admin only** (`requireSuperAdmin`); no **pool**-admin → members path exists.
- **Effort:** ~2–3 days.
- **Done when:** an admin can send one message that reaches all pool members via in-app + push/email.

### ~~Friends list~~ `Feature` — ❌ RETIRED 2026-10-02 (Ryan)

> **Retired by Ryan, 2026-10-02** (`drafts/2026-10-02_crews_plan.md` §11 #1). Struck through, not
> deleted, so the record of why it isn't being built stays here. **Its job, keeping on playing with
> the same people across pools, is done by Crews** (*Multi-sport → Crews*). **Finding one specific
> person uses the exact username or email lookup, never a list** (*Decision 1 → Amended
> 2026-10-02*).

- ~~**Is:** Let users add each other as friends and keep a persistent cross-pool connections list. Today relationships only exist inside a shared pool.~~
- ~~**Touches:** a new friends/relationship model + friend UI (add/list) + cross-pool surfacing.~~
- **Audit 2026-07-12:** TODO — no `friends` table; every `friend` hit is marketing copy.
- ~~⚠ **2026-10-02: conflicts with Decision 1, as originally written and as amended today.** Decision 1
  says a flat "people you've played with" list is the wrong shape. Its 2026-10-02 amendment makes
  adding people *"a lookup, not a friends list; nothing to browse, no suggestions"*. Surfaced, not
  resolved: this item stays until **Ryan retires it or says what it is for.** See *Crews* under
  Multi-sport.~~ ✅ Settled: retired, above.
- ~~**Effort:** ~1 week.~~
- ~~**Done when:** a user can add friends and see a persistent list that carries across pools.~~

### Picture sharing in chat `Feature`
- **Is:** Let players share images/screenshots — and GIFs — in pool chat (brackets, results, banter, reactions). Chat is text-only today.
- **Touches:** chat composer + Supabase Storage upload + inline image rendering in the banter/chat list; ties to *Avatars v1* storage work.
- **Audit 2026-07-12:** TODO — banter composer is text + rich cards only; no image picker/upload/Storage bucket.
- **Decided 2026-09-28 (Ryan):**
  - **GIFs are FREE**, not a Pool Pro perk. This supersedes the "GIF" in `MONETIZATION.md`'s *Premium banter effects* row.
  - **Provider = KLIPY.** The Tenor API shut down on 30 Jun 2026. GIPHY production keys are priced per negotiation. KLIPY's production tier is free with no request cap. **Ads OFF** in its Partner Panel (disclosure gate) and the strictest content filter.
  - **Order:** (1) message deletion, (2) GIFs, (3) photos. GIFs ship by OTA because `expo-image` is already installed. Photos need `expo-image-picker`, i.e. a store build.
- **Step 1 — message deletion ✅ 2026-09-28:**
  - Migration `148_a_message_can_be_taken_back` (applied): the `delete_pool_message` RPC is callable by the sender, a pool admin or a super admin. It soft-deletes and scrubs the message, and broadcasts `message_delete`.
  - Web and RN: Delete in the long-press menu, and tombstones reading "Message deleted" / "Removed by a pool admin".
  - Before this, nobody could delete a message at all, even though the FAQ promised admin removal.
- **Step 2 — GIFs: built 2026-09-28, on KLIPY test keys.**
  - Migration `150_a_gif_comes_from_klipy` (applied): adds `gif` to the `message_type` CHECK. A trigger rejects any GIF whose media URL isn't https on `static`/`static1`/`static2.klipy.com`, and strips every other metadata key.
  - Web picker + MP4 bubble; RN picker + expo-image GIF bubble (OTA-able). Shared pure `lib/banter/klipy.ts`, with a RN copy kept identical by `klipyParity.guard.test.ts`.
  - **KLIPY's terms shaped it:** calls go direct from the client (no proxy), results are unfiltered and in KLIPY's order, and the search box reads "Search KLIPY".
  - **Still open:**
    - the app key in `mobile/.env.local` and EAS;
    - `NEXT_KLIPY_API_KEY` on Vercel for Preview + Development too (set for Production only on 2026-09-28). `next.config.ts` `env` maps it to the client as `KLIPY_WEB_KEY`, because Vercel refuses a NEXT_PUBLIC_ name containing "KEY";
    - request **production** access for both keys with screenshots (test keys = 100 req/hr).
- **Step 3 — photos: decided 2026-10-03 (Ryan).**
  - **Scope:** free for every pool; camera + photo library in the app.
  - **Reports** go to a super-admin Reports tab plus an email alert.
  - **⭐ App FIRST, web quickly after.** The app needs build 1.3.0 (expo-image-picker is native; runtimeVersion follows appVersion).
  - **Order:**
    1. report + block (all Banter, App Store guideline 1.2);
    2. private `banter-media` bucket with per-pool RLS;
    3. send: resize to ~1600px + re-encode, which strips EXIF/GPS;
    4. display: batched signed URLs + full-screen viewer;
    5. delete removes the file. Signed URLs can't be revoked, so deleting the file is what removes the photo.
  - **Step 3.1 — report + block: BUILT 2026-10-03** ~~(not yet pushed or OTA'd)~~. *Corrected
    2026-10-04:* `b03e294e` is on production since 2026-10-03 23:16Z (`dpl_BnCy3JJB…`). In the app it is
    only in the runtime-1.3.0 OTAs of 2026-10-04 (`cce638d1`, `8dc59ea3`). The last runtime-1.2.0 OTA
    (`7004821c`, 2026-10-03 03:25Z) predates it, so a 1.2.0 install has no Report or Block.
    - Migration `158_a_member_can_report_and_block` (applied) adds two tables:
      - `pool_message_reports`: filed only via `report_pool_message`, which snapshots server-side; super admins read and resolve.
      - `user_blocks`: own rows only, so the blocked person can never see them.
    - The unread counts skip blocked senders.
    - `POST /api/banter/report` files the report and emails `REPORT_ALERT_EMAIL` (default support@sportpool.io).
    - Message and mention pushes skip anyone who blocked the sender (admin client; it fails open).
    - Activity mentions and dashboard mentions hide blocked senders.
    - **Web:** Report and Block in the message menu; Blocked members in Profile → Account; Super Admin → Reports (`?tab=reports`).
    - **RN:** a ⋯ beside the reaction picker leads to Report (reasons) or Block, with Settings → Account → Blocked Members.
  - **Step 3.2 — photo storage: DONE 2026-10-03.**
    - The private `banter-media` bucket (5 MB, jpeg/webp) is created via the Storage API by `scripts/create-banter-media-bucket.ts`, which can be re-run safely. Storage rows are read-only from SQL, and `storage.protect_delete` blocks SQL deletes outright.
    - Migration `159_a_photo_stays_in_its_pool` (applied):
      - path `{pool}/{sender}/{uuid}.jpg`;
      - members upload only to their own folder, pool members and super admins read, and only the uploader deletes via the client;
      - `photo` message type plus a trigger: the path must be its own pool/sender, the file must exist, and only path/width/height are kept.
    - Verified through the real API: signed URL 200; the public URL, anon access and PNG are refused; **a signed URL dies (400) once the file is deleted**.
  - **Step 3.3 — sending (app): BUILT 2026-10-03**, dev client build `a68522b0`.
    - expo-image-picker + expo-image-manipulator are native, so they need build 1.3.0. They are lazy-required behind `PHOTOS_AVAILABLE`, so 1.2.0 OTAs can't crash; a guard test enforces it.
    - Resize to 1600 + JPEG 0.8 re-encode. EXIF stripping is still to be confirmed on a real camera upload with `scripts/verify-banter-photo-exif.ts`.
    - iOS picker fix: wait for the menu's onDismiss before presenting.
  - **Step 3.5 — deletion removes the file: BUILT 2026-10-03.**
    - Migration `160` (applied): a `banter_media_deletions` queue, filled by triggers on soft delete and on hard delete/cascade; `enqueue_banter_media_orphans()` covers uploads older than 1 day with no message.
    - `POST /api/banter/media/sweep` (any member, or the cron with CRON_SECRET) removes the files through the Storage API. App, web and Reports call it right after a photo delete.
    - Verified end to end on prod: signed URL 200 → sweep → 400, queue cleared.
    - ✅ Migration `161` (hourly cron `banter-media-sweep`, :07) APPLIED 2026-10-03 after the route answered 401 on prod. A manual fire of the job's exact request returned **200** `{removed:0,cleared:0,failed:0,orphans_queued:0}` (net._http_response), which proves the vault secret matches CRON_SECRET.
  - **Step 3.4 — viewer + web: BUILT 2026-10-03.**
    - RN: pinch/pan/double-tap/swipe-down viewer (`ZoomablePhoto`), eased with no bounce.
    - Web: "Send a photo" in + → file chooser → canvas resize to 1600 + JPEG re-encode → upload → message.
      - Verified in the browser: a 4032×3024 JPEG with an injected GPS+Make EXIF block came out 1600×1200 with NO EXIF.
    - Web photo bubble + lightbox (Esc/click closes).
    - Reports tab shows the reported photo, or "Photo already removed".
    - The pure module `lib/banter/photoMessage.ts` is kept identical to the RN copy by `photoMessageParity.guard.test.ts`.
    - First real app upload (2026-10-03) checked CLEAN: encoder technical tags only, no GPS/make/dates.
  - **Step 3.6 — the database asks for the sweep: DONE 2026-10-04.**
    - An app delete (00:31:28 UTC) reached the DB, but its client sweep call never removed the file, so it waited for the cron.
    - Migration `162_a_deleted_photo_goes_at_once` (applied): statement-level triggers on pool_messages (soft and hard delete) fire ONE pg_net POST to the sweep route after commit, when the queue is non-empty. A pool delete with 100 photos sends one request.
    - Verified in prod with no client call: file gone in 1.6s (signed URL 400), and the stuck 00:31 file was swept by the same run. Bucket = live photos exactly.
    - Client sweep calls kept, now redundant.
    - The app's own camera upload (00:27) checked CLEAN, with no GPS.
    - Ryan's device test 2026-10-04: library, camera, viewer, report/block and delete all confirmed working.
  - **Open:** DMCA designated agent (legal review C3), Ryan's action.
- **Effort:** ~2–3 days for photos; GIFs ~1.5–2 days.
- **Done when:** a user can attach and send an image or GIF in pool chat and others see it inline.

### ✅ Completed (verified against code, 2026-07-12)
| Item | What shipped — evidence | Note |
|---|---|---|
| Chat auto-refresh / live messages `Feature` | Migration `022_banter_realtime_broadcast` (AFTER-INSERT trigger → `realtime.send` to private `pool:{id}`); both mobile `usePoolBanter.ts` and web `CommunityTab.tsx` subscribe to that private channel (`message_insert` + `reaction_insert`/`reaction_delete`) after `realtime.setAuth()`. Web converged onto the DB broadcast 2026-07-13 — dropped its old client-to-client rebroadcast, 5s poll, and `postgres_changes` reactions channel. Both surfaces update live. | Resolves the "back out two screens to see new messages" card. |

## 🎨 Design / UX polish — post-v1

### Migrate transactional emails to the new brand `Design`
- **Is:** Bring the rest of the email system onto the RN-app identity. The two feedback surveys were rebranded 2026-07-21 via a reusable `brandedTemplate()` (`lib/email/templates.ts`) — midnight header, gold accent strip, two-tone **Sport**​**Pool** wordmark (Nunito 900), primary-blue `#3B6EFF` CTA, tokens straight from `mobile/theme/colors.ts`. Every **other** template still renders through the legacy green (`#16a34a`) `baseTemplate()` (and `supportTemplate()` on slate `#1e293b`), so a user's inbox mixes old-green and new-blue Sport Pool mail.
- **Touches:** `lib/email/templates.ts` — repoint each template's `baseTemplate({...})` call to `brandedTemplate({...})` (same param shape, so it's near-mechanical): `deadlineReminderTemplate`, `roundDeadlineReminderTemplate`, `pendingPredictionsReminderTemplate`, `emptyPoolNudgeTemplate`, `soloPoolNudgeTemplate`, `smallPoolBoostTemplate`, `startAPoolTemplate`, `weMissYouTemplate`, `readyToJoinTemplate`, `pastPredictorHypeTemplate`, `bracketFixTemplate`, `pointsAdjustedTemplate`, the `custom` path, and the automated crons. Decide whether `supportTemplate` keeps its distinct "Support" header or folds in too.
- **Watch for:** per-template inline body colours — most bodies hard-code neutral `#525252`; on the new white surface that still reads fine, but sweep for any green (`#16a34a`) accents inside bodies/buttons that would now clash. Semantic colours (`pointsAdjustedTemplate`'s +/- green/red) are intentional — leave them. Re-render each through Resend to a test inbox before shipping; `@import` Nunito degrades to system fonts in Gmail/Outlook by design.
- **Effort:** ~half a day (mechanical swap + a visual pass on all ~15).
- **Done when:** every customer-facing email renders the new brand; no template still calls the green `baseTemplate`.

### Banter sheet polish `Design`
- **Is:** Smooth out the banter sheet — reaction long-press, quick-actions anchoring, and verify share-prediction + badge-flex against real data.
- **Touches:** `mobile/components/.../BanterSheet` + reaction/quick-action components.
- **Audit 2026-07-12:** PARTIAL — sheet is feature-complete (long-press + anchoring wired); remaining is subjective smoothness + real-data verification of share/flex.
- **Effort:** ~1–2 days.
- **Done when:** interactions feel smooth and share/flex render correctly with real data.

### Round / match-week label on upcoming matches (mobile) `Feature` `Mobile`
- **Is:** On the Predictions tab, label each upcoming match with the round it belongs to, using competition-appropriate wording — "Match Week 3" (EPL), "Round of 16" (WC knockout).
- **Touches:** `mobile/components/pool-detail/PredictionsTab.tsx` + `MatchPredictionRow.tsx` / `components/home/UpcomingMatchCard.tsx`; reads round/stage off the match plus lock state.
- **Audit 2026-07-12:** PARTIAL — label infra exists (`usePoolRounds.ts` `ROUND_LABELS`, shown on the entry status pill + wizard headers) but the per-upcoming-match rows carry no round label; wording is WC-only.
- **Effort:** ~0.5–1 day.
- **Done when:** a non-admin member sees the correct round/match-week label on upcoming matches, with wording matching the competition.

### Members' / all predictions after lock `Feature` `Mobile`
- **Is:** An **all-members** feature — once predictions lock, **any** member can see every *other* member's predictions, presented as a **read-only replay of the prediction wizard flow**. Same view on **web** too.
- **Touches:** a new section/list in `PredictionsTab.tsx` + a **read-only reuse of the wizard UI** (`BracketPickerWizard.tsx` / `ProgressivePredictionWizard.tsx`) + a read of all pool entries' `predictions`; plus a web equivalent.
- ⚠️ **Audit 2026-07-12:** PARTIAL — the read-only wizard replay is **built but admin-gated** (`readOnly` prop reached only via `?viewAs=admin` from the admin Members drill-down). Remaining = expose it to **any** member after lock (mobile + web); no web equivalent yet.
- **Effort:** ~1–2 days (mobile) + ~0.5–1 day (web).
- **Done when:** after lock, any member can browse every other member's predictions on mobile and web. ⚠️ Reveal **only after lock**, or it becomes a pre-deadline cheat sheet.

### Tab-swipe jitter (mobile) `Mobile`
- **Is:** Swiping left/right between pool tabs is janky — not clean or smooth.
- **Touches:** the pool-detail tab pager + `mobile/components/pool-detail/PoolTabBar.tsx`. ⚠️ A **different** tab issue (bottom-tab size-pop) was already fixed with `enableScreens(false)` — load-bearing, don't touch; per-tab Reanimated `entering` wrappers + `detachInactiveScreens={false}` were tried and **don't** help.
- **Audit 2026-07-12:** TODO — pager impl is reasonable (Reanimated SharedValue sync) but no fix commit / profiling evidence.
- **Effort:** ~1–2 days (investigation-heavy).
- **Done when:** tab swipes hold ~60fps with no dropped frames on a mid-tier device.

### Chat scroll jitter (mobile) `Mobile`
- **Is:** Scrolling the banter/chat is janky; needs to be smoothed out.
- **Touches:** `BanterSheet.tsx` + `mobile/app/pool/[id]/banter.tsx` + `mobile/lib/usePoolBanter.ts`. Prime suspects: list virtualization, re-renders on every realtime message, scroll inside the gorhom sheet.
- **Audit 2026-07-12:** TODO — `GiftedChat` (inverted FlatList) is the named suspect; only an open-latency mount fix exists, no scroll-jitter/virtualization work.
- **Effort:** ~1–2 days (investigation-heavy).
- **Done when:** chat scrolls smoothly at ~60fps, including while new messages arrive live.

### App-loading splash screen `Design`
- **Is:** Remove the `SP` app-icon flash shown during app open *before* the splash screen — go straight to the splash, or use the same blue. `#SplashScreen`
- **Touches:** app launch/splash config (Expo splash + iOS launch screen).
- **Audit 2026-07-12:** TODO — `expo-splash-screen` + a custom `Splash.tsx` smooth the native→JS handoff, but nothing addresses the pre-splash cold-start icon frame.
- **Effort:** ~0.5 day.
- **Done when:** app open shows a single clean splash (or matching blue) with no stray icon frame.

### On-theme trophies `Design`
- **Is:** Redesign the Form-tab trophies/badges so they fit the app's design system — the current ones work but feel off-theme. `#Achievements`
- **Touches:** badge/trophy visuals in the Form tab. Cross-refs *Form tab polish* + *Badge batch*.
- ✅ **Web SHIPPED 2026-07-13:** all **23** v4 medallions (12 full/progressive + **11 `bp_*`** — the bracket art DID exist, contra the earlier "SF Symbols" note) are web-optimized into `public/badges/` (resized 160px, 588 KB total) and rendered via a shared `<BadgeMedallion>` (emoji fallback for any id without art) in the profile **Trophy Case** + the pool **analytics badge grid** (`XPProgressSection`). Web badges now match the mobile medallions instead of bare emoji.
- **Effort:** ~1–2 days (design + asset pass) — web done; mobile already uses the medallions.
- **Remaining:** mobile Form-tab `bp_*` fallback can now point at the real art (it exists); any badge without a medallion still shows emoji.
- **Done when:** trophies/badges match the design system — done on web; mobile parity for `bp_*` is the tail.

### ✅ Completed (verified against code, 2026-07-12)
| Item | What shipped — evidence | Note |
|---|---|---|
| Form tab polish `Design` | `mobile/components/pool-detail/BadgeDetailSheet.tsx` wired into `FormTab.tsx` + `BPFormTab.tsx`; tapping a badge cell opens a sheet showing its earning condition. | — |
| Slide-up save button `Design` `Mobile` | Dirty-state sticky footer — `hasChanges` gates an absolute-positioned `SaveBar` in `SettingsTab.tsx` + `scoring-config.tsx`, with content padding reserved. | — |

## 🐞 Bugs — triage (unsorted severity)

> Captured from the board's "Bug" column. Severity not yet assessed — promote into the sections above as they're triaged.

### Changing your email moves your sign-in but not your profile `Bug` `Auth` `Mobile` — logged 2026-12-02
- **Fix (2026-12-30):** the sign-in email is the real one and the profile follows it. Migration 236 + `lib/account/emailChanges.ts`, run by the league-outbox job every two minutes; email choices are carried to the new address first. System health shows how many are waiting. **Decided (Ryan, 2026-12-30): the sign-in address for all 19.** The rest of this entry is how it was before.
- **Is:** The web Profile's email change (`app/profile/ProfilePage.tsx` ~1708) calls `supabase.auth.updateUser({ email })`. That moves the **sign-in** email. Its `users` update writes only username and full name, so `users.email` keeps the old address. Nothing syncs the two: the only trigger on `auth.users` is `on_auth_user_created`, which fires on insert. Every surface then shows the old address as "your email": the app's Account Information (`mobile/lib/useHomeData.ts:296` → `mobile/app/settings/account.tsx:62`) and the web Profile.
- **Found:** On 2026-12-02 Ryan couldn't sign in on the web with the address his Profile and app both show. His sign-in email had been changed on 2026-11-03 and nothing on screen said so. Forgot password "did nothing" because `/recover` returns 200 for an address with no account (anti-enumeration). The form says "Check your email", and no email comes.
- **Scale (production, 2026-12-02):** 19 accounts have `users.email <> auth.users.email`.
  - In all 19, `users.email` is still the signup address.
  - 16 show an email change (`email_change_sent_at`), spanning 2026-06-02 to 2026-11-03.
  - **8 haven't signed in since their change.** Some may be locked out the way Ryan was.
- **Knock-ons:**
  - **Notice emails go to the old address.** `lib/notifications/outbox.ts:429` reads `users.email`.
  - **The admin "Reset password" action fails silently** for these accounts. `app/api/admin/users/[id]/actions/route.ts` passes `users.email` to `resetPasswordForEmail`, and that address has no account.
  - **The member can't switch back from the web Profile.** It compares the typed address against `users.email` (`emailChanged = email !== profile.email`), so re-entering the address it already shows counts as "no change".
- **Touches:** a sync from `auth.users.email` to `users.email`, either a trigger on `UPDATE OF email` or the profile write; a backfill of the 19; the admin reset and the web Profile reading the sign-in email; the auth email change flow (confirmation behaviour).
- ⚠️ **Decision needed before the backfill:** which address is right for each of the 19? The sign-in email is what works for signing in. But the old address may be the one the person actually reads. Ask before overwriting.
- **Effort:** ~0.5–1 day, plus the backfill decision.
- **Done when:** changing your email updates what the app and web show. The mismatch query returns 0 and is kept as a check script. Admin reset reaches the address the person signs in with.

### Mobile web-export breaks `eas update --platform all` `Bug` `Mobile`
- **Is:** `eas update` with its default `--platform all` fails during the **web** export's static render — `mobile/lib/supabase.ts:16` calls `expo-secure-store`'s `getItemAsync` in a Node context where the native module doesn't exist (`getValueWithKeyAsync is not a function`), aborting the export. Native iOS/Android bundles export fine. Hit during the 2026-07-12 tie-break OTA.
- **Touches:** `mobile/lib/supabase.ts` auth-storage adapter — guard SecureStore behind `Platform.OS !== 'web'` with a web/SSR-safe fallback. Web isn't a shipped Expo surface, so the **interim workaround is `eas update --platform ios` + `--platform android`** (what shipped the tie-break OTA).
- **Effort:** ~0.5 day.
- **Done when:** `eas update` (all platforms) completes without the SecureStore crash.

### Align quick-chat rich cards (web vs mobile) `Bug` `Design` `Mobile`
- **Is:** Rich cards in quick chat render differently on web vs the React Native app; they should look the same. `#BanterChat` `#Mobile`
- **Touches:** rich-card rendering in banter/quick-chat on both web and `mobile/`.
- **Audit 2026-07-12:** TODO — two separate implementations with **divergent metadata contracts** (web writes `entries`/`badges`; mobile reads `top_entries`/`badge_count`), so a card authored on one platform falls back to plain text on the other.
- **Effort:** ~1–2 days.
- **Done when:** a given rich card looks consistent across web and mobile.

### Pending-submissions logic (multi-entry) `Bug`
- **Is:** Fix the "all entries submitted?" logic for pools that allow more than one entry per user — the mobile "pending" notice should account for *all* of a user's entries. `#EntrySubmission`
- **Touches:** the submission-status checks (mobile dashboard notice + related surfaces) for multi-entry pools.
- **Audit 2026-07-12:** TODO — `useHomeData.ts:555` keys `needsPredictions` to the single best entry, not all entries.
- **Effort:** ~0.5–1 day.
- **Done when:** multi-entry pools correctly report submitted vs pending across all of a user's entries.
- ⚠️ **Probably resolved by deletion, 2026-08-25.** See *Submitting an entry is a step that shouldn't exist* in **🔥 Now** — if nobody submits, "have all my entries been submitted?" is not a question a member can get wrong, and this notice becomes "you have N matches without a pick" per entry. Don't fix this one first.

### Live-update tabs on member removal `Bug`
- **Is:** When a pool admin removes a member, all tabs should live-update — e.g. the Fees tab should immediately reflect the reduced pot. `#DeleteMember` `#LiveUpdates`
- **Touches:** member-removal path + live refresh of dependent tabs. Relates to *Admin member-management actions*.
- ⚠️ **Audit 2026-07-12:** PARTIAL — web `MembersTab` **does** call `/recalculate` (contrary to the board framing); the real gap is **no web realtime `pool_members` subscription** (mobile has one), so other viewers don't live-update. Also mobile removal omits the recalc call.
- **Effort:** ~1 day.
- **Done when:** removing a member updates every affected tab without a manual refresh.

### Match-detail page bug (app dashboard) `Bug`
- **Is:** A reported bug on the match-detail page reached from the app dashboard. Card has no detail.
- **Touches:** TBD — match-detail page in the mobile app.
- **Effort:** TBD — needs repro/specifics first.
- **Done when:** the (to-be-specified) match-detail issue is reproduced and fixed. ⚠️ **Needs specifics before it's actionable.**

## 📱 Mobile

### Pool card: level + form dots wrong (mobile) `Bug` `Mobile`
- **Is:** On the "Your Pools" tab, pool cards show correct **rank** and **points**, but the **Level** doesn't match the pool-detail Form tab and the **form dots** are missing or incomplete.
- **Touches:** two distinct root causes, both spanning `mobile/lib/useHomeData.ts` + `mobile/components/pools/PoolListItem.tsx`:
  - **Level** — the card computes `getLevel(pool.totalPoints)` (a *points*-based table) while the app shows an *XP*-based `current_level`.
  - **Form dots** — built from an unbounded `match_scores` query (`.in('entry_id', allEntryIds)`, no `.limit()`), so entries past PostgREST's 1000-row cap get empty/partial dots.
- **Audit 2026-07-12:** TODO — both root causes confirmed still present; `useHomeData.ts` never reads `entry_xp_state`. **Note:** `entry_xp_state` has `current_level` but **no `last_five` column** — the durable form-dots fix needs it added.
- **Effort:** ~0.5–1 day.
- **Done when:** the card's Level matches the Form tab and form dots render the correct last-5 for every pool. **Durable fix:** source both from precomputed `entry_xp_state` columns (`current_level` + a new `last_five`). Folds into *Leaderboard precompute*.

### Mobile error triage `Mobile`
- **Is:** Deferred residuals from the June error review.
- **Touches:** `user_presence` RLS failures (172k failed inserts); push-cron duplicate-key races (need `ON CONFLICT`); bracket-picks mobile submit gating.
- ⚠️ **Audit 2026-07-12:** PARTIAL — **2 of 3 done**: push-cron dedup ✅ (claim-on-insert pattern across all `push_*_sent` tables), bracket submit gating ✅ (`BracketPickerWizard.tsx:162`). Only `user_presence` RLS remains (a DB-side policy; also ships with the presence OTA).
- **Effort:** ~0.5–1 day (presence RLS only).
- **Done when:** zero presence RLS errors, zero duplicate-key errors, and bracket submit gates correctly on mobile.

### Expo migration eval `Mobile`
- **Is:** Evaluate replacing the Swift iOS app with Expo/RN for iOS + Android (post-WC).
- **Touches:** decision/spike, not a fixed build — assess feature parity + store deployment.
- **Audit 2026-07-12:** TODO (as a formal deliverable) — effectively **in progress**: the `mobile/` Expo app is already the go-forward customer surface; only the written go/no-go is outstanding.
- **Effort:** large — a scoping spike first, then a phased build if greenlit (weeks).
- **Done when:** a go/no-go decision with a scoped plan.

### ✅ Completed (verified against code, 2026-07-12)
| Item | What shipped — evidence | Note |
|---|---|---|
| Push + banter notification parity `Mobile` | `usePoolBanter.ts:620/639` call `notifyMessage`/`notifyMention` → `/api/notifications/{message,mention}` (`api.ts:594/575`); comment confirms it matches the Swift app's dual-endpoint behavior. | On-device confirmation after the OTA ship is the only follow-up. |

---

## 🌍 Project: Multi-sport platform

> Generalize the single World Cup product into a reusable multi-competition platform. **Audit 2026-07-12:** the foundations are genuinely **TODO** — the schema is hardcoded to a single tournament (`00000000-…-0001`, 63 files reference `tournament_id`, zero reference any competition abstraction); ingestion is one api-football integration with no adapter; no `pool_templates`/`survivor`/catalog exists.

**Product decisions below were settled 2026-07-25** and are not open for re-debate without a reason.
The *why* is recorded alongside each so the argument doesn't have to be re-run. Research behind them:
competitor UX across 14 platforms, a pool-format taxonomy, and behavioural research on retention and
organiser motivation.

---

### Decision 1 — The durable object is the Crew

A **Crew** is permanent. A **pool** (one crew playing one competition) is time-boxed and archives.
Today those are collapsed into one row — which is why the same group re-assembles from scratch every
season, and why the current `lifecycle` vs `accepting_members` work is harder than it should be (two
lifetimes modelled on one row).

- **Plural.** A person belongs to many crews — work, five-a-side, family. They overlap and have
  different tones. *This is why a single flat "people you've played with" list is the wrong shape:
  it merges distinct social circles.*
- **Keeps history** — all-time record, past seasons, rivalries.
- **Three ways to create, no gate:** (1) at pool creation — *"Save these 12 as a crew?"* — the
  primary path; (2) directly, any time; (3) discovered from a repeat group, as a **fallback**.
- **Captain + co-captain from the start.** Creator is captain. Co-captain exists day one so a crew is
  never frozen behind one dormant person.
- **Captain ≠ pool admin.** Captain owns *people*; a pool admin owns *one season*. Lets the
  season-running role rotate while the crew stays stable — and creates new admins from inside a group
  that already exists.
- **Any member can start a pool**; they become that pool's admin, and it still counts as the crew
  playing (carries crew history).
- **A crew can run several pools at once** — the office does the World Cup *and* March Madness.
- **Removal = "stops getting invited", not "erased".** History survives; the removed person is not
  notified.
- **Banter stays per pool**, not per crew.

#### Amended 2026-10-02 (Ryan)

> The 2026-07-25 text above stays as written. Where the two differ, **this amendment governs.**
> Settled with Ryan while planning Crews: `drafts/2026-10-02_crews_plan.md` §2 and §9 (committed
> `86736d88`), all nine questions marked decided. Recorded here, not re-argued.

- **Membership, now defined** (it wasn't before). You are in a crew because you **played** in one of
  its pools, **or** you **accepted** a direct add. Played = in automatically, because playing together
  is the consent. Added = one *Join / No thanks* card, once.
- **Route (2), "directly, any time": kept, and now defined.** My Crews → New crew → name it → add
  people.
  - Adding someone is a **lookup by exact username or email**, not a friends list. Nothing to browse,
    no suggestions, no "people you may know".
  - The **captain and co-captain** can add people.
  - Directly added people **accept once** (*Join / No thanks*).
  - An email with **no account** gets **one invite email from SportPool**. It names the captain, once
    and previewed (*Decision 2 → Clarified 2026-10-02*).
    - **Decided 2026-10-02 (Ryan), R36: that invite is claimed by a one-time link in the email, never
      by signing up with the address.** He chose it over turning on *Confirm email* product-wide, and
      over dropping no-account email invites for now. Whoever opens the link, signed in, can take the
      invite, and the link works once. *Relayed by the building session; recorded in plan §5 and §8b
      (`d89a3181`). Built in `42579aca`, ~~unpushed~~ on production since 2026-10-03 (corrected
      2026-10-04).*
- **Route (3), suggested crews: stays parked.** It was parked on 2026-09-28. ⚠ That parking was never
  recorded in this programme, and the only written record of it is the Crews plan §10.
- **Co-captain "from the start" is now optional,** with a standing *"Pick a co-captain"* nudge on the
  crew page until one is set. For a direct crew, the nudge starts once someone joins. Being made
  co-captain adds one Activity history line, with no card.
- **Departure: settled.** This was listed under *Still open* as *Crew-departure semantics*.
  - **Leaving** takes one tap. Your history stays, and your open seats are released.
  - **Removal** means no more seats. The removed person is **not notified**, as the original
    decision already said.
  - **Exits stick.** Joining a crew pool by link does **not** put you back in the crew: you play the
    pool and stay out of the crew. Someone who **left** can **Rejoin** from the crew page. Someone who
    was **removed** comes back only if the captain or co-captain adds them again, which needs one Join
    tap.
  - **Captain succession:** the co-captain takes over. If there isn't one, the longest-standing
    member does (earliest `joined_at`; tie → most crew pools played). They get one Activity history
    line, and the crew page shows *"Captain: Marcus (since Dave left)"*.
  - **The last member leaving closes the crew.** Its history is kept but never shown, and it gets no
    seats.

### Decision 2 — Crews join a new season by held seat

Crew membership is consent to the **group**, not to every **competition**.

- **Held seat** — a reserved, visible spot (*"your spot's saved, picks lock Friday"*), shown as
  **pending**, not as an entry. **Releases at first lock** if unused, so there are no ghost entries
  on zero and nobody is publicly shown having failed to turn up.
- **Pool stays joinable after first lock** for long competitions — week 3 of 38 is viable; a bracket
  is not.
- *Why:* auto-join makes the **pool** pay (dead leaderboard); invite-only makes the **captain** pay
  (chasing — the second-most-cited reason organisers quit). The held seat makes the **platform** pay.
- **One reminder**, SportPool-branded. **Never in the captain's name** — LinkedIn survived the
  contact import and the first invite in *Perkins*; it lost $13M over reminders sent in users' names.
  *(Clarified 2026-10-02 for the direct-add invite email: see "Clarified 2026-10-02" below.)*
- **Roster review screen with reasons** ("email bounced", "never picked last season", "dormant 6
  months"). All checked by default except hard failures. A service to the captain, not a chore.
- **Run it back** stays as the one-tap shortcut: carries **the admin's own past setup** (competition,
  format, scoring), with **the crew chosen separately** — so "same setup, different group" is
  first-class. Guard against a crew already playing that competition.

#### Amended 2026-10-02 (Ryan)

> The text above stays as written. Where the two differ, **this amendment governs.** Source:
> `drafts/2026-10-02_crews_plan.md` §2 and §9.

- **Roster review is done by whoever starts the pool,** not "a service to the captain". Decision 1
  already lets any member start a pool.
- **"Guard against a crew already playing that competition" is now a confirm, not a block.** For
  example: *"Bermuda Office is already playing the Premier League (Pick'em). Start another?"* A crew
  running Pick'em **and** LMS in the same season is the Decision 3 range working as intended.
- **Seats never exceed the pool's tier member cap,** so a saved spot is always a real promise. The
  caps are Free 10, Plus 30 (`pool_tier_member_cap`, `lib/migrations/075_free_tier_caps.sql:99`,
  verified).
  - Roster review says it plainly (*"Bermuda Office · 14 people. A Free pool holds 10."*) and offers
    **Go Plus** or **choose who gets the spots**.
  - People who are unticked get no seat and aren't told.
  - Upgrading before first lock re-opens the review for the rest.
  - The server refuses more seats than the cap allows, so this isn't only a UI rule.
  - People who join by link still hit the cap, as they do today.
- **Pending seats inside a pool: a count for members, names for the pool admin only.** Members see
  *"9 in · 3 spots saved"*. The admin's Members tab lists who is still pending. Declined seats are not
  listed, and the leaderboard is untouched.
- **Crew cards live in Activity → Needs you,** next to picks. There are three: **saved spot**,
  **direct-add invite** and **keep this group together**. **All three light the Activity tab dot.**
  The existing rule needs no change: `activity.needsYou.length > 0 || activity.unreadMentions > 0`
  (`mobile/app/(tabs)/_layout.tsx:70`, verified).
- *Plan scope, not a ruling:* the roster reason *"email bounced"* is **not in v1**. Bounces live in
  Resend, not Postgres, so it needs a webhook. The decision's text keeps it.

#### Clarified 2026-10-02 (Ryan): invitations name who asked

> A **clarification** of *"never in the captain's name"*, **not an exception** to it. Source:
> `drafts/2026-10-02_crews_plan.md` §5 (invite-email bullet) and §11 #4, committed `2d848086`.

> **Invitations name who asked, once, previewed. Reminders never do.**

- The one invite email, sent when a captain or co-captain adds an email address with no account
  (Decision 1 → Amended), **names the captain**.
  - It comes **from SportPool** and is worded *"Dave asked us to invite you…"*. It is never written as
    if Dave wrote it. Plural "we" voice.
  - **The captain sees the exact email before pressing Invite**, for example *"We'll send
    mia@example.com one email: …"*.
  - It is **sent once**, with no follow-ups.
- **Seat notices and the single reminder still never name the captain.** The original rule stands
  for everything except that one invitation.
- *Why this is a clarification:* the $13M lesson above is about **reminders** sent in users' names.
  An invitation the captain asked for, saw and sent once is the captain's own act.
- Disclosure gate: *"We email your invite once, from SportPool, and say who asked us to"* survives a
  tooltip.

### Decision 3 — The format screen stays, as a one-tap confirmation

- Recommended format **pre-selected**; primary button names it (*"Continue with Pick'em"*).
  **Skipped entirely** when only one format exists, and by Run it back. Shows crew history.
- *Why keep it:* **the formats are the product.** For a multi-sport app, the fact a league crew can
  play Pick'em, Showdown or Last Man Standing *is* the range. Hiding it makes SportPool look like a
  one-trick pick'em app. ⚠ **Names corrected 2026-07-30** — this line previously read *"Score
  Predictor, Last Man Standing or Final Table"*, which predates **Decision 9**: Final Table is an
  add-on rather than a mode, Showdown is the third mode, and there is now a Results/Scores depth axis
  the old list had no room for.
- **A format is a named preset that carries its own scoring.** The admin chooses a game, never
  assembles one.
- **Crew selection lives on the name screen:** *Name · Crew · Who can join · Create*. "No crew" is
  valid → share-link path, then *"save these people as a crew?"*.

#### Amended 2026-10-02 (Ryan)

> The text above stays as written. Where the two differ, **this amendment governs.** Source:
> `drafts/2026-10-02_crews_plan.md` §2 and §9 #6.

- **Crew pools are always Private, and never listed in Discover.**
  - The database enforces it with `CHECK (crew_id IS NULL OR is_private)` on `pools`, so it isn't only
    a hidden toggle. Admins write `pools` directly from mobile Settings.
  - The "Who can join" switch is hidden once a crew is picked, and the Settings Visibility toggle is
    hidden for crew pools.
  - Sharing the link still brings people into the crew.
  - ~~⚠ The constraint is planned (migration 151, then 152, then 153 `_a_crew_is_who_played`,
    renumbered as 151 went to R32's fix and 152 to R34's) and not built.~~ ✅ **Live since 2026-10-02 as
    `pools_crew_pool_is_private`**, in migration **`154_a_crew_is_who_played`**
    (`lib/migrations/154_a_crew_is_who_played.sql:132-133`, verified; applied `20261002233759` per
    the building session; commit `20d4740f`). It was renumbered a third time because 153 went to
    Crews P2 + P3. As built it reads `crew_id IS NULL OR is_private IS TRUE`. It uses `IS TRUE`
    because `is_private` is nullable, and a NULL would pass a plain CHECK. No pool has a crew yet. The
    two UI hidings above are **not built** (step 6 and later).
  - **Refined 2026-10-02, later the same day (Ryan; plan §9 #6 and §11 #2):** "always Private" meant
    **never listed**. Today, with two levels, that is `is_private = true`. Once the strict level exists
    (*Decision 5 → Amended 2026-10-02*), a crew pool may be **Invite link** (the default) or
    **Private** (request to join, and crew members skip the queue). It is **never Public**.
- **The "Unlisted" wording in the concept mock was wrong.** It appears at
  `mobile/app/crews-concept.tsx:457` (*"Unlisted · anyone with the link"*, verified). Privacy today is
  one boolean, `is_private`:
  - **Public** is listed in Discover (`app/api/pools/search/route.ts:26`, `.eq('is_private', false)`).
  - **Private** means joining by code or link only.
  - New pools default to Private (`app/api/pools/create/route.ts:348`, `is_private ?? true`).
  - Verified this pass.
- ~~⚠ **This cuts across Decision 5. Surfaced here, not resolved.**~~ Decision 5 names **three** states:
  *private · unlisted (the default) · listed*. The schema has **two**. What the product calls
  **Private** (join by code or link, never in Discover) behaves like what Decision 5 calls
  **unlisted**. Decision 5's stricter *private* does not exist. So "always Private" here means
  `is_private = true`. ~~Whether Decision 5's third state is still wanted is Ryan's call.~~
  ✅ **Settled 2026-10-02 (Ryan): three levels are kept, and the strict one is to be built** as its own
  item. See *Decision 5 → Amended 2026-10-02*. *(Restored to this file at the end of the day. It was
  in the HTML but had dropped out of the markdown. See *Where this stands → Drift, end of day*.)*

### Decision 4 — Sport filters, tournament ranks

- **Sport is asked once in onboarding** (~9 options, one screen, skippable) — not in the wizard. It
  powers the create picker, Discover, **and** "starting soon" notifications.
- **Filter on by default**, with a visible "Only sports I follow" toggle.
- **Event-driven breakthrough** — a competition punches through only when *starting soon* **and**
  *big*, honestly labelled. **Dismissible for that season.** Deliberately rare: a permanent "other
  sports" shelf becomes furniture.
- **Tournament preference ranks; it never filters.** Chips expand within the same onboarding screen;
  tap nothing and you get the whole sport. *A Premier League fan still wants the World Cup — narrowing
  must never hide a major event in a sport they follow.* Plus "Notify me" per competition, and derive
  the rest from behaviour.

### Decision 5 — Discover lists all public pools

- **All pools set to public are listed** — not a curated shelf. **Quality is a ranking problem, not a
  membership problem:** sort by joinability, share who actually picked, fill velocity, proximity to
  start. Dormant pools are listed but sink.
- **Honest state on every card** — *"Opens 8 Aug · 12 joined"* / *"Live · matchweek 3"* / *"Closed"*.
- **Three-way privacy:** private · **unlisted** *(stays the default)* · **listed** (opt-in).
  ⚠ **2026-10-02:** the schema has two states, not three (`pools.is_private`). Today's "Private"
  behaves like *unlisted* here. ~~Surfaced, not resolved: see *Decision 3 → Amended 2026-10-02*.~~
  ✅ Settled the same day: see *Amended 2026-10-02* below.
- **Report path + fast unlist** — a listed pool is content published under our logo.
- **Official SportPool pools per major competition** — always live, guaranteed-good first experience
  for a crewless user, and a controlled surface for testing formats. Branded-pool machinery exists.

#### Amended 2026-10-02 (Ryan): three levels kept, and the strict one gets built

> The text above stays as written. Where the two differ, **this amendment governs.** Source:
> `drafts/2026-10-02_crews_plan.md` §11 #2 and §9 #6, committed `2d848086`.
>
> *Restored to this file at the end of 2026-10-02.* It was recorded that afternoon and shown in the
> HTML, but it never reached the committed markdown (`c4622ef7`). Re-verified against plan §11 #2.
> Nothing in it is new.

- **Three levels, kept.** These are their names in the app:

  | In the app | Decision 5's word | Who can join | In Discover | Exists today? |
  |---|---|---|---|---|
  | **Public** | listed | anyone | yes | yes: `is_private = false` |
  | **Invite link** | unlisted *(the default)* | anyone with the code or link | no | yes: it is today's "Private", **relabelled, with behaviour unchanged** |
  | **Private** | private | **request to join**; the pool admin lets them in | no | **no** |

  New pools already default to Invite link: `app/api/pools/create/route.ts:348`, `is_private ?? true`
  (re-verified at the end of 2026-10-02).
- **How the strict Private works:**
  - Someone holding the link sees *"Request sent"*.
  - The pool admin gets *"Sam wants to join · Let in / No"* in **Activity → Needs you**.
  - **Crew members skip the queue.** Their held seat lets them in.
- **Crew pools may be Invite link (the default) or Private, never Public.** This refines Crews
  decision 6 (*Decision 3 → Amended 2026-10-02*): "always Private" meant **never listed**. Today, with
  two levels, that is `is_private = true`, and since migration 154 the database enforces it.
- **The strict level is its own backlog item, not part of the Crews build:** *Pool privacy: three
  levels* (*Foundational work items*, below). It is planned and not started. **The join route's
  bare-`pool_id` gap is closed in the same work**, cross-referenced to **R32**.
- **The schema today is one boolean, `is_private`**, so this needs a visibility column or enum. Its
  design belongs to that item.

### Decision 6 — Scoring: one canonical scale, presets, locked at kickoff

- **100 / 75 / 50 is canonical.** Collapse the three disagreeing default sets into one exported
  constant. See *Scoring config is internally inconsistent* under 🔥 Now.
- **Named, versioned presets for new pools**, replacing the 43-knob surface. *(Assumed: the 622
  existing pools are grandfathered — re-scoring finished pools would be indefensible. Not explicitly
  ruled.)*
- **"Advanced" means a different game, not different numbers** — an admin asking for advanced scoring
  wants a confidence ladder or upset bonus, not `quarter_final_multiplier = 3.7`.
- **Scoring locks at first kickoff**, enforced by a **DB trigger** — mobile writes directly, so the UI
  is not a gate. Same lesson as `trg_enforce_prediction_before_kickoff`. Super-admin override requires
  a written reason and notifies members.
- Comparable scoring across pools is a **hard prerequisite for Showdown** — H2H duels need comparable
  weekly scores.

### Decision 7 — Platform as referee; admin keeps real powers up to kickoff

Admins don't quit from workload. A study of 71 lapsed community moderators found **conflict and time
ranked above workload**, with high emotional exhaustion and low task stress. They quit over the
argument, not the admin panel.

- **Platform enforces** locks, deadlines, round opening, reminders, scoring — **and says so in the
  UI** (*"SportPool locked picks — your commissioner can't change this"*), giving the admin something
  to point at. **Admin chooses** format, preset, roster, tone, house rules.
- Automate the *chores*, never the *choices* — removing judgment and autonomy together turns the
  commissioner into a spectator with a title.
- **Auto round-opening is a prerequisite, not polish.** The progressive World Cup needed super-admin
  bulk updates for 7 rounds; the EPL is 38 matchweeks × every pool.
- **The override wall is kickoff, not the deadline.** Freely allowed up to kickoff: extend a deadline,
  reopen a round for everyone, **reopen for one specific member**, nudge/remove/re-invite. **Nothing
  is accepted after a match starts, by anyone including super-admin.** *The risk isn't that admins
  cheat — it's that they can be accused of it.*
- **Members see the override log** (*"Ryan reopened matchweek 3 for Dave — 14:02, before kickoff"*).
  This **protects** the admin: it's their proof they were fair.
- **Wrong results route to super-admin**, fixed once at source — an admin hand-editing a result would
  create divergent realities across 600 pools.
- **Archive, not delete** — see the 🔥 Now item; Delete Pool is removed from admins entirely.
- **Instrument admin retention.** Currently invisible on every dashboard, and it is the biggest lever
  we found:

  | Path | Yield |
  |---|---|
  | +10% more admins (477 → 525) | +365 players |
  | +10% players per admin (7.6 → 8.4) | +382 players |
  | **Prevent 20% of admin churn (~95 admins)** | **+722 players** |

  An 11.6% organiser rate is ~**ten times** the classic ~1% creator benchmark — an outlier to defend,
  not a funnel to fix. The 478th admin is by construction the person with the smallest, least
  enthusiastic group.

### Decision 8 — The ethical test

The **disclosure gate** (top of this document) is adopted as a real gate, and is recorded in
`CLAUDE.md` (2026-07-25) so it fires when a feature is *proposed* rather than at merge time. The full
five, for genuinely new mechanics:

1. **Disclosure** — would it survive being explained in a tooltip?
2. **Affect** — which emotion does the work, and would the user thank you for it? Anticipation, pride,
   rivalry: fine. Guilt, shame, obligation, manufactured FOMO: not.
3. **Symmetry** — is exit as easy, fast and prominent as entry?
4. **Substitution** — does the user end up with more of what they came for, or just more sessions?
   Pair every mechanic with a quality counter-metric.
5. **Variance provenance** — is every element of uncertainty **inherited from the sport**? Randomness
   *we* add is gambling design whether or not money moves.

Standing check: assume a 15-year-old is in a family pool.

### 🧩 Modes, scoring and "power-ups" — where the spec lives (added 2026-08-23)

Asked directly by Ryan, so answered in one place rather than left across three documents.

**The mode and scoring spec is Decision 9, immediately below.** It is settled and complete: three
modes (Pick'em, Showdown, Last Man Standing), a Results/Scores depth axis on the first two, Final
Table as an add-on any mode can carry, plus the tiebreak cascade and the reasoning for each.

**There is no power-ups document, because there are no power-ups.** The one power-up-shaped mechanic
ever proposed — **the banker**, nominating one fixture to count double — is **REJECTED** in Decision 9
on the disclosure gate: it is pools jargon that has to be taught before a first pick, which taxes
exactly the people Results depth exists to include. The recorded fallback, if duels prove too flat,
is a **Match of the Week worth double, chosen by us** — no jargon, no extra input, one shared game
the whole pool watches. Explicitly **not for launch**. Anything power-up-shaped proposed in future
must pass the disclosure gate in `CLAUDE.md` and the five gates in *Multi-sport platform → Decision
8*, of which the fifth is the binding one here: **all uncertainty must be inherited from the sporting
event.** A mechanic that adds randomness of our own is gambling design whether or not money moves.

**What is actually BUILT — updated 2026-09-02.** The whole grid is built and migrated. The column
that matters is not *built* but *deployed*: `origin/master` is **225 commits behind** (was 32 on
2026-08-28), so **every ✅ below is running only on `Development`.** ✅ *Corrected 2026-10-04: all
of it has been on production since 2026-09-11. The "⛔ undeployed" cells are struck below.*

| | Results (H/D/A) | Scores (exact goals) | Migrations |
|---|---|---|---|
| **Pick'em** | ✅ built, ~~⛔ undeployed~~ deployed 2026-09-11 | ✅ **LIVE in production** | 055/057/059/063, 064–066 |
| **Showdown** | ✅ built, ~~⛔ undeployed~~ deployed 2026-09-11 | ✅ built, ~~⛔ undeployed~~ deployed 2026-09-11 | 083–085, 095, 100, 116–118 (sealed draw, **applied**), 119, 120, **121** (duel points, applied), **122** (recap marker, applied), 123, 127, 128, 129, ⚠ ~~138~~ (never applied), **164–165** (the draw waits for the pool, **applied 2026-10-04**). ⚠ *2026-10-04: the "⛔ undeployed" cells on this row were stale, and are corrected. Showdown is live (see* Projects*)* |
| **Last Man Standing** | ✅ built, ~~⛔ undeployed~~ deployed 2026-09-11 — its own pick shape, no depth axis | | 086–088, 097, 115 |
| **Table** | ✅ built, ✅ deadline rules LIVE | | 077–082, 089–093, ⛔098, 099, 104, 107, 109, 110, 112, 113, 114 |

~~Only the **Scores** cell of Pick'em is reachable by a member today, and only because it is what the
24 Aug code already did.~~ *(True on 2026-09-02. Since the 2026-09-11 deploy every cell's code is on
production; which cells the create wizard offers today was not re-checked here.)* Table is a standalone MODE, not the add-on this section originally called
it — Decision 9 amended 2026-08-24.

⚠ **The migration column now records apply status unevenly, and that is the honest state.** 111,
116, 117, 118, 121 and 122 carry apply records; **119, 120, 123–129 do not, and this repo cannot
tell you.** Establish it by hashing `prosrc` before the deploy — *"a migration file saying it was
dumped from `pg_get_functiondef` is a claim, not evidence"* (*Migration files drift from
production*), and *"absence of a record is not evidence of non-application"* (**R19**).

🔴 **One of them is already biting.** Migration **121** makes a duel worth **500** and is applied in
production; the deployed `DuelsTab` classifies anything that is not exactly **3 or 1** as a LOSS. The
moment a duel settles, a member who won is shown a defeat. Raised in
`drafts/2026-08-31_showdown_duel_points_plan.md` §9 **before** matchweek 2 settled; still true.

🆕 **Full Table Prediction — added by Ryan 2026-08-24, ❌ not built.** Rank all 20 clubs before the
season locks, set for the season, shown live against the real table. ⚠ It contradicts Decision 9's
*"not twenty positions nobody has an opinion about"*; the sub-plan resolves that by storing the full
ordering always and making **what gets paid for** a profile — `full_table` (Ryan's request) vs
`headline_only` (Decision 9's Final Table, unchanged). Design, scoring, lock semantics and the
disclosure-gate check are in `drafts/2026-08-24_league_pools_full_plan.md` §3.

So a Premier League pool today is **Pick'em at Scores depth**: two integers per fixture, scored
exact / winner_gd / winner / miss at flat prices from the `group_*` tier — 100 / 75 / 50 / 0 by
default. No multipliers, no bonuses, no bracket gate.

⚠️ **Two live consequences of that gap, both from Decision 9's own text:**

1. **Scores is the wrong default for a ten-month season, and Decision 9 says so.** 10 fixtures × 38
   matchweeks in exact scorelines is **760 numeric decisions** — "a month of World Cup scorelines is a
   burst; ten months of them is homework". Results was to be the pre-selected recommendation and is
   the mode most likely to keep a casual member picking in November. Shipping Scores-only inverts the
   recommendation.
2. **Results needs a real `predicted_outcome` column** — Decision 9 warns explicitly against encoding
   H/D/A as sentinel scorelines (1-0 / 0-0 / 0-1), because they would score as genuine **exacts** and
   show members a fabricated "predicted 1-0" they never picked. Per the `entry_xp_state` lesson the
   migration ships **before** any code names the column.

Decision 9 also notes Results is cheap once the column exists — `getWinner()` already exists and the
engine already resolves winner-vs-winner before paying out, so it is **a mode flag on the league
engine, not a second engine**.

> ✅ **Both closed 2026-08-28.** `league_predictions.predicted_outcome` is real (064), the engine
> judges on it (066), and the wizard pre-selects Results (`create/route.ts` — anything that is not
> the string `'scores'` resolves to `'results'`). Neither is reachable by a member until the branch
> ships.
>
> 🔴 **What the gap left behind, and it is live.** A pool created before the wizard has
> `league_depth = NULL`. The engine reads that as **Scores** — deliberately, byte for byte (066).
> The copy layer reads it as **Results**, because three sites derive the wrong half of the pair:
> `const scores = depth === 'scores'`. So a NULL-depth pool is *described* as one game and *scored*
> as the other. Two production pools are in exactly that state. The polarity that agrees with the
> engine is `depth === 'results'` — which is what the picker, the leaderboard and the save route all
> use. See the audit block at the top of the Premier League section.

---

### Decision 9 — The EPL format grid: three modes, two depths, one add-on

> **Settled 2026-07-30 with Ryan, in session.** This closes *"the competition-shape × pool-format
> grid"*, which sat under *Not yet discussed* until now, and supersedes the format names used as
> examples in Decision 3 and `SPORTPOOL_VISION.md` §6.3.

**Two axes, not a nested menu.** Depth is a property of a mode, not a submenu inside it:

| | **Results** (home / draw / away) | **Scores** (exact goals) |
|---|---|---|
| **Pick'em** — running season table | ✅ | ✅ |
| **Showdown** — weekly H2H duels | ✅ | ✅ |
| **Last Man Standing** | — its own pick shape; no depth axis | — |

- **Showdown is a layer, not a peer.** It consumes whichever weekly accuracy number the depth
  produces (line 1059: *"beat their accuracy"*), so it works over either without knowing which.
- **Results is the pre-selected recommendation for a league season.** 10 fixtures × 38 matchweeks =
  380 fixtures; Scores means **760 numeric decisions** over ten months, Results means 380 taps. A
  month of World Cup scorelines is a burst; ten months of them is homework — and §1 says *bring*
  people together, while the vision explicitly rules out fantasy-depth. Scores is the opt-up.
- ⚠ **They are named Results and Scores, never Basic/Advanced.** Decision 6 reserves *"advanced"* for
  **a different game, not different numbers**, so "Advanced Pick'em" for *same game, more digits*
  collides with settled vocabulary. Separately, "Basic" is a status word: it pushes people onto a
  depth they'll abandon in October rather than look like the basic one.
- **One depth per pool, locked at creation** — same DB-trigger treatment as Decision 6's
  scoring-locks-at-kickoff, because mobile writes predictions directly and the UI is not a gate.
  Mixed depths inside one pool would make weekly scores incomparable and break Showdown.
- ⚠ **Results needs a real `predicted_outcome` column — do NOT encode it as a sentinel scoreline.**
  Predictions store two integers (`predicted_home_score` / `predicted_away_score`). Encoding H/D/A as
  1-0 / 0-0 / 0-1 would score as a genuine **exact** and would show every member a fabricated
  *"predicted 1-0"* they never picked in the breakdown views (`039_pool_match_prediction_breakdown`).
  That is the silent-wrongness class the vision names as not shippable. Per the `entry_xp_state`
  lesson, **the migration ships before any code names the column.**
- **The scoring half of Results is nearly free.** `getWinner()` already exists
  ([core.ts:15](lib/scoring/core.ts)), the engine already resolves winner-vs-winner before paying out,
  and `038_pool_match_prediction_accuracy` already derives home/draw/away in SQL. Results is the
  existing ladder with the top two rungs removed — **a mode flag on the league engine, not a second
  engine.** That distinction is what keeps it affordable against *EPL mid-August is not reachable on
  current foundations*.
- **Last Man Standing runs as repeating rounds, not one elimination.** At 7.6 members and a realistic
  ~65–70% weekly survival rate, a single round is down to one player in five or six matchweeks of
  **thirty-eight**. A pool dead in September fails the purpose clause outright. Round closes when all
  are out, a new one opens next matchweek, season score = rounds won.
- **LMS locks at matchweek level, not per match.** `trg_enforce_prediction_before_kickoff` locks at
  each match's kickoff; an LMS pick must lock at the matchweek's **first** fixture or a Sunday picker
  sees Saturday's results.
- ~~**Final Table is an add-on, not a mode.**~~ 🔴 **OVERTURNED BY RYAN 2026-08-24** — it is now a
  **standalone mode** (`table`) predicting **all twenty positions**, aimed at people new to football
  who want one quick decision. The original objection — *"nothing to say to each other on a Tuesday
  in November"* — is answered by the **live league table plus notifications** being the return
  reason rather than a weekly input. Two scoring profiles: `full_table` (all positions) and
  `headline_only` (this decision's original shape). See
  `drafts/2026-08-24_league_pools_full_plan.md` §0.2. The rest of this bullet still describes the
  `headline_only` profile:
  Predict **champion, top four, relegation** — the things
  people argue about, not twenty positions nobody has an opinion about. Made once before the first
  lock, worth a **small slice** of the season total, admin toggle (on by default). *Why not a mode:*
  "done for the season in August" leaves nothing to say to each other on a Tuesday in November, and
  §3 is the whole product. **Shown live against the real table all season**, which is what earns it
  its place — a self-refreshing argument from week three onward. The actual table is **derived from
  completed matches**, the same trick [lib/podium.ts](lib/podium.ts) uses for the actual podium — no
  standings feed, no new ingestion.
- **Tiebreaks reuse the canonical World Cup cascade verbatim.** Verified 2026-07-30 that **both
  engines already agree** — [recalculate.ts:542](lib/scoring/recalculate.ts) and
  [035_shadow_wire_bracket_picker.sql:126](lib/migrations/035_shadow_wire_bracket_picker.sql) are
  identical (worth stating, since the parity alarm compares **totals only** and cannot see rank
  drift): `total_points DESC, exact_count DESC, correct_count DESC, bonus_points DESC,
  predictions_submitted_at ASC NULLS LAST`.
  - ✅ **Final Table scores into `bonus_points`, so it becomes rung 4 for free.** A league pool has no
    bonus path today — WC bonuses iterate 12 hardcoded groups (`lib/tournament.ts:137`) — so the slot
    is empty and Final Table fits it exactly. **No new tiebreak code.**
  - **`exact_count` goes inert in Results depth** (no scorelines ⇒ nobody scores `exact`), so a
    Results pool effectively runs a four-rung cascade. Harmless, but don't be surprised by it.
- ❌ **Rejected: the banker** (nominate one fixture to count double). Killed on the **disclosure
  gate** — it is pools jargon that has to be taught before a first pick, which taxes exactly the
  people Results exists to include. The tie pressure it was solving was **overstated**: over 38
  matchweeks at 3/1/0, even a third of duels drawing still separates the table cleanly, and a draw is
  a legitimate football result. Drawn duels stay drawn. *If* it proves flat in practice, the
  zero-explanation lever is a **Match of the Week worth double, chosen by us** — no jargon, no extra
  input, and one shared game the whole pool watches. **Not for launch.**
- **Consequence for *EPL mid-August is not reachable on current foundations*:** LMS at launch means
  **three engines** for mid-August (league Pick'em with a depth flag, Showdown as a layer, LMS
  standalone). This does not change that LMS is the right third mode; it sharpens the scope-or-date
  call that item already demands.
- **Turning on ≥2 formats turns on the format screen**, which Decision 3 skips when only one exists.
  Keep it **flat**. ⚠ **Amended 2026-08-24:** **four** mode cards, not three — Pick'em, Showdown,
  Last Man Standing, Table — and the `Results | Scores` control appears **only on Pick'em and
  Showdown** (Results pre-selected). Last Man Standing and Table have no depth axis. Showdown
  carries its own depth and scores differently at each. See the full plan §0.1.

---

### Decision 10 — Deadlines: the product enforces information, the admin controls timing

Settled 2026-08-27 with Ryan, after three seasons of real Premier League fixtures were measured
rather than assumed (2022–24, 114 rounds, 1,140 games, pulled from api-football).

**The tension.** A deadline has to be hard enough that nobody predicts on information others didn't
have, and soft enough that a friend group with one straggler isn't punished for the rest of the
season. Ryan's framing, which decided the shape: predicting on time is trading on public market
information; predicting later is **insider information** — injuries, form, who is benched, results
already played. *"What's making it fair is to have the same deadline for everybody."*

**The principle.** SportPool is never the master admin. It is the referee on what is *knowable*:

> A deadline may move as long as the information it protects has not arrived — and it always applies
> to everyone in the pool at once.

Everything below follows from that one sentence.

#### Matchweek modes — Pick'em (both depths), Showdown, Last Man Standing

- **A matchweek locks 1 hour before its own first kickoff**, recomputed from the fixture list and
  frozen the moment it passes. ✅ Shipped in migration 101, with a backfill.
- ⚠ **CORRECTION, 2026-08-28.** This decision originally said `lock_at` "already tracks the live
  fixture list", and that is false in practice. The *mechanism* is there —
  `refresh_league_matchweek_window` recomputes from the fixtures and its trigger fires on
  `UPDATE OF kickoff_at` — but **nothing ever updates `kickoff_at`.** `fixtureToLeagueUpdate`
  (`lib/integrations/apiFootball/mappers.ts:371`) compares status, status detail, goals and
  completion and **never reads `f.fixture.date`**, and `league_apply_fixture_sync`'s own contract
  says it *"never writes: kickoff_at, original_kickoff_at (**L11 owns rescheduling**)"*. L11 is
  unbuilt. So today a fixture moved from February to May is **invisible to us**: our kickoff, the
  matchweek window, the deadline and the "Next" column all keep the February date forever.
- ✅ **FIXED the same day — migration 105.** The sync writes `kickoff_at` and stamps
  `original_kickoff_at` the first time a fixture moves. Two guards live in SQL and not only in the
  mapper: a **completed** fixture is never moved (it would restate a scored week), and the original
  is written through `COALESCE` so the **first** value recorded survives a second postponement. The
  deadline needed no new code — the window trigger already fires on `UPDATE OF kickoff_at`, and
  101's CASE re-derives only locks that have not passed, so a reschedule can neither reopen a week
  people have finished picking nor slam shut one they have not. Found while building it: the sync's
  `PROJECTION` never selected `original_kickoff_at`, so every move would have looked like the first
  and overwritten the true original.
- Picks reveal at the lock, so the group sees each other's calls an hour before kickoff — nobody can
  change anything by then, and it buys an hour of banter.
- **The next matchweek opens 72 hours after the current one locks** — matching the measured
  56-hour median playing window — **and never later than 48 hours before its own deadline.**
- **No admin lever to move a matchweek deadline later.** Kickoff is not ours to move and no admin
  wants it. **Earlier is allowed** — it gives everyone *less* information, symmetrically — so a group
  who wants "everyone in by Friday night" can have it.
- **A late joiner scores nothing for the weeks before them.** Everyone playing matchweek N faces the
  same instant, so fairness is structural. What is owed is honesty, not a lever: the leaderboard must
  say *when* a member joined, or four missing weeks read as "bad at football".

Why the floor exists, from the data:

| rule | min window | p05 | median | rounds under 24h |
|---|---|---|---|---|
| open 72h after the previous lock | **−121 days** | 0.2d | 4.0d | **21 of 111 — 19%** |
| …and never later than 48h before its own deadline | **2.0 days** | 2.0d | 4.0d | 0 |

The floor does real work in **25 of 111 rounds (23%)** — roughly one week in four.

#### ⚠ Moved fixtures are re-homed. Our matchweeks are PICKING rounds, not league rounds.

**api-football never re-homes a moved fixture.** Verified: *Arsenal v Manchester City*, labelled
`Regular Season - 12`, bulk played 18 Oct 2022, actually played **15 Feb 2023 — 120 days later,
still labelled round 12**. Round 8 of 2022 has three fixtures played 145, 180 and **200 days** after
the rest. The round label is permanent, so tracking this is ours to do.

> A fixture whose date moves is re-homed to the matchweek whose window **most recently precedes** its
> new date — and only while its current matchweek is still unlocked.

✅ **BUILT 2026-08-28 — migration 106, policy in [`lib/league/rehome.ts`](lib/league/rehome.ts).**
The rule is a **pure function**, deliberately, because the ingest arm is the only thing that ever
moves a fixture between matchweeks and there is no second writer to guard against — which buys a
replay of all three measured seasons in a unit test. The write is SQL and repeats every guard.

Re-measured on the way in, and the numbers moved slightly from the first pass:

| | fixtures moved | smallest round | matchweeks emptied |
|---|---|---|---|
| date rule alone | **43 of 1,140 (3.8%)** | **1** | 0 |
| …plus the floor of five | 49 of 1,140 (4.3%) | **7** | **3 — one per season** |

⚠ **The floor empties a matchweek, and that turned out to be a season-ending bug in two modes.** A
matchweek holding no fixtures never snapshots its ranks — `league_snapshot_matchweek_ranks` returned
early on `fixture_count = 0` — and **both Showdown and Last Man Standing settle off that snapshot
going non-NULL**. Shipping re-homing alone would have frozen every Showdown and LMS pool in the
league around March, once a year, permanently: the exact stall migration 094 exists to prevent,
reached by a different road. Worse, LMS reads a missing pick as elimination, and an empty matchweek
never opens — so **nobody** has a pick and **everybody** goes out in one statement, which is the
production incident of 2026-08-24 all over again. Migration 106 fixes both. Showdown needed nothing:
its accuracy sums `COALESCE` to 0, so a week with no games is 0–0, a draw, a point each.

> **When adding anything that can empty a matchweek, ask what every mode does with a week nobody
> could pick in.** That is now twice.

The sync re-plans only when a move actually *landed*, so the one whole-season read in the arm costs
a handful of ticks a year rather than every 60 seconds.

- **The preceding weekend, never the following one.** Attaching a midweek makeup game to the weekend
  *before* makes it a late straggler: the lock is untouched, and it is predicted on the Friday and
  played the following Wednesday — a five-day wait instead of four months. Attaching it to the
  weekend *after* would drag that matchweek's lock back to the Tuesday and leave a one-day picking
  window. The data splits these cleanly: late stragglers are **10 of 114 rounds (9%)** and harmless;
  games pulled ahead of the bulk are **3 of 114 (3%)** and cost a median 6 days of picking time.
- **Once the source matchweek has locked, the fixture stays put** and scores whenever it is finally
  played. Predictions made before a lock stand — *"once they've locked, the predictions are what they
  are."* Fixture moves are announced weeks ahead, so this is the rare path.
- **This is the Fantasy Premier League model**, which is where blank and double gameweeks come from.
- ⚠ **The cost, accepted knowingly:** our matchweek 24 may contain a fixture the league calls round
  12. Our rounds become picking rounds that can be short or long. Internally consistent and the
  ingested table is untouched, but it is a real divergence from official numbering and **the UI must
  stop implying they are the same thing.**
- ✅ **What it buys beyond the experience:** every matchweek's fixtures happen inside its own window,
  so the postponed-fixture stall migration 094 works around largely stops occurring.

#### Predict the Table — the only mode with a genuine deadline decision

One prediction, one deadline, everybody at once. There is no fixture list to enforce it, so this is
where admin authority actually lives.

✅ **SETTLED AND BUILT 2026-08-28 — migration 104, live in production.** Ryan's rule, in one line:

> **A table deadline can be moved to any future instant while it is still open. Once it passes,
> every table is revealed to the pool and the deadline is final.**

⚠ **Narrowed the same day, 2026-08-28 — migration 109.** The rule above first read *"can always be
moved to a future instant, including after it has passed"*, and 104 built the reveal-hold that made
that safe. Karon then called it the other way: **"the predictions should all be revealed when the
deadline has passed."** The two cannot both hold — if the reveal rides on the clock, then the moment
the deadline passes everyone has seen everyone, and reopening would let a member rewrite theirs
knowing the answers. So **the reopen is gone and the straggler has no second window.**

- **The admin owns the date**, set at creation and movable to any **future** instant — *including
  after it has already passed.* It is expressed relative to the **pool**, not the season: pools
  routinely begin after a season has started, and a pool created in October is a legitimate
  *"predict the final table from here"* game.
- **Nobody is locked until everybody is locked.** There is no submit step — members edit until the
  close — so extending the close extends it equally for all. That, not concealment, is what makes an
  extension fair: Alice can revise with exactly the information Bob has.
- ⛔ **"Everyone in, or nobody sees" is WITHDRAWN** (109). It was built in 104 and lived for one day.
  The cost was real: a single member who never opened the app could hold a twenty-person pool in the
  dark indefinitely, and the exits were an admin noticing or extending again and again. The
  replacement needs no admin at all — *the deadline passes, every table is shown* — and survives the
  disclosure gate without a subordinate clause, which the old rule could not.
- ⛔ **"Reveal without them" is withdrawn with it.** The RPC is dropped, the route's `POST` is gone,
  and the admin button that briefly existed is removed. There is no hold left to override.
- **Once revealed, frozen — including for the admin.** Reopening hands one person everybody else's
  answers, which is the one thing an admin cannot consent to on other members' behalf.
- **An extension must be announced**, and is — `notifyTableDeadlineMoved`, sent by the route that
  performs the move rather than queued, because it is caused by a person pressing a button and its
  failure belongs to them. Goes to **everyone**, not only the stragglers, and says so.
- **The admin is shown what the move will do before it happens** — a confirmation naming which move it
  is (extend / shorten), who gets told, and what stays hidden. The `reopen` branch is retained in the
  code but unreachable under 109.
- ⭐ **NO CRON IS INVOLVED IN ANY OF THIS** (110). Every restriction in Table mode — writes closing,
  tables opening, the deadline going final — is a comparison against `now()`, evaluated where it is
  read. **A deadline can lock, but it cannot speak:** the only thing still needing a scheduler is the
  pre-deadline *reminder*, which is an outbound message at a time nobody is looking. That is
  `league-notices` + `league-outbox`, still unscheduled — and since 109 removed the admin's ability to
  rescue a member who missed the deadline, it went from safety net to **the only thing** between
  somebody and a scoreless season.
  > ✅ **2026-09-19 — both are now scheduled** (migration 135: notices hourly, outbox `*/2`). The
  > decision text above is unchanged; only its "still unscheduled" state has moved.

#### ⚠ Migration 098 was written, never applied, and is superseded

098 (2026-08-25) froze the deadline **on the clock**: no move once `now()` passed it. That forecloses
the straggler case entirely, because letting the deadline pass *is how an admin finds out there is a
straggler*. It sat unapplied for three days; production was still running 077's *"fixed at pool
creation"*, so **the deadline could not be moved at all** and the whole Settings save failed on any
attempt. **Do not apply 098.** 099 (applied since), 101, 102 and 103 were unapplied alongside it — see
*Still owed*.

#### ⚠ The reveal is no longer the deadline — they were one switch

`enforce_league_table_before_lock` and the RLS read policy both keyed on `now() >= league_table_lock_at`,
so the deadline passing **closed writes and opened everybody's table in the same instant**. Under the
new rule that is unsafe: the deadline passes Friday, the admin notices the straggler on Saturday and
extends — and everyone re-enters an editing window having already read each other's tables. 104 splits
them. The clock keeps the **write lock**; a set-once `pools.league_table_revealed_at` owns the
**reveal**, fired when the deadline passes *and every competing entry has filed*.

- ⚠ **It also closed a hole that was never a table-mode decision:** 078's *"Pool admins can view all
  table predictions"* policy carried **no gate at all**. `TableEntryModal` refused rival tables in the
  *component*, so `GET /api/pools/[id]/table-prediction?entryId=<rival>` answered a playing admin in
  full. In a pool of colleagues the admin is nearly always also a player. Now gated on the reveal;
  `league_table_filing_status` gives the admin the count without the contents.
- ⚠ **Nothing writes to the database when a clock passes**, so the reveal needs a sweeper.
  `league_sweep_table_reveals` exists for it — but **no league cron is scheduled at all**, so the pool
  page calls `league_reveal_table_if_ready` on read as the interim guarantee.
  > ⚠ **2026-09-19:** league crons are now scheduled (135), but **none of the four calls
  > `league_sweep_table_reveals`** — the on-read guarantee is still the only one. Unchanged finding,
  > restated so "crons are scheduled" is not read as covering it.

#### ⚠ This narrows Decision 7

Decision 7 grants admins, freely up to kickoff: *"extend a deadline, reopen a round for everyone,
**reopen for one specific member**"*. **The per-member reopen is withdrawn for league modes.** It was
written for a single-deadline World Cup bracket; across a 38-week season a member reopened alone is
predicting with results the others did not have, and the accusation Decision 7 exists to prevent
— *"the risk isn't that admins cheat, it's that they can be accused of it"* — is exactly what a
per-member extension invites. Extending for everyone is the same generosity with none of the doubt.
The rest of Decision 7 stands, including the override log.

#### Still owed

- ✅ The 1-hour offset — migration 101.
- ✅ `league_open_matchweek` sorting by lock time rather than `matchweek_number` — migration 101,
  and `openMatchweekId` in `lib/league/read.ts`, which is the same rule in TypeScript and had to
  move with it.
- ✅ **L11 — rescheduling.** Migration 105. Was the biggest gap this decision uncovered.
- ✅ Re-homing, with the floor of five — migration 106.
- ⛔ **098 — do not apply. Superseded by 104**, which is the same decision made correctly. Applying it
  after 104 would silently reinstate the clock-keyed freeze and re-break the straggler case.
- ✅ **104 — APPLIED to production 2026-08-28** and verified behaviourally: an open deadline moves
  forward, a past date is refused, a *passed* deadline reopens, the reveal is held at 5-of-6 filed,
  `league_reveal_table_now` overrides it, and the deadline freezes afterwards. Production had been
  running **077**, verified by hashing `prosrc`, not 098.
- ✅ **192 — APPLIED 2026-12-30.** From 2026-09-12 no Table deadline could be moved at all, open or
  passed: 143 had rebuilt the trigger from 077's text and undone 104 → 114. 192 restores 114's rule
  (any future instant, including after the deadline has passed) and keeps 143's start-matchweek rule.
  Checked live on a rolled-back temporary table; no pool's deadline was moved. The first real move by
  an admin is still to be seen.
- ✅ **099 — APPLIED 2026-08-28.** The pre-deadline reminder can now be produced at all; before this
  `pools.table_deadline_reminder_sent_at` did not exist, so `/api/cron/league-notices` would have
  failed at the RPC. ⚠ **Still unreachable in practice — no league cron is scheduled** (`cron.job` has
  no `league-notices`, `league-outbox` or `league-standings` entry). The producer works; nothing calls
  it. That is now the single highest-value thing left in this section.
  > ⚠ **Still true 2026-09-02, and there is now a fourth.** `vercel.json` is still `{}`, and
  > `app/api/cron/` holds **four** unscheduled league routes — `league-notices`, `league-outbox`,
  > `league-standings` and `league-reconcile` (added 2026-08-28 for rescheduling). A route cannot be
  > scheduled in `pg_cron` before it is **deployed**, so every one of these is downstream of **R21**.
  > The schedule itself is drafted in `drafts/2026-08-28_league_cron_schedule.sql`; suggested
  > `20 3 * * *` for `league-reconcile`. ⚠ Per **R19**, check **both** mechanisms before asserting any
  > of them is unregistered.
- ✅ **135 — APPLIED to production 2026-09-19** (`lib/migrations/135_the_league_crons_are_scheduled.sql`,
  committed `cf1427d` on 6 Sep, held until the routes were deployed per its own header). Schedules
  `league-outbox` `*/2 * * * *`, `league-notices` `0 * * * *`, `league-standings` `0 6 * * 1`,
  `league-reconcile` `0 3 * * *` — the reconcile at 03:00, not the drafted 03:20. Apply is Ryan's
  report via Supabase MCP; `cron.job` is not readable from this session. **Corroborated for two of
  four** from `league_score_events`: the drain at 21:52–21:54 UTC and the even-minute claim cadence
  afterwards (outbox), and notice rows stamped exactly `22:00:01` (notices). The other two fire first
  on 2026-09-20 03:00 and 2026-09-21 06:00. ⚠ The first drain replayed stale events — **R31**.
- ✅ **108 — APPLIED 2026-08-28.** `league_queue_matchweek_notices` had no `league_mode` predicate and
  none of the three consumers added one, so scheduling `league-notices` would have given every Table
  and Last Man Standing pool 38 weeks of *"you haven't picked yet"* — a reminder those modes can never
  satisfy, because the consumer reads `league_predictions` and neither writes to it. Now an
  **allowlist** (`pickem`, `showdown`), plus a send-time guard in `lib/league/notify.ts`. Verified
  against the real season: 6 of 9 pools queued, the 2 Table and 1 LMS pools none. ⚠ **LMS is now
  silent, not fixed** — it has a real weekly decision and owes its own notice kind reading
  `league_lms_picks`.
- ✅ **109 — APPLIED 2026-08-28.** The reveal fires on the deadline alone; 104's hold and its
  "reveal without them" override are both withdrawn. Also makes the deadline final on the clock.
- ✅ **110 — APPLIED 2026-08-28. The deadline is the ONLY switch.** Karon: *"maybe we don't need
  crons. We just use the deadline date as the restrictor."* Correct, and further than proposed: once
  109 removed the hold, `league_table_revealed_at` carried nothing `league_table_lock_at` did not.
  In production it lagged the deadline by **15 minutes** on both live pools — that lag was only when
  a page load happened to fire. So the column, its index, `league_reveal_table_if_ready` and
  `league_sweep_table_reveals` are all dropped, the read policies go back to migration 078's
  `now() >= lock_at`, and there is no lazy write and no cron. **The admin read gate 104 added is
  KEPT** — 078 had none, so a playing admin could read every rival's table through the API. Verified
  live: closed pool refuses writes silently and shows rivals; open pool accepts writes and hides them;
  an open deadline moves, a passed one does not.
- ✅ **107 — APPLIED 2026-08-28.** 099 and 104 are each correct and together strand the straggler:
  099 fires the reminder once per pool, 104 lets a passed deadline reopen, so **the one member an
  extension exists for is the one the reminder skips**. 107 clears the stamp whenever the deadline
  moves, in the trigger rather than the route because mobile and scripts also write. Verified: queue →
  re-run queues 0 → move the deadline → stamp cleared → new window queues 1 → passed deadline queues 0.
- ✅ **105 and 106 APPLIED 2026-08-28, and verified rather than assumed.** The pre-flight found real
  drift in `league_apply_fixture_sync` — 54 bytes — which turned out to be comment rewording only:
  stripping comments before hashing showed all three replaced functions byte-identical in
  *executable* code. ⭐ **That is the drift check worth keeping** — a raw length mismatch alone would
  have blocked a safe apply. After applying, all four bodies were re-hashed against the repo and
  match exactly.
- ✅ **Exercised against real production data in rolled-back transactions**, because `plpgsql`
  resolves column names at RUN time (the 081→082 lesson) so a clean apply proves nothing. Proved: a
  real fixture moved and stamped its original; a **second** move kept the FIRST original (the
  `COALESCE` held against a deliberately bogus value); a **completed** fixture was refused; matchweek
  38 emptied through `league_apply_rehome`, its ten fixtures landed in 37, the window trigger cleared
  38's window — and then **the empty matchweek settled**, which was impossible before 106, while
  `league_lms_settle` returned `skipped: no fixtures in this matchweek` instead of eliminating the
  pool. Production re-verified clean after: 0 moved fixtures, 0 empty matchweeks, 36/37/38 all at 10.
- ✅ **100, 101, 102 and 103 APPLIED 2026-08-28** — the whole 098→107 run is now live. Pre-flight
  hashed all six replaced bodies against the repo first and found **no unexpected drift**; the only
  surprise was that 103 was already *half* applied — `enforce_league_prediction_before_lock` already
  called `league_open_matchweek(v_season)` — so re-applying it was a no-op on that half and added
  the missing LMS guard on the other.
- ✅ **Verified live, not assumed.** A Showdown bye now pays **1** and the absent side still scores
  NULL rather than a point (100). 101's backfill moved **36** deadlines to an hour before kickoff and
  left the **2** that had already locked untouched — a passed deadline is a promise already kept. An
  LMS pick for a club with no fixture that matchweek is now **silently refused at the door** (103):
  the insert ran and no row exists. And the engines are closed (102) — `authenticated` has lost
  EXECUTE on `league_lms_settle`, `league_score_duels` and `league_apply_rehome`, while the two reads
  the product genuinely calls client-side, `league_open_matchweek` and `league_table_breakdown`, keep
  it.
- ⚠ **The authorization gap this closed was real and had been live.** Before 102, any signed-in user
  held EXECUTE on `league_lms_settle`, `league_score_duels`, `league_generate_duel_schedule` and
  `league_lms_open_round` — all `SECURITY DEFINER`, so RLS did not bound them. Anyone with an account
  could have settled or redrawn somebody else's pool. Nothing suggests anyone did; the exposure
  simply existed for as long as those functions did.
- 🔴 **"Reveal without them" has no button.** `league_reveal_table_now` and
  `POST /api/pools/[id]/table-deadline` are both live; the admin has no way to press it, so a pool
  whose straggler never files stays unrevealed until the admin keeps extending. Scoring is unaffected
  — the reveal gates visibility only.
- 🔴 **RE-HOMING IS SHIPPED BUT UNREACHABLE. Found 2026-08-28 by running the sync and asking why
  nothing moved.** The engine is correct and applied; the *wiring* cannot deliver it a reschedule in
  time to act on.

  The league sync only ever looks at a fixture within about three hours of the kickoff **it already
  holds** — `WINDOW_BEFORE_MS` is 30 minutes, `WINDOW_AFTER_MS` is 2.5 hours — plus a catch-up pass
  restricted to fixtures whose recorded kickoff is already **in the past**. Nothing looks at a
  fixture more than 30 minutes ahead of its stored date. So a game moved from February to May stays
  invisible until its **original February kickoff arrives**.

  And by then it is too late by construction: a matchweek locks an hour before its own first
  kickoff, and any fixture in it enters the sync window at the earliest 30 minutes before its own
  kickoff — which is always *after* that lock. So **the source matchweek has always locked by the
  moment we first see the move**, and `league_apply_rehome` refuses it, correctly, by its own guard.
  Every real reschedule arrives too late. The 43-fixtures-a-season figure is what re-homing *would*
  move given timely information; through this path it moves none.

  ⚠ This is not a bug in 105 or 106 — both do exactly what they claim. It is a missing input.

  **The World Cup already solved this exact problem**, and its solution was the shape of the fix:
  `app/api/cron/reconcile-schedule` is a *daily* reconcile of stored kickoff times against
  api-football, whose own docstring says *"the per-minute live sync only writes scores/status and
  never `match_date`"*. It reads `matches` and has **zero** references to any `league_*` table.
- ✅ **FIXED the same day — `/api/cron/league-reconcile`** (`lib/integrations/apiFootball/
  reconcileLeagueSchedule.ts`). One `getFixturesAllPages` per season per day, comparing every future
  kickoff against the feed and re-homing whatever a move displaced.

  The division of labour is the whole design, and the two arms cannot contend: the **live sync owns
  the ~3 hours around a kickoff** (scores, status, the live triple, a reschedule discovered late);
  this owns **everything beyond it**, where a move can still be acted on. A fixture is never in
  scope for both. It reuses `fixtureToLeagueUpdate` and `league_apply_fixture_sync` rather than
  writing the table, so the guards — completed refused, `manual_override` untouchable, the first
  `original_kickoff_at` kept by COALESCE — are the same ones already under test. ⚠ Do **not** copy
  the World Cup reconciler's direct-UPDATE shape here; it predates the RPC.

  Verified against production 2026-08-28: `checked=369 calls=1 moved=0/0`. It compared every future
  fixture in the season — all 369 the live sync would never look at — for **one** api-football call,
  and the `--apply` run left the fixture-state hash byte-identical. Nothing in Premier League
  2026/27 has been rescheduled yet, which is the expected answer in week two; the measured rate is
  ~18% of rounds over a season.

  Runnable by hand: `npx tsx scripts/run-league-reconcile.ts` (dry by default, `--apply` to write).
  ~~⚠ **Not scheduled** — like the other league crons it must be deployed before pg_cron can point at
  it. Suggested `20 3 * * *`.~~ ✅ **Scheduled 2026-09-19** at `0 3 * * *` by migration 135 (see
  above). First scheduled run 2026-09-20 03:00 UTC, unverified until then.
- 🟡 **The placeholder-kickoff strand — found 2026-09-19, fix built, ~~⛔ NOT DEPLOYED~~ deployed
  2026-09-27; bit again on 2026-10-01; a second fix deployed the same day (R30, 🟠 → 🟡 on
  2026-10-04).** The
  22 days this reconcile went unscheduled had a cost the design above did not anticipate: it assumed
  a move is discovered *while the stored kickoff is still ahead*. Providers publish **TBD placeholder
  kickoffs** (La Liga: every Sunday 15:00Z; 35 of its 45 moved rows carried it) and fill the real
  date later — often **earlier** in the week. With no reconcile running, **~202 placeholders across
  five leagues** were never corrected; **111** fixtures in production now hold a kickoff earlier than
  their original. Once the placeholder date passes, no arm can reach the game: the live sync and the
  hourly catch-up (`syncLeagueFixtures.ts` steps 1b/3) both build the provider request from the
  **stored** kickoff, and this reconcile reads only `kickoff_at > now + SYNC_WINDOW_MS`
  (`reconcileLeagueSchedule.ts:127`) by design. Every tick logged `stale=5 unmatched=5` at
  `ok: true` for six days. **Seven fixtures went unscored**: Osasuna–Espanyol, Racing–Alavés, Real
  Madrid–Rayo, Sevilla–Valencia, Athletic–Elche (La Liga MW5, stored 13 Sep, played 11–12 Sep),
  Lazio–AC Milan (stored 13 Sep, played 12 Sep), Monaco–Lens (stored 19 Sep, played 18 Sep).

  **What landed tonight, in order:** (1) 135 applied, reconcile scheduled; (2)
  `run-league-reconcile.ts --apply` by hand — 206 fixtures stamped in the 21:xx UTC hour; (3)
  **`fc23239`** — step 3b in the sync: a stray the day feed did not carry is asked for **by fixture
  id** (`getFixturesByIds`, `client.ts:242`, twenty per call), which knows no date, and the full
  object drops into the ordinary step-6 diff so the real kickoff lands with the score; no call on a
  tick where the day feed carried every stray; run note gains `stray_by_id=fetched/asked`
  (`syncLeagueFixtures.ts:1433`); tests **V3.13–V3.15**, file **60/60**; (4) **`6eb14e4`** —
  `scripts/run-league-sync.ts` had thrown at import since `a3c3e19` (2 Sep) put `server-only` in
  `lib/league/season.ts`; `scripts/lib/no-server-only.cjs` resolves it to nothing, first import;
  (5) the fixed arm run **by hand from the local checkout against production at 22:19 UTC** — all
  seven carry `completed_at = 2026-09-19 22:19:46Z`, and La Liga / Serie A / Ligue 1 standings
  `fetched_at = 22:19:5x`.

  ~~⛔ **Owed: push + deploy `fc23239`.** Until then the scheduled sync runs the old arm, and the next
  game a provider moves to a day the reconcile has already passed strands the same way — silently.
  The reconcile now catches the *common* case (a move seen while the placeholder is still ahead);
  3b is the only thing that catches the rest. ⚠ Both commits are on local `master`, **109 ahead** of
  `origin/master` tonight.~~ ✅ *Corrected 2026-10-04:* `fc23239` and `6eb14e4` are on production
  since 2026-09-27 20:33Z. 3b then never fired for five La Liga matchweek-7 fixtures, because the
  catch-up stopped offering a stray seven days on and the reconcile deferred FT fixtures to the live
  arm. They sat unscored for 11 days. `2c06229c` (production 2026-10-01 10:36Z) removed both gates.
  Production today: 0 stranded across five leagues (`scripts/verify-league-stranded-fixtures.ts`).
  Detail on **R30**.
- A postponed fixture completing weeks after its matchweek settled has **never been exercised**.
  Believed correct under 094; worth a test before the season rather than a discovery in November.
- "Since you joined" leaderboard view — candidate, not committed.
- Last Man Standing's late joiner enters the *next* round, which is fair but means **dead time** in a
  round that can run six weeks. A different problem from this one; not bundled in.

---

---

### Decision 11 — A league table is a full-time table

Settled 2026-09-02 with Ryan, after the engine audit found Table mode's score frozen (**R25**).

The question was whether a table pool's score should move **on a goal** or **at full time**. Ryan's
stated expectation was the former — *"based on the score, where they sit in a live table, should move
and therefore recompute your points."*

**The answer is full time, and the reason is the sport, not our architecture.** api-football's
`/standings` is a full-time table; league tables do not update mid-match, anywhere. So a provisional
in-play table is not something we *read* — it is something we would have to **invent**, by overlaying
in-flight fixture deltas onto the ingested standings.

- **Full time is what ships.** A table pool's score moves when games finish, which is what every
  league table anyone has ever looked at does.
- ⚠ **Table is a STANDALONE MODE, not a bonus on top of something.** Decision 9's "add-on" framing was
  overturned 2026-08-24 and must not creep back — a table pool has no fixtures to be right about and
  no accuracy score; its *only* points are the finishing-order ones. The column that stores them is
  named `bonus_points`, which is a schema artefact of reusing rung 4 of the shared cascade, **not** a
  statement about the product. Corrected 2026-09-02 after this decision was first written with the
  old wording.
- **So "full time" is the whole mode, not part of it.** Nothing in a table pool moves on a goal,
  because nothing in a table pool is about a goal. This is unlike Pick'em and Showdown, where the
  leaderboard genuinely does move mid-match.
- **The overlay is not rejected, it is deferred**, and it is a mode design change rather than a fix.
  If it is ever built, the shape is already set by Showdown: keep the **ingested** table as the source
  of truth — *Decision 9's league standings are ingested, not derived, because a derived table cannot
  see points deductions* — and treat the overlay as **display-only until full time**, exactly as the
  duel scoreline is live while `duel_points` only pays on settle.
- *Why not just derive it:* a derived table cannot see points deductions, and a provisional result
  that flips back would restate a score a member had already seen. Both are the silent-wrongness class.

### Decision 12 — One read, two surfaces

Settled 2026-09-02 with Ryan, at the point where the RN league build was about to start.

The read-path review's items 4–5 (cache the season read, scope `readLeaguePoolView` to the tab that
needs it) could be done as **web patches** or as a **shared read contract**. Ryan chose the contract.

- **A league surface is read through one server-owned endpoint**, returning what a screen renders and
  nothing else — web and RN call the same thing.
- *Why it is not a preference:* mobile is direct-to-PostgREST, and migration 050's four engine tables
  are deny-all, so RN **cannot read league data at all** without it (**R24**). The contract is not an
  optimisation on the way to the RN build, it **is** the RN build's first step.
- **It fixes the web at the same time.** `readLeaguePoolView` pages all 380 fixtures — 175 kB — per
  request, per viewer, outside the cache, whichever tab is open. Done once, both surfaces get it.
- *Why the alternative was rejected:* the contract is not an optimisation with a nice-to-have second
  consumer — **without it there is no RN league build at all**, so building the web half twice means
  building the wrong half first. ⚠ An earlier draft of this decision justified it by pointing at the
  two surfaces disagreeing about a member's XP **level**; that was a World Cup Form-tab number and has
  no bearing on any league mode. Corrected 2026-09-02 — the reason above is the real one and it needs
  no analogy.
- **The season is the cacheable object, not the pool** — ~197 kB, identical for every viewer of every
  pool on that season, invalidated from the sync's own `changed` array and **never a TTL**. The
  per-viewer half stays uncached: the median pool has one member, so there is nobody to share it with.
- ⚠ **The live half must not go through the cache.** Migration 125 already carries score, status and
  minute over the broadcast. Cache the stable season; let the broadcast own what moves.

Plan: `drafts/2026-09-02_table_mode_fix_and_rn_league_plan.md` Part B.

### Decision 13 — Only a win keeps you in

Settled 2026-09-02 with Ryan, walking Last Man Standing's flow.

> **"A draw does not keep you in it. Only a win keeps you in it."**

**This confirms existing behaviour rather than changing it** — `league_lms_settle` already eliminated
on a draw, and `scripts/verify-last-man-standing.ts` already asserted it in as many words (*"pick a
club that DRAWS → out — a draw is not survival"*). What it did not have was a decision behind it.

The full rule, now written down once:

| | |
|---|---|
| Picked club **won** | survives |
| Picked club **drew** | **out** |
| Picked club **lost** | out |
| Picked club had **no completed fixture** that matchweek | survives — *you were not beaten* |
| **No pick** | out |

- *Why it matters enough to record:* at the ~65–70% weekly survival the mode is designed around,
  surviving draws would roughly halve the weekly cull and double how long a round runs. Decision 9
  sized repeating rounds against a single elimination lasting *"five or six matchweeks of
  thirty-eight"*; this is one of the two numbers that sets that length.
- **The generosity is one-directional and stays that way.** A club that did not play survives, because
  the member was not beaten — that is not the same as rewarding a draw, and the two must not be
  collapsed into "anything that isn't a loss".

### Still open

- **Presets for new pools with existing pools grandfathered** — assumed yes, not explicitly ruled.
- ~~**Crew-departure semantics** — history is immutable, but self-removal and exact removal behaviour
  aren't settled.~~ ✅ **Settled 2026-10-02 (Ryan).** Moved to *Decision 1 → Amended 2026-10-02*.
- **Where the format recommendation comes from** when crew history and global popularity disagree.
  (Settled for Run it back: the admin's own past setup.)
- **The breakthrough threshold** for out-of-sport events — instinct is deliberately high; the moment
  it fires often it stops working.
- **Discover ranking weights** — signals agreed, formula not.
- ~~**Migration path** from today's `pools` table to Crew + Season without disturbing 622 live pools.
  Biggest unknown in the project. ⚠ **2026-10-02:** the Crews plan (§10) builds crews **beside**
  today's pools through `pools.crew_id`, and leaves existing pools (the plan counts 643) alone until an
  admin chooses to save one. If that is built, crews no longer depend on this question. That design is
  the plan's, though, and it is **not one of Ryan's nine decisions**, so this stays open.~~
  ✅ **Settled 2026-10-02 (Ryan): there is no migration.** Ryan adopted the plan's design and closed
  the question (plan §10 and §11 #3, committed `2d848086`):
  - crews sit **alongside** pools, through `pools.crew_id`;
  - **a pool is a season**;
  - the 643 existing pools are **not migrated**, and are untouched until an admin chooses to save one;
  - crewless pools stay **first-class**;
  - anything that must one day belong to the crew rather than a pool becomes a **column on `crews`**:
    an addition, not a restructure.

  *Why it closed:* the question assumed a Crew + Season model would **replace** `pools`. Under this
  design nothing is replaced, so there is nothing to migrate. **Built that way the same night:**
  migration 154 adds `pools.crew_id` and leaves every existing pool's `crew_id` NULL (per the
  building session). *(Restored to this file at the end of 2026-10-02. It was in the HTML but had
  dropped out of the markdown.)*
- **What `predictions_submitted_at` means in a 38-week season** (Decision 9, rung 5). In the World Cup
  one bracket was submitted once, so *"earliest"* meant *committed earliest*. Across 38 matchweeks it
  can only mean *joined and picked first*. Still deterministic and fair — but it is a different claim
  and should be named as one.
- **The size of the Final Table slice** — "small" is agreed, the number is not. Big enough that
  getting it right matters, small enough that August cannot outrun a season played well.
- **The season tiebreak when Final Table is toggled off** — rung 4 (`bonus_points`) is then empty in a
  league pool. Most correct results across the season is the obvious fallback and needs no new data.

### Not yet discussed

- **Which format engines to build in what order** — the grid itself is now settled (**Decision 9**);
  the build order is not, and it is entangled with the scope-or-date call under *EPL mid-August is not
  reachable on current foundations*.
- Showdown mechanics beyond "no playoff cut, matched pairing". ⚠ *Stale, noted 2026-10-04.* Several
  Showdown mechanics have since been settled: the round-robin (2026-08-24), the sealed draw
  (2026-08-30), the 24h hold (*Decision 15*), and each pool's own first draw (*Decision 15 → Amended
  2026-10-04*).
- Monetisation (tracked separately under 💎).

---

### Foundational work items

- **League ingestion (Premier League)** `Multi-sport` 🔥 — ⚠️ **status corrected 2026-07-30.** Migration `024_multi_competition_league_support.sql`, `lib/integrations/apiFootball/importLeagueSeason.ts` and `scripts/import-league-season.ts` are ~~drafted~~ **committed and tracked on `origin/master`** (`b80395e`) — but **024 is not applied to production**. What keeps a league pool from existing at all is therefore **not** the repo: it is the prod CHECK constraints, `tournaments_tournament_type_check` = `('world_cup','euros','copa_america')` and `matches_stage_check` with no `regular_season`. ⚠️ **A league pool scores zero today, silently — two bugs, gate first, and in both engines.** **(1) The gate:** `checkKnockoutTeamsMatch` ([lib/scoring/core.ts:88](lib/scoring/core.ts)) returns `true` only for `'group'` or when teams aren't set; a `'regular_season'` fixture is neither — it has real teams from day one and there is no `shadow_entry_bracket`/`knockoutTeamMap` row to match them against — so it falls to `return false` and [core.ts:142](lib/scoring/core.ts) returns `miss`. The **live shadow SQL has the identical shape** (`WHEN stage <> 'group' AND NOT teams_match THEN 'miss'`), and shadow is what members read. **(2) Behind the gate, the prices:** `isGroupStage` selects the point values ([core.ts:153-155](lib/scoring/core.ts); shadow `CASE WHEN m.stage='group' THEN group_exact_score ELSE knockout_exact_score END`), so every league fixture is billed at **knockout** rates. Fixing the price without the gate changes nothing; fixing Node without shadow changes nothing a member sees. Importing fixtures is **not** the last step before a working league pool. ⚠ **2026-09-19:** this row is 2026-07-30 text; league ingestion has since shipped on its own `league_*` tables across five leagues. Tonight's changes in this area — the four league crons scheduled (135), the placeholder-kickoff strand found and half-fixed (**R30**, deploy owed), the stale-event replay (**R31**) — are recorded under *Decision 10 → league-reconcile* and in *Where this stands → 2026-09-19*.
- **Team advancement is single-tournament** `Multi-sport` 🔒 **(added 2026-07-26 — R16)** — `app/api/admin/advance-teams/route.ts:56` reads `matches`, `teams` and `match_conduct` **tournament-wide with no scope**, because the advancement cascade was written for one competition. With a second competition present, unscoped `matches` would resolve knockout placeholders **across** competitions, and unscoped conduct is capped at 1,000 rows by PostgREST. Carries a blocker comment in-file. The fix is not a query change — it means deriving the tournament from `match_id` (or taking it as a parameter) and threading it through the cascade. **Must land before a second competition is ingested**, i.e. before 024 is applied.
- **Sync cron is single-tenant** `Multi-sport` — competition comes from three env globals (`app/api/cron/sync-fixtures/route.ts:67`). Looping over active tournaments (reading `external_league_id`/`external_season` per row, which 024 backfills) is the unlock for N competitions. WC = api-football league 1; EPL = league 39.
- **Data-model abstraction** `Multi-sport` — competition-instance model~~, now also carrying Crew + Season (Decision 1)~~. Everything else depends on it. ~~⚠ **2026-10-02:** the Crews plan does **not** depend on this. It adds crews beside `pools` (`pools.crew_id`) rather than through a Crew + Season model. Surfaced, not resolved; see *Crews* below.~~ ✅ **2026-10-02 (Ryan): Crew + Season is no longer part of this item.** Ryan adopted the Crews plan's design. Crews sit **alongside** pools through `pools.crew_id`, and **a pool is a season**. The 643 existing pools are not migrated, and crewless pools stay first-class. Anything that must one day belong to the crew becomes a column on `crews`: an addition, not a restructure. So Crews do not depend on this item, and what remains is the competition-instance half. ⚠ *"Everything else depends on it"* is 2026-07-25 text. League pools have since shipped on their own `league_*` tables without it. That claim was not re-audited. *(Restored to this file at the end of 2026-10-02; it had dropped out of the markdown.)*
- **Pool template system** `Multi-sport` — formats as named presets carrying their own scoring (Decision 3).
- **Sports-data ingestion** `Multi-sport` — pluggable fixtures/results/standings layer behind a provider interface.
- **Per-competition email cadence** `Multi-sport` — schedules per competition instead of global crons.
- **Competition catalog & lifecycle** `Multi-sport` — catalog, season rollover, clone-from-last-year. Date-computed state chips, **never authored** (Decision 4).
- **Per-competition branding** `Multi-sport` — theme/copy per sport. (The existing `branded-pools` feature is per-**pool** white-label — a different axis.)
- **Monetization model** `Multi-sport` — free vs freemium vs paid. Tracked under 💎.
- **Crews** `Multi-sport` `Feature` `Mobile`: planned 2026-10-02. ~~not started~~ **In progress since
  the same day:** P1–P5 and the schema (154) are done, and step 4 has started. Full item below.
- **Pool privacy: three levels** `Multi-sport` `Feature` `Mobile`: planned 2026-10-02, not started.
  Decision 5's strict *Private* (request to join), built on its own and not inside Crews. Full item
  below.

### Crews: a crew is who played `Feature` `Multi-sport` `Mobile` — ✅ shipped 2026-10-03 (web, app OTA, notices on; heading corrected 2026-10-04)

- **Is:** Decision 1's durable group, built. You're in a crew because you played in one of its pools,
  or because you said yes when its captain added you.
  - My Crews lists **groups, never people**. There is no friends list.
  - Each new season, every member gets a **held seat** (Decision 2).
  - Crew decisions live in **Activity → Needs you**.
  - Disclosure-gate tooltip, from the plan: *"You're in this crew because you played in its pools, or
    said yes when you were added. Each new season you get a saved spot — use it or don't. We'll
    remind you once. Leave anytime."*
- **Plan:** `drafts/2026-10-02_crews_plan.md` (committed `86736d88`). All nine open questions were
  settled with Ryan on 2026-10-02 (§9), and the amendments they make are recorded under **Decisions 1, 2
  and 3** above. The four conflicts that pass surfaced were settled later the same day (§11, committed
  `2d848086`), and are recorded under **Decisions 2, 3 and 5**, *Still open*, *Data-model abstraction*
  and *Friends list*. *(That recording was incomplete in the markdown until the end of the day. See
  Where this stands → Drift, end of day.)*
- **Touches:**
  - **Prerequisites P1–P5 come first:**
    - **P1** is **R32**, the pool-role self-promotion. It is security work and independent of crews.
      ✅ **Done 2026-10-02:** migration `151_a_member_cannot_crown_themselves`, applied to production
      and verified by `scripts/verify-pool-member-guard.sql` (8/8, rolled back). The plan records it
      as done (§3, commit `6c51140c`). ⚠ It does not touch `pool_entries`, which had the same hole:
      **R34**, not a crews prerequisite, ✅ fixed that night as migration 152 (`bd7a7bb5`).
    - **P2** is `pool_first_lock_at`. ✅ **Done 2026-10-02**, in migration 153 (`bc02a1b0`).
    - **P3** is `pool_finished_at`. ✅ **Done 2026-10-02**, in migration 153. League pools never
      finish today (**R33**). P3 works around that for Crews and **does not fix R33**.
    - **P4** is a single join path, `lib/pools/join.ts`. ✅ **Done 2026-10-02** (`859625ae`).
    - **P5** is a numeric Activity `v` gate. ✅ **Done 2026-10-02** (`b31dcf10`).
  - **Migration ~~`153_a_crew_is_who_played`~~ `154_a_crew_is_who_played`** ✅ **applied 2026-10-02**
    (renumbered three times: 151 went to P1, 152 to R34's fix, and 153 to P2 + P3):
    - four **deny-all** tables: `crews`, `crew_members`, `crew_seats`, `crew_invites`;
    - two new columns, `pools.crew_id` and `pools.crew_prompt_dismissed_at`;
    - the Private CHECK (`pools_crew_pool_is_private`);
    - and, not named in plan §4, a trigger that lets only a trusted writer set `pools.crew_id`.
  - **Server:** `lib/crews/` and `app/api/crews/`, plus Activity API v3.
  - **RN:** `mobile/app/profile/crews*`, the create-wizard Crew row, and the pool Info and Members tabs.
  - **Web:** the dashboard and `app/crews/[crew_id]/page.tsx` (8a), then the create modal, Profile →
    Crews, and the pool Info and admin Members tabs (8b).
- **Effort:** order of magnitude. These are the plan's own sizings, not a commitment:

  | Release | Scope | Size |
  |---|---|---|
  | **RN first** | P1–P5 ✅ and migration 154 ✅, `lib/crews/` + routes ✅, Needs-you crew cards ✅ (a capability flag, not v3), RN screens ✅, seat notice + one reminder ✅ (~~switched off~~ on since 2026-10-03 15:06Z). All built 2026-10-02 ~~and unpushed~~. ~~Left: step 8 (delete the concept screen) and step 9 (ship)~~ Step 8 ✅ (`cbced41a`). ~~Left: step 9 (ship)~~ Step 9 ✅ 2026-10-03 | **~15 working days** at plan time. **Overtaken:** steps 4–7 were committed in one evening. *Built* means committed and unit-tested. ~~The RN screens have not run against their API, which isn't deployed.~~ The API is on production since 2026-10-03, and the screens reach phones by OTA. The plan sizes steps 8–10 at ~½ day |
  | **Thin web slice, in the same release** | Dashboard *"Keep this group together?"* sheet (plus held seats and invites), basic crew page. ✅ **Built 2026-10-02** (`fc536f65`), ~~unpushed~~ on production since 2026-10-03 | **~1½ days** at plan time; committed the same evening |
  | **Web, day two** | Create-modal Crew row + roster review, Profile → Crews tab, captain controls, the pool page's *"Part of…"* line. Web claiming of email invites is already done by 8a. ~~**Under way in the working tree at 21:53, uncommitted, and not recorded**~~ ✅ **Built 2026-10-02** (`050c0b57`, 22:03), ~~unpushed~~ on production since 2026-10-03. *Go Plus* in roster review is not built, as on the app | **~3½ days** at plan time; committed the same evening |

  The thin web slice is in the RN release **because the World Cup was played on the web** (see the
  facts below). It was decided by Ryan on 2026-10-02 (plan §9 #8).
- **Status: ✅ shipped 2026-10-03** *(recorded 2026-10-04; plan §7 recorded it the same night,
  `6f604248`)*. Step 9, checked against its own list:
  1. ✅ **API deployed:** production `dpl_6uSca5oE…` at `406f644d`, 2026-10-03 02:35Z.
  2. ✅ **404→401:** `/api/crews` and `/api/cron/crew-notices` answer 401 today, and `/crew-invite`
     answers 200 (probed 2026-10-04; the 404 before is the building session's).
  3. ⚠ **Cron `crew-notices`:** `*/15`, pg_cron job 26, per the building session (plan §7). **Not
     verified by me:** the `cron` schema is not readable from here.
  4. ✅ **Switch on:** `sync_settings.crew_notices_enabled = true`, set 2026-10-03 15:06:04Z (read
     2026-10-04).
  5. ✅ **OTA on both platforms** (plan steps 5–7): `production` branch, runtime 1.2.0, from
     `406f644d` (iOS 02:41Z, Android 02:43Z), then again from `7004821c` at 03:24Z and 03:25Z.
     *Whether `git status` was clean at publish is not recorded in EAS.*

  ⚠ **Not reviewed here:** the Crews work after the 22:31 cut. That is disband and restore (migration
  157, `0abb9088`, which went out with the ship), link-a-pool (`12c4da4a`, `0ab51672`, 2026-10-03),
  and migration 163 (*an answered invite forgets its address*, `0f8a7fd1`, 2026-10-04). The plan
  records the first two.
- ~~**Status: 🔨 in progress. Plan steps 1–8, web 8a, web 8b, the R36 fix and the invite catch-up
  done 2026-10-02, cut at `81323706` (22:31). Nothing is pushed, so nothing is user-visible.** No
  Crews decision is waiting on Ryan. What remains:~~ *As it stood at the 22:31 cut:*
  1. ~~**Step 8:** delete the concept screen.~~ ✅ Done (`cbced41a`).
  2. ~~**Step 9, the ship. Push only on Ryan's explicit say-so**~~ ✅ *Done 2026-10-03, above.* (plan §7: *"nothing is pushed until
     Ryan says so"*). Then, as plan §7 step 9 lists it (`drafts/2026-10-02_crews_plan.md:450-464`):
     1. Deploy the API.
     2. Verify a **new route goes 404→401** on production.
     3. **Schedule `/api/cron/crew-notices`** with `pg_cron`, and verify it by `net._http_response`.
     4. **Turn on `sync_settings.crew_notices_enabled`.** Since 156 it no longer has to race the
        deploy: invites made while it is off go out on the first cron run after it is on. The cron
        still has to be scheduled, or nothing catches up.
     5. `git status` clean.
     6. `eas channel:view`.
     7. `eas update` **per platform**, and check both Commit lines. ⚠ The Android OTA still reaches
        nobody.
- **Open follow-ups, not built:**
  - ~~**Keep the token in the fragment on the sign-up path** (**R36**, residual 1).~~ ✅ *Done in
    `c79df712`, before the ship (found 2026-10-04).*
  - **Read `seats_held` in both create flows**, or drop the claim that a failed hold is reported.
  - ***Go Plus* in roster review**, on both surfaces (plan §9 #7).
  - ~~**Unsent-invite catch-up.**~~ ✅ **Built 2026-10-02** (`f105488b`, migration 156, applied per the
    building session). A claimed send that then fails is still not retried, by design, the same as
    seats.

  ~~The routes exist in the tree and not on production, and the app reads production. So the RN
  screens show their error state on a Metro build until the API deploys (plan §7 step 6).~~ *The API
  deployed 2026-10-03, so this no longer applies.* See *Build progress* below and *Where this stands →
  2026-10-02, 22:31* and *2026-10-04, late*.
- ~~**Status at the late-night cut, `16e9637c`:** Left: R36's fix, step 8 and step 9 (ship).~~
- ~~**Status: 🔨 in progress. Plan steps 1–7 and web 8a built 2026-10-02, cut at `5a1b6ec4`
  (21:46). Nothing is pushed, so nothing is user-visible.** Left: 8b (web, day two; under way
  uncommitted), step 8 and step 9 (ship). Check **R36** before the ship.~~ *As it stood at the
  21:46 cut.*
- ~~**Status: 🔨 in progress. P1–P5 and plan step 3 (the schema) done 2026-10-02; step 4 under way.**
  Nothing is user-visible. There is no route or screen, and the only live hook (`joinPool`) fires
  only for a pool with a crew, which no pool has.~~ *As it stood at the earlier cut,* `dcc4f7ef` (20:48):
  - ~~`lib/crews/`, `app/api/crews/` and `app/crews/` do not exist.~~ `lib/crews/rules.ts`
    (`163fd3af`) and `lib/crews/store.ts` (`dcc4f7ef`) exist. `app/api/crews/` and `app/crews/` do
    not. ⚠ *Past the cut:* `1c086ab6` (reads) and `bd85c53c` (the API routes, plus
    `app/api/users/lookup`) landed by 20:54. They are not recorded or reviewed here.
  - ~~The newest migration is `150_a_gif_comes_from_klipy.sql`.~~ ~~151~~ ~~152~~ The newest is
    `154_a_crew_is_who_played.sql`, the Crews schema, preceded by `153_a_pool_knows_when_it_locks_and_ends.sql`
    (P2 + P3).
  - ~~The only crew **UI** is the device concept `mobile/app/crews-concept.tsx`. It is still
    **untracked**, and plan step 8 deletes it.~~ The real RN screens and the web slice now exist.
    The concept is tracked (`99c193ba`), stays behind `__DEV__`, and step 8 still deletes it.
    ✅ *Deleted 2026-10-02 in `cbced41a` (step 8).*
  - ~~⚠ The plan contradicts itself on P2's TypeScript mirror: §3 says none, §7 step 2 still says
    one (`drafts/2026-10-02_crews_plan.md:354-355`).~~ ✅ The plan now agrees with the code: no mirror.

#### Build progress, 2026-10-02

Every commit is local on `master` and **not pushed**. *(2026-10-04: every commit in this table is on
production since 2026-10-03 02:35Z, and the app's share is in the OTA from `406f644d`.)* Both
migrations are **live on production**.
*Verified here* means I read it in the tree or ran it. *Building session* means it was reported by
the session that did the work and **not re-queried** by me. I had no production access.

| Step | Commit | What landed | Verified here | Building session (production) |
|---|---|---|---|---|
| **P5** | `b31dcf10` | `lib/activity/version.ts`. The Activity gate is `activityApiVersion(v) >= 2` (`app/api/users/[user_id]/activity/route.ts:194`). It was `=== '2'`, which would have sent a v3 build the v1 response | Code read; 4 tests pass | n/a, code only, ~~and not deployed until pushed~~ deployed 2026-10-03 |
| **P4** | `859625ae` | `lib/pools/join.ts`, `joinPool()`, the single join path: lookup, join-ability, SP010 cap, restore, first entry, Showdown schedule. The route is a thin wrapper | Code read; 10 tests pass. ⚠ The bare-`pool_id` door moved here unchanged (`lib/pools/join.ts:43-56`, no `is_private` check) | Behaviour unchanged (the commit's claim) |
| **P2 + P3** | `bc02a1b0` | Migration 153: `pool_first_lock_at()`, `pool_finished_at()`. Derived, service-role only. **No TypeScript mirror**, a deliberate change from the plan | SQL read (`153:52-115`); grants confirmed in the file; no TS caller exists | Applied 2026-10-02. Checked against all 643 pools: every pool has a first lock; WC fixed-deadline pools match `prediction_deadline`; no league pool uses the season end; all 3 LMS pools lock in round 1's matchweek; start weeks honoured; finished = WC done, leagues running. 28 progressive WC pools have a stale `prediction_deadline` (historical) |
| **Step 3** | `20d4740f` | Migration 154: 4 deny-all tables, `pools.crew_id` + `crew_prompt_dismissed_at`, CHECK `is_private IS TRUE`, the `crew_id` guard trigger (INSERT and UPDATE) | SQL read (`154:1-182`); deny-all guard test lists the 4 tables and passes | Applied `20261002233759`. 16/16 dry-run checks, live re-check (rolled back), guard body byte-identical, `verify-select-columns` OK, all 643 pools `crew_id` NULL |
| **Step 4** (under way) | `163fd3af` | `lib/crews/rules.ts`: every Crews rule as a pure function | 31 tests pass. **Not reviewed** against the decisions | n/a |
| **Step 4** (under way) | `dcc4f7ef` | `lib/crews/store.ts`: every crew write (save, create, leave with succession, rejoin, remove, invite, claim, seats). `joinPool` now makes a crew pool's player a crew member and takes their seat. Saving sets the pool `is_private: true` | 32 store + 2 join tests pass (135 across `lib/crews` + `lib/pools`). Only `joinPool` imports the store. **Not reviewed** against the decisions | 84 finished World Cup groups are public (from the commit message) |
| **Step 4** ✅ | `1c086ab6`, `bd85c53c`, `dd12ce9a` | Every read (`lib/crews/read.ts`). The routes: 11 files under `app/api/crews/`, `crew-prompt/dismiss`, and `GET /api/users/lookup`. Pool creation for a crew. Account deletion leaves every crew first (`app/api/account/delete/route.ts:67-78`) | Files exist. The lookup route was read: exact, case-insensitive, ≤5, never an email (`lib/crews/store.ts:374-381`). `readCrew` 404s never-members, the removed and closed crews (`read.ts:311, :319`). **Not reviewed** against the decisions line by line | `scripts/verify-crews-store.ts` 34/34 live on production, on a crew with no pools, deleted afterwards |
| **Step 5** ✅ | `93eb3ead`, `b3220834` | Crew cards in Activity → Needs you, and the app's *Save as crew* sheet. **Changed from the plan:** a capability flag (`v=2&crews=1`, `app/api/users/[user_id]/activity/route.ts:204`), not v3, so that either deploy order is safe | The flag is in the route. The save sheet states that the pool goes private (`mobile/components/crews/SaveCrewSheet.tsx:167`) | 9 builder tests; live verify 37/37 for all three card kinds |
| **Step 6** ✅ | `af488e40`, `35533da4`, `576622d8`, `cdfc1307`, `c19f167c` | RN data layer, My Crews, the crew page, Add people, the create flow's Crew row with roster review and the Free cap, and the pool screens' crew line (`GET /api/pools/[pool_id]/crew`) | Screens exist (`mobile/app/profile/crews/index.tsx`, `[id].tsx`). **Never run against their API:** it isn't deployed, and native builds can't run here. *(2026-10-04: the API deployed 2026-10-03, and the screens shipped by OTA the same night. I have not run them.)* *Go Plus* inside the create flow was not built | n/a |
| **Step 7** ✅ (off) | `6cec6f1c`, `3fb53035`, `5a1b6ec4` | The seat notice, the one reminder and the invite. **Wording approved by Ryan** (*"Copy approved"*, recorded in plan §7, `5a1b6ec4`) | The switch fails closed: no row means no send (`lib/crews/notify.ts:208-212`). No migration writes the row. `/api/cron/crew-notices` skips while off. It is not in `vercel.json` or any repo migration | **Not checked:** production `sync_settings` and `pg_cron` |
| **8a** ✅ | `fc536f65`, `5a1b6ec4` | Web: the dashboard *Needs you* strip and save dialog, `/crews/[crew_id]`, `lib/crews/words.ts` with a drift test, `/crews` protected, email invites claimed on the dashboard **and** in the Activity route, and the invite email's button to `/dashboard` | Every claim checked in the committed tree (see *Where this stands → 2026-10-02, night*). 233 tests pass on an export of `5a1b6ec4`, and `tsc` gives the R29 baseline only. ~~⚠ The button change's stated reason is wrong (*Drift*).~~ ✅ Corrected in `050c0b57` (`lib/crews/notify.ts:114-119`, plan §8a). ⚠ The claim's verified-address guard is **R36** | Seen on localhost on Ryan's real dashboard (dialog opened and cancelled) and a fixture harness |
| **8b** ✅ | `050c0b57`, `16e9637c` | Web, day two. **Create wizard:** the Crew row (only for someone in a crew), roster review with Done disabled over the Free cap, the *Already playing this* confirm on Next **and** on the step header, a locked *Private* card on Settings, and `crew_id` + `seat_user_ids` posted. **Profile → Crews** (`?tab=crews`). **Crew page captain controls:** rename, the co-captain nudge and chooser, the member menu, *Add people*, *INVITED · WAITING* with *Withdraw*. **Pool page:** *"Part of …"* and the count on Info, names on the admin Members tab. `words.invitePreviewText` owns the preview line | Every claim checked in the tree at `HEAD` (see *Where this stands → 2026-10-02, late night*). Every route the crew page calls exists with that method. 239 tests pass, the private-by-default guard passes 6/6, `tsc` gives the R29 baseline only, and `eslint` shows no error from this commit. ⚠ Not read by any client: `seats_held` from the create route. ⚠ *"Private — crew pools always are"* becomes false when *Pool privacy: three levels* lands. ⚠ *Go Plus* not built | Localhost on Ryan's account with nothing written, and a fixture harness, deleted afterwards. *R36 confirmed* from production `auth.users` (see **R36**) |
| **R36 fix** ✅ | `42579aca`, `d89a3181` | Ryan's call (relayed): an email invite is claimed by its one-time link. Migration 155 (`crew_invites.token_hash`, a CHECK and a unique index), arming in `sendInviteNotice`, the public `/crew-invite` page, `POST /api/crews/invites/link` and `/claim`, `claimInviteByToken` and `claimBlock`. Address matching is removed. One approved email sentence changed. *"Only the pool's admins see these names"* | Read in full at `HEAD`. Address matching is gone (grep). The claim is one conditional update that clears the token (`store.ts:555-568`). 2,688 tests pass in the full suite, and `tsc` gives the R29 baseline. ⚠ The token leaves the fragment on the signed-out path (**R36**, residual 1). ~~⚠ Unsent invites never catch up (follow-up)~~ ✅ They do since 156 (next row) | 155 applied, with column, CHECK and index confirmed by query. `verify-crews-store` 48/48 live (10 link checks), cleaned up. Production crew tables hold 0 rows |
| **Invite catch-up** ✅ | `f105488b`, `be58ed1e` | Migration 156: `crew_invites.notified_at` and the partial index `crew_invites_unsent`. Every invite send is claimed first, and for an address the same update arms the link. `runCrewNotices` sends every open, unsent invite, oldest first, 200 a tick. Ryan approved the changed email sentence | Read at `HEAD` (`notify.ts:319-333, :357-402`). Closing a crew revokes its open invites (`store.ts:291-297`). `notifySend.test.ts` has 8 tests, and the full suite passes 2,696. A claimed send that fails is not retried, by design | 156 applied, with the column and index confirmed by query. `verify-crews-store` 53/53 live, run with the mailer's key removed. Production crew tables back to 0 rows |
| **Step 8** ✅ | `cbced41a`, `81323706` | Deletes `mobile/app/crews-concept.tsx` (1,262 lines), its `Stack.Screen` in `mobile/app/_layout.tsx` and its dev row in `mobile/app/(tabs)/profile.tsx` | The file is gone, and nothing in `mobile/app`, `mobile/components` or `mobile/lib` refers to it (grep). Mobile tests pass 654 (1 skipped). Mobile `tsc` gives 12 errors, none in a crew file | Mobile `tsc` at its baseline of 12 and 654 tests (the building session's numbers, matched here) |

**Type-check, corrected.** An earlier report of *"zero web type errors"* for P4 and P5 came from a
command that never ran (`timeout` is not installed here). `npx tsc --noEmit -p .` really gives **3
errors**, all `FormData.get` in `app/api/admin/branded-pools/upload-logo/route.ts:13-15`. That is
the pre-existing **R29** failure, and there are none in the changed files. I re-ran it this pass
and got the same result.

**For step 4, before any route can write a crew row.** The first and third are from reading `154`,
and neither was tested:
- ~~**Account deletion bypasses captain succession.** `app/api/account/delete/route.ts:168-169`
  deletes the `users` row, and `crew_members` cascades (`154:48`). The succession in
  `lib/crews/rules.ts` and `store.ts` *leave* is never called on that path, and a crew can be left
  with zero captains (`154:61-62`). The plan, the rules and the store never mention account deletion.~~
  ✅ **Closed in code, `dd12ce9a`:** deletion calls `leaveAllCrews` first and refuses to delete if
  that fails (`app/api/account/delete/route.ts:67-78`). Read, not run. On production since
  2026-10-03.
- **Saving delists a public pool** (`is_private: true`, `dcc4f7ef`). That is consistent with
  Decision 3 (amended). ~~The save sheet should say so in plain words.~~ ✅ Both sheets say so
  (`components/crews/SaveCrewModal.tsx:103`, `mobile/components/crews/SaveCrewSheet.tsx:167`).
- **`pools.crew_id ON DELETE SET NULL` (`154:126`) can never fire for a crew with a season.** The
  guard (`154:160-161`) refuses the FK's own update. That is harmless while crews are closed rather
  than deleted, which is the design. A future support-side delete will error.
- **Done when:**
  - a finished pool's admin can save its group as a crew, **on web or in the app**;
  - a crew member who starts a pool gives every other ticked member a held seat, which is taken or
    quietly released at first lock;
  - *"crews with two or more pools"* can be counted (**R7**).

#### What planning found: verified against production 2026-10-02

These were queried against production (`ujthamlehjyubbzxbnes`) by the Crews planning session on
2026-10-02, and recorded from the plan (§1). ⚠ This pass did **not** re-query them, because it had no
production access.

| Fact | Value |
|---|---|
| Users who have **ever** registered a push token | **16 of 4,841** |
| Admins of finished multi-member World Cup pools with a push token | **2 of 253** |
| Finished, **unarchived** World Cup pools with 2+ members | **302**. Sizes: 120 of 2–5 · 88 of 6–15 · 74 of 16–40 · 16 of 41–100 · 4 over 100 |
| Distinct admins of those 302 pools | **253** |
| People in **any** league pool | **21**, of whom 8 also played the World Cup |

- **The World Cup was played on the web.** The installed app base is somewhat larger than the push
  count, because not everyone allows notifications, but not by orders of magnitude. An RN-only release
  reaches almost none of those 253 admins.
- **Decided (Ryan, 2026-10-02): no email campaign to the World Cup admins.** The *"Keep this group
  together?"* prompt reaches admins who come back on their own, on web or in the app (plan §9 #8).

#### Where this cuts across the rest of the programme: surfaced 2026-10-02, four of five settled the same day

*(The settlement marks below were restored to this file at the end of 2026-10-02. They were in the
HTML but had dropped out of the markdown.)*

1. ~~**The *Friends list* backlog item** (💬 Social & messaging) says *"let users add each other as
   friends and keep a persistent cross-pool connections list"*. That contradicts Decision 1 twice:
   the original (*"a single flat 'people you've played with' list is the wrong shape"*) and its
   2026-10-02 amendment (*"a lookup, not a friends list"*). The item has not been removed. **Ryan to
   retire it, or say what it is for.**~~ ✅ **Settled (Ryan): retired.** Struck through under 💬
   Social & messaging. Crews do its job, and finding one person uses the exact lookup.
2. ~~**Decision 5's three-way privacy vs the one `is_private` boolean.** See *Decision 3 → Amended
   2026-10-02*.~~ ✅ **Settled (Ryan): three levels are kept** (Public · Invite link · Private), and the
   strict one is built as its own item, *Pool privacy: three levels*. Crew pools are Invite link or
   Private, never Public. See *Decision 5 → Amended 2026-10-02*.
3. ~~***Data-model abstraction* (Foundational) and *Migration path* (Still open)** both assume a
   Crew + Season model replaces `pools`. The plan builds crews beside `pools`. That is not one of the
   nine decisions, so both stay as written, with a pointer.~~ ✅ **Settled (Ryan): the plan's design is
   adopted.** Crews sit alongside pools, and a pool is a season. *Migration path* is struck from *Still
   open*, and *Data-model abstraction* is updated. Built that way in migration 154.
4. ~~**Decision 2: *"never in the captain's name"* vs the invite email for someone with no account.**
   Ryan decided that email exists: from SportPool, sent once. The plan's draft copy names the captain
   (*"Dave asked us to invite you to Bermuda Office"*), and the plan argues this is the captain's own
   act, not a reminder sent in his name. That copy is the plan's, not an explicit ruling. It is flagged
   so the call is made consciously.~~ ✅ **Settled (Ryan): the email names the captain**, once,
   previewed, from SportPool. It is a clarification of Decision 2, not an exception: *invitations name
   who asked; reminders never do.* See *Decision 2 → Clarified 2026-10-02*.
5. **R7's dated window has passed.** R7 named the WC→EPL transition, closing at EPL start, as the
   clean baseline for admin retention. EPL started in August, so the window closed **unmeasured**.
   Crews would make the metric countable from here; they don't recover the baseline. Annotated on R7.

### Pool privacy: three levels `Feature` `Multi-sport` `Mobile` — 📋 planned, not started

- **Is:** Decision 5's third privacy level, built. Decided by Ryan on 2026-10-02
  (`drafts/2026-10-02_crews_plan.md` §11 #2, committed `2d848086`) as **its own item, not part of the
  Crews build.** The rule is recorded under *Decision 5 → Amended 2026-10-02*.
  - **Public:** listed in Discover. Unchanged.
  - **Invite link:** anyone with the code or link. This is today's "Private", **relabelled, with
    behaviour unchanged**. It stays the default.
  - **Private (new):** request to join. A link-holder sees *"Request sent"*, and the pool admin gets
    *"Sam wants to join · Let in / No"* in **Activity → Needs you**. **Crew members skip the queue**,
    because their held seat lets them in.
  - **Crew pools:** Invite link (the default) or Private, **never Public**.
  - Disclosure gate, on the admin's card: *"When someone asks to join your Private pool, we show you
    the request so you can let them in or not"* survives a tooltip.
- **Touches:**
  - **Schema.** Today privacy is one boolean, `pools.is_private`, so three levels need a visibility
    column or enum. **The design is for this item.** No migration in `lib/migrations/` creates
    `is_private` (it predates the folder), and none adds a visibility column (both verified
    2026-10-02). `is_private` is read or written in **17 files** across web, RN and one guard test (verified). They
    include mobile Settings, which writes `pools` directly, so the level has to be enforced in the
    database as well as hidden in the UI.
  - **A request to join**, held somewhere, plus a new Needs-you card kind. ~~Activity's `v` gate is a
    strict `=== '2'` today (`app/api/users/[user_id]/activity/route.ts:191`, verified), which is what
    Crews **P5** changes.~~ ✅ **P5 done 2026-10-02** (`b31dcf10`). The gate is now
    `activityApiVersion(v) >= 2` (`app/api/users/[user_id]/activity/route.ts:194`, verified), so a
    new card kind can go out to v3 builds only, without dropping v3 to the v1 response.
  - **The join route's bare-`pool_id` gap, closed in the same work** (Ryan). Cross-reference **R32**.
    - ~~`app/api/pools/join/route.ts:27-33`~~ The route accepts `{pool_id}`
      (`app/api/pools/join/route.ts:22-26`). Since Crews P4 (`859625ae`), it hands that to `joinPool()`,
      which looks the pool up with the **admin client** (`lib/pools/join.ts:43-56`). Neither
      `joinPool`, the route nor `poolJoinability` (`lib/poolStatus.ts:99-110`) checks `is_private`
      (re-verified at the end of 2026-10-02). So anyone holding a private pool's `pool_id` joins
      without the code. **P4 moved the door; it did not close it.** Because every join now runs
      through `joinPool`, **this is the one place to close it.** Since `dcc4f7ef`, a join through
      it also makes the joiner a member of the pool's crew, if it has one. So a bare `pool_id` into a
      crew pool would join the crew as well.
    - R32's fix (trigger plus INSERT policy) does not close this door, because the route bypasses RLS.
      This item does not close R32's door either. **Both are needed.** ✅ **R32's half landed
      2026-10-02** (migration 151 drops the client INSERT policy). **This half is still open.**
    - ⚠ **Found while recording this: the web invite link uses that same path.**
      `app/join/[pool_code]/JoinPoolClient.tsx:53` posts `{ pool_id: pool.pool_id }`, not the code.
      RN (`mobile/lib/api.ts:105-108`) and the web Join modal (`components/pools/JoinPoolModal.tsx:44`)
      post `pool_code`. So refusing `pool_id` for non-public pools would break **every web invite
      link** unless that page moves to the code first. Verified 2026-10-02. Not resolved here.
    - Any tightening must still let crew members into their crew's pool from the crew page (plan
      §10). ⚠ *Added 2026-10-02, late night:* the web crew page's *Join* / *I'm in* posts
      `{ pool_id }` too (`app/crews/[crew_id]/CrewPage.tsx:180`, since 8a). It is a second caller of
      the bare-`pool_id` path, alongside the invite link.
  - **Crews interaction.** ~~Migration 153's planned `CHECK (crew_id IS NULL OR is_private)`~~
    Crews landed first. Migration **154**'s CHECK `pools_crew_pool_is_private`
    (`crew_id IS NULL OR is_private IS TRUE`, `lib/migrations/154_a_crew_is_who_played.sql:132-133`,
    live per the building session) is written against the boolean. **So this item, landing second,
    has to restate *"a crew pool is never Public"* against its new visibility column**, and replace or
    amend that CHECK in the same migration.
  - **The relabel.** Every surface that says "Private" today becomes "Invite link", on web and RN.
    ⚠ *Added 2026-10-02, late night:* two surfaces do more than use the label. They state a rule:
    *"Private — crew pools always are"* (`components/pools/CreatePoolModal.tsx:1357`, Crews 8b;
    `mobile/app/create-pool.tsx:1192`, Crews step 6). Under amended Decision 5, a crew pool defaults
    to Invite link and may be Private. So that sentence has to be rewritten, not just relabelled.
- **Not decided, and for this item's design:** what the requester sees after *No*, and whether a
  request expires.
- **When:** not set. Crews do not wait for it, because a crew pool works today as
  `is_private = true` (plan §9 #6).
- **Effort:** not sized by the plan or by Ryan. My order of magnitude, unvalidated: **~3–5 days**
  across schema, the join path, one Needs-you card and the relabel on both surfaces.
- **Status: 📋 planned, not started.** Verified 2026-10-02: no visibility column exists in
  `lib/migrations/`, and the join route still has no `is_private` check. Re-checked that evening:
  commit `6c51140c` (151) touched only the migration, its verify script and the Crews plan, so the
  route is unchanged. ~~The newest migration is now 151, R32's fix.~~ Re-checked later that night:
  commit `bd7a7bb5` (152) touched only the migration, the two verify scripts and the Crews plan, so the
  route is still unchanged. ~~The newest migration is now 152, R34's fix.~~ Re-checked at the end of
  2026-10-02: Crews P4 (`859625ae`) moved the join logic into `lib/pools/join.ts`, still with no
  `is_private` check. `dcc4f7ef` added the crew hook there, and still no check. No visibility column
  exists. The newest migration is now 154, the Crews schema. `is_private` now appears in **19**
  files: the 17 above plus `lib/crews/store.ts` and its test.
- **Done when:**
  - an admin can set a pool to Private;
  - a link-holder who isn't in its crew gets *"Request sent"*, and joins only when the admin taps
    *Let in*;
  - a crew member joins a Private crew pool straight through;
  - a crew pool cannot be made Public, enforced in the database;
  - a bare `pool_id` no longer joins a non-public pool, and web invite links still work.

### Decision 14 — The phone reads a level, it never derives one

Settled 2026-09-02 with Ryan: *"I am not prepared to begin the RN development, but I do want to move
all the current paths to read only and no calculations."*

**The picker built the day before was reverted.** Wiring RN's read paths is not the same as building
RN screens, and the picker was the second: a 266-line write surface with a control that has no web
counterpart to match. What survives is the rule it was wrapped around — a league pool never reaches
the World Cup wizard (`mobile/lib/leagueSurface.ts`), because that wizard reads `predictions` and a
league pool's picks are in `league_predictions`, so it rendered an **empty screen with nothing on it
to explain why**. ⚠ The discriminant is `isLeague`, **not `leagueMode`**: two production pools carry a
season id with a NULL mode and fall straight through a mode check.

**Then the audit found the phone was computing a score-shaped number.** `PoolListItem` ran
`getLevel(pool.totalPoints)` against a private table in `mobile/lib/levels.ts`. Three faults, none of
which failed loudly:

| | |
|---|---|
| **Wrong input** | It read `scored_total_points`. The level is **XP** — `entry_xp_state.current_level`, which counts badges and streaks. The two numbers are unrelated |
| **Wrong names** | Its table said L2 *"Beginner"*, L5 *"Competitor"*. `lib/levelNames.ts` says *"Matchday Fan"* and *"Stadium Regular"*. The same member saw a different level **and** a different name depending on the device |
| **Wrong on leagues** | It ran for **every** pool. XP is World Cup machinery end to end, so the web card shows the matchweek there and **no level at all** — the phone invented one for a Premier League pool |

**Measured on production** (`scripts/verify-home-level-read.ts`): of 4,976 scored entries the phone
disagreed with the stored level on **3,976 — 80%**. An entry on 5,750 points was shown *"Legend"*; it
is a **Scout**. One on 1,650 was shown *"Competitor"*; it is a **Rookie**. **62** league entries were
shown a level that does not exist. Nothing errored, on any of them.

- **The fix is a read.** `/api/users/:id/home-scoring` now returns `current_level` + `level_name` out
  of `entry_xp_state`, **NULL for a league entry**, on a request the home screen already makes — no
  new round trip. `mobile/lib/levels.ts` is deleted.
- ⚠ **This partly rehabilitates a claim Decision 12 corrected.** That correction was right on its own
  terms — the XP level was *not* a reason to build the league read contract, and citing it there was
  reaching. But the divergence itself was real, and larger than the analogy suggested. Both things
  hold: wrong argument, real bug.
- **The guard written alongside it found a second copy within a minute.**
  `useEntryBracketAnalytics` held hand-mirrored copies of the badge catalogue **and** the full XP
  ladder — names and thresholds — behind a fallback its own comment justified with *"the server (on
  older deployments) still returns a 404"*. It does not: the route returns a shaped zero state, ladder
  included, and **nothing in the repo emits** the string the fallback matched on. Unreachable, and
  stale. 77 lines removed. *The lesson is the cheap one — a guard that scans for the **names** finds
  copies that a guard scanning for the function name never would.*
- **What was deliberately left alone:** the pool-list sort, the accuracy percentage on the profile
  row, the rank colour bucket. Those order and format numbers the server already computed, which is
  what a front end is **for**. The rule is *no calculation of a score*, not *no arithmetic*.

⚠ **Still standing:** `mobile/lib/useHomeData.ts` rolls up a cross-pool `totalPoints` with a client
`reduce`. It is an aggregate over ~15 rows already in memory, so it is on the right side of the line
today — but it is the shape that belongs in SQL if the pool count ever grows.


### Decision 15 — The reveal hold is a schedule, not a slot machine

Settled 2026-09-28 with Ryan, closing the one open call left by the notification plan (*The
Notification Spine*, artifact 2026-09-12, revised 2026-09-28 — open call Q1): **the 24-hour Showdown
reveal hold passes Decision 8's fifth gate.**

The question was real rather than rhetorical. Gate 5 says **all uncertainty must be inherited from
the sporting event**, and the hold is a delay *we* impose — migration **129**, on Ryan's words of
2026-09-01: *"24 hours after the last game from the previous matchweek."* A delay we chose, sitting
between a member and something they want to know, is the exact shape gate 5 exists to catch.

**It passes, because a fixed, announced delay adds no variance at all.** Gate 5 is about *variance
provenance* — where uncertainty comes from — and the hold is not a source of any:

| | |
|---|---|
| **What is uncertain** | Who you face next, and whether you beat them. The pairing comes from the round-robin permutation for the cycle — deterministic, hashed from `(pool_id, cycle)`, **never `random()`** (118) — and the outcome comes from the previous matchweek's results. Football settles both |
| **What the hold does** | Moves *when* an already-determined answer is shown. It does not generate the answer, weight it, or vary it |
| **When it fires** | Anchored to the sport at both ends: it starts at `ranks_snapshot_at` — the previous matchweek being **fully played and fully scored** — and is floored by `lock_at − interval '24 hours'` so it can never collide with the next pick. 129 takes the `LEAST` of the two arms |
| **Who knows** | Everybody, in advance, identically. No member's hold differs from another's, and no part of it is drawn |

**The one-sentence tooltip it survives:** *"Your next opponent is revealed 24 hours after the last
game of the previous matchweek — or 24 hours before you pick, whichever comes first."* That is
migration 129's own comment near enough verbatim, which is the gate passing rather than an argument
that it does.

⚠ **What this decision does NOT license.** The hold passes because its clock is *started by a football
result* and its length is *fixed and disclosed*. Three near neighbours still fail:

- **A variable hold** — longer when engagement is low, shorter when it is high. The delay would then
  carry information about us rather than about the sport, and gate 5 fails immediately.
- **A hold started by anything other than a sporting event** — a member's last app open, say.
- **Holding a member's own score or rank.** Migration 073 already excludes this and it is untouched: a
  duel is a *pairing*, and a pairing is not a result. Nobody's points are withheld by the hold.

**Consequences.** `duel_reveal_ready` is unblocked as a notification type (*The Notification Spine*,
phase N7) — *"Your duel is ready to open."* ⚠ `lib/league/duelPhase.ts` stays the **sole** decider of
which phase a duel is in: the notification must read it rather than re-derive the window. Re-deriving
a Showdown constant in a second place is how the 500/250/0 scale ended up wrong in three readers at
once.

⚠ **The hold is 24h (129), not the 48h of 123**, and 128's placeholder 28h01m is retired. Anything
still quoting 48h is stale.

⚠ **Correction, 2026-10-04: this decision was gate-checked against a hold production was not
running.** Migration 138, which set the 24h, was never applied. From 2026-09-07 until migration 164
(applied 2026-10-04), every reveal opened **6h46m58s** after the previous matchweek settled. That
was 137's throwaway value. 164 restores 24h. Throughout, the members' copy said **two days** (**R38**).
The gate-5 reasoning above is unaffected, because a fixed, announced delay adds no variance whatever
its length. What did fail for four weeks was the *announced* half: the delay members were told about
was not the one they got. Two parts of the table above are also superseded by the amendment below.
The pairing order is no longer *"hashed from `(pool_id, cycle)`"*. The first week's clock no longer
*"starts at `ranks_snapshot_at`"*.

#### Amended 2026-10-04 (Ryan): each pool's first draw is its own

**The decision.** A Showdown pool's **first** draw is made **24 hours before the first kickoff of
that pool's own start matchweek**. Pools start at different matchweeks, so each pool has its own
first draw. **Later weeks keep the rule above:** 24 hours after the previous matchweek's last game,
or 24 hours before the deadline, whichever is first. **Until a week is drawn, its pairings are rebuilt
on every join or leave. Once drawn, they never change.** A pool created after its start week's draw
has passed **starts the following week**, with one stored start and **no picks-only first week**.

**Why.** Matchups were drawn the moment a second member joined, which shut later joiners out of the
first week. In Ryan's own pool, KevC joined six days before matchweek 6 locked and had no duel in it.
In Ryan's words (164's header): *"the match ups should not just be picked once there are two people
in the pool because there may end up being many more people"* and *"Make it 24 hours before the first
matchweek kickoff for that pool. Remember pools can be started at different matchweeks."*

**Disclosure-gate sentence (Ryan's):** *"Opponents come from a round-robin of everyone in the pool. It
updates when people join or leave, and each week's pairings are locked when they're revealed. The
first draw is 24 hours before the first kickoff."*

**Gate 5 still passes. My check, against 164's code:**

- The new clock is anchored to a sporting event (a scheduled kickoff), fixed at 24h, and the same
  for every member of a pool.
- The pairing order is deterministic. In order, it takes the fewest prior meetings, then avoids last
  week's pairs, then uses an `md5` of pool, level and round. It never uses `random()`.
- A rebuild is triggered by membership, never by us, and it only touches weeks nobody can yet see.
- Two pools on the same season get different first-draw instants. That is a fact about each pool's
  chosen start, not a variable hold.

**Where it lives, and what is verified.**

- **Migrations.** `lib/migrations/164_the_draw_waits_for_the_pool.sql` and
  `165_a_pool_keeps_the_start_it_was_given.sql` are both applied to production on 2026-10-04. Each
  appears in `supabase_migrations.schema_migrations` per the building session. I confirmed the effects
  read-only, as listed under *Showdown, end to end → 2026-10-04*.
- **Create route.** The "starts the following week" half is in `app/api/pools/create/route.ts:302-337`.
  ~~It is committed and not deployed.~~ **Deployed 2026-10-04** (`11ae5f9a` on production; **R37**'s main
  case is closed).
- **"Join or leave".** Joining reaches the generator (`lib/pools/join.ts:160`), and so does retiring
  an entry (`lib/entries/retire.ts:99`). Whether *every* way of leaving a pool reaches it is
  **unverified**.
- ⚠ **"Never the same pair or bye two weeks running" is a tie-break, not a guarantee.** It holds in
  Ryan's pool for matchweeks 6–15, as checked. A 2-member pool has only one possible pairing, so it
  repeats every week by construction.
- ✅ **Since 2026-10-04 the sentence is what members read on the web, and in Pool Info on both
  surfaces** (`11ae5f9a`, deployed). ⚠ The app's own Scoring rules, duel header, admin rules card and
  create-mode card carry it in code only, until an OTA ships (**R38**).


### Decision 16 — No backfills: a notice is sent while it is true and timely, or never

Settled 2026-10-05 with Ryan:

> **"I do not want users to get a backfill of push notifications or emails."**

**It had already happened once.** On 2026-09-19 at 21:52 the first tick of the newly scheduled
`league-outbox` (135) drained a backlog in seven seconds: **17 matchweek recaps to seven pools — eleven
to Pick'em, six to Showdown — between 5 and 19 days late**, several to the same members at once. N0 of
the notification plan had specified the opposite order — mark the stale rows done *without sending*,
then schedule — and the mark was never run. Found 2026-10-05 from the rows themselves: `attempts = 1`
and one seven-second `processed_at` burst mean the consumer *claimed* them, where a mark-without-send
leaves `attempts = 0` (as the nine marked on 2026-08-25 do). ⚠ Inference, not a delivery receipt —
nothing records a send, because `notification_log` has never held a row — but every condition for
sending held, and none of the rows threw.

**Why de-duplication did not catch it.** The outbox and the five `push_*_sent` tables guarantee nothing
is sent *twice*. A row that sat unsent — a paused consumer, an unscheduled cron, the
`league_outbox_enabled` kill switch, a manual re-queue — is not a duplicate, so de-duplication waves it
straight through. Preventing a duplicate and preventing a backfill are different promises, and only the
first was being kept.

**Restated by Ryan, 2026-10-05 — the strong hold rule:**

> **"We are not mass sending out notifications to users for past events."**

It reaches past the queue. A backfill is one way to break it; an admin pressing Send on stale copy is
another, and an edge function anyone can fire is a third. All three were live and were closed the same day:
**seven edge functions** retired to do-nothing stubs (migrations 166/167, `supabase/functions-retired/`),
and **eight World Cup 2026 emails** deleted from the two Super Admin screens that send by hand — the
templates `we_miss_you`, `ready_to_join` and `past_predictor_hype`, and the Broadcast presets of those
three plus `pool_admin_invite_push` and `inactive_reminder`. Each announced the World Cup as *coming*. What
remains sendable names no event at all: the four pool-size nudges, `start_a_pool`, and the two legal notices.

**Where the rule stops — open invitations.** Ryan, 2026-10-05, on adding an age limit to Crews invites:
*"no cut off."* An open invitation is a **standing fact, not a past event** — it stays true and
answerable until it is accepted or withdrawn — so announcing one late is not a backfill, even a backlog
released by turning `crew_notices_enabled` back on. **Do not add a cutoff.** Crews' seat notice and its
one reminder need none either: both already stop at the lock (`dueNotice`, `dueReminder`).

**The rule.** A notice is checked against the **world** at send time, never against the queue, and is
sent only while it is still **true** and still **timely**. Otherwise it is skipped with an `expired:`
reason — still marked done, still logged, countable — and never sent late.

| Notice | Expires when | Why |
|---|---|---|
| `matchweek_opened` | the matchweek locks | "it is open" is **false** after the lock |
| `lock_reminder` | the matchweek locks | "picks lock soon" is **false** after the lock |
| `matchweek_completed` | 48 h after `ranks_snapshot_at` | stays true forever, but stops being **news** |
| `table_deadline` | the deadline passes | already enforced in `notifyTableDeadline` — unchanged |
| `fixture_scored` | **never** | cache invalidation, not a notice — it must run however late, or the leaderboard goes stale |

**Aged from the matchweek, not from the row.** The recap's clock is `league_matchweeks.ranks_snapshot_at`
— when the matchweek became fully played and fully scored — never the event's `created_at`. A stale
event that gets re-queued carries a fresh `created_at`, so a queue clock would wave it through; the
matchweek's clock cannot be reset. **48 hours is measured, not chosen:** across all 68 recaps ever
queued, every one sent on time went out inside 24 h of scoring and every late one was at least five days
late, with nothing in between — so 48 h blocks the whole late group and none of the on-time one. A
missing snapshot **fails closed**: the snapshot is what produces the event, so its absence means
something is wrong, and a late recap is the outcome this decision exists to prevent.

An `activated_at` floor on each producer was considered and is **subsumed**: it only covers a producer
being switched on, where a send-time check covers that and every other way a row goes stale.

**Built 2026-10-05** — `lib/league/notify.ts`, three gates beside the existing skip checks. No migration
and no change to what the consumer writes, deliberately: an `outcome` column written in the same
`update()` as `processed_at` would, if the code deployed before the column, fail the whole mark — and
an unmarked row is re-claimed and **re-sent**. Pinned by eight tests in
`lib/league/__tests__/notify.test.ts`, each blocking case paired with one proving the gate does not
over-block, and mutation-checked: with the gate disabled, exactly the four blocking tests fail. ⚠ The
tests pin the clock — the shared fixture locks on 2026-11-01, and without the pin every lock-reminder
test would have begun failing that day.

⚠ **What this does not yet cover.**
- **Every future notice type.** The rule is enforced per notifier, so a new one is unprotected until it
  says when it stops being worth sending. In N2 that becomes a column beside `disclosure_sentence`:
  **a type cannot exist without declaring its expiry.**
- ~~**The three disabled World Cup email crons**~~ — ✅ **closed 2026-10-05.** Unscheduled (166), and then
  all **seven** edge functions retired to do-nothing stubs (167 + `supabase/functions-retired/`): each ran
  with the service-role key, never checked its caller, and sat behind `verify_jwt` — which the **public
  anon key satisfies** — so anyone could fire them. `send-countdown-retry` broke this rule by design,
  emailing *"N days until the World Cup"* with N negative. No cron calls an edge function any more.
- ⚠ **Nothing auto-submits a draft now.** `auto-submit` was one of the seven; no league pool used it. The
  next deadline-based competition needs it **rebuilt as a web cron route** — with this decision's
  send-time check, the `retired_at` filter, and `CRON_SECRET` auth.
- **Counting.** `expired:` is a log reason today; it becomes a number in the delivery ledger (N4).


### Decision 17 — No quiet hours of our own: the phone's Do Not Disturb decides

Settled 2026-10-05 with Ryan, closing question 6 of the notification plan:

> **"We run no quiet hours of our own. The phone's Do Not Disturb decides, and nothing we send overrides
> it."**

The plan had proposed server-side quiet hours — 22:00–08:00 in each member's local time. Two questions
from Ryan took it apart.

- ***"Why do we need to capture timezones into the database?"*** — server-side quiet hours was the only
  reason, and every phone already has them: iOS Focus and Do Not Disturb, Android's Do Not Disturb, on
  the owner's schedule, in their timezone, set by them. Rebuilding that on our server duplicates it and
  can override when the member themselves wants quiet. No timezone is stored anywhere (checked), and
  none will be for this.
- ***"Why do we have to create this specific thing?"*** — the fallback idea, marking deadline warnings
  iOS `time-sensitive` so they reach someone in Focus, is withdrawn too. It would let them through most
  Focus modes by default — us deciding our reminder outranks a member's wish to be left alone. Nothing
  in a pool is that urgent (Apple intends it for things like a ride arriving or a security alert); the
  lock reminder already goes about a day ahead and by email; and push reaches 16 people.

**What it means.** No notice is ever held server-side, so quiet hours can never turn a timely notice
into a late one (Decision 16). No timezone column, no `interruption-level`, no app capability. N6 of the
notification plan shrinks to a per-member daily limit and the digest.

### Decision 18 — Club crests everywhere; colour bars ready as the fallback

Settled 2026-12-14 with Ryan, decision 1 of 7 from the design system review
(`drafts/2026-12-13_design_system_review.md`):

> **"I want to navigate back to team crests everywhere please. But I also want a detailed design plan
> to migrate to bars everywhere."**

The app replaced club crests with colour bars on 2026-09-19 (`350afc77`, after the IP audit); the
website kept them, so the same club looked different on each platform.

**What it means:**
- **Club crests** go back into the app, so both platforms show crests.
- **Competition logos** stay as monograms, and **national flags** are unchanged. This is assumed, not
  yet confirmed. ⚠ **Ryan raised league logos on 2026-12-15** and agreed they are their own decision,
  after he reads API-Football's terms (see build step 5 above). ⭐ **2026-12-16 Ryan chose: "Plan A exactly
  how it was before we removed them"** — the six white league marks and the World Cup mark back in every
  place they were on 18 September, app and website (reverses `5b93cba0` / `350afc77`, done under the IP
  review). Plan `drafts/2026-12-16_league_marks_restore_plan.md`; not built. Risks flagged to him: the IP
  review's §2, App Store rule 5.2.1 during the submission, and another session's unsaved work (his 4 Oct
  wizard-monogram choice) that points the other way. ✅ **LIVE 2026-12-16** (Ryan: "Yes"): pushed
  `4f22c9f7..f4256e19` (Vercel success; sportpool.io/competitions/39.png etc. serve again), app over the air
  from a clean copy at `f4256e19` (no `*`): iOS group `1627b6d9`, Android group `7e7d2fcc`, all six marks in
  each. Checked on the iPhone simulator, the Android emulator and the website locally. ⚠ Local master is still
  not merged (the other session's unsaved files overlap: both `CompetitionRail` files, the identity tests,
  `profile.tsx`).
  ⭐ **Player photos too, 2026-12-16** (Ryan: "revert back to the player photos on this tab", then "Yes" to
  build and to go live): the Line-ups pitch and the player sheet show the provider's player photos again
  (`playerPhotoUrl()` derives `media.api-sports.io/football/players/<id>.png`; nothing stored), the 48pt photo
  circle as before 22 September, and the number before the surname. Ryan chose to keep "15 Egan" knowing it
  crowds the substitution markers on a back five and clips an edge minute. The Scouting people cards keep
  their shirt-number design. Pushed `f4256e19..073102a1` (Vercel success); app over the air from a clean copy
  at `073102a1`, iOS group `330f50d8`, Android group `6ade34a2`. Plan
  `drafts/2026-12-16_player_photos_restore_plan.md`. Risk told: the IP review's §3, its highest-ranked item.
  Also in the push: `82b65e8a` makes the league marks load on first use. The marks commit had stopped three
  test files loading (61 tests not running); the app was never affected.
  ⭐ **And the Scouting faces, 2026-12-16** (Ryan: "Add the players faces back to the scouting tab and sheet
  too", then "Yes"): the people cards in the match's Scouting tab and in the scout sheet show each in-form
  player's face again (the 21 September version), replacing the big shirt number in the club's colour.
  Pushed `073102a1..919aa8b8` (Vercel success); app over the air from a clean copy at `919aa8b8`, iOS group
  `2d49cec2`, Android group `dfa5dd1c`. Checked on the iPhone simulator and the
  Android emulator.
  ⭐ **Pick'em buttons say the club's name again, 2026-12-16** (Ryan: "bring back the full/shortened names…
  instead of Manchester United it's Man United"; shown wrap / shrink / code at true size, he chose one line:
  "I want all the buttons to be the same size"). The Results-depth buttons show the short name beside the crest,
  one line, 14pt where it fits and shrinking to 0.7 at most (Werder Bremen needs 0.713 at 375pt; 77 of 96 clubs
  fit at 14). This reverses step 5's "code beside the crest". Pushed `919aa8b8..796346d9` (Vercel success); app
  over the air from a clean copy at `796346d9`, iOS group `4c872f4b`, Android group `dd7fe476`. Checked on the
  iPhone simulator and the Android emulator.
- Every club mark goes through one shared `ClubMark` per platform, with a crest/bar switch. Bars
  everywhere is a designed, ready fallback.
- **Plan:** `drafts/2026-12-14_club_marks_plan.md`. Part A restores the crests; Part B is the bars
  design. Each step needs its own yes.

**Still open, recorded once:** crests are hot-linked from API-Football and are only defensible if our
plan's licence covers their logo images. Nobody has read those terms
(`drafts/2026-09-13_ip_exposure_audit.md` §5, §14). Part B is the answer if they don't.

### Decision 19 — Crew decisions live in Needs you on both platforms; the website's Activity gets a dot

Settled 2026-12-14 with Ryan, decision 2 of 7 from the design system review: **"A, plus Activity dot."**

His 2026-10-09 rule for the app (*crew decisions stay in Needs you, never Home*) now covers the
website too.

**Why the website differed:**
- The 2 Oct crews launch put a Needs-you strip on the website Dashboard
  (`components/crews/CrewNeedsStrip.tsx`), because the website had no Activity page yet and only 2 of
  253 World Cup admins had the app.
- The website's Activity page (7 Oct) then showed the same crew cards, so each decision appeared twice.

**What changes (each build step still needs its own yes):**
- **Remove the strip** from `app/dashboard/DashboardClient.tsx`, and its `readCrewNeeds` read from
  `app/dashboard/page.tsx`.
- **Add a dot to the website's Activity link,** in the header and the phone menu. It mirrors the app's
  rule: an open Needs-you decision or an unread @mention (`mobile/app/(tabs)/_layout.tsx:65-70`). A
  dot, never a number.
  - It comes from one small, briefly cached read of the same Needs-you list the Activity page uses,
    not a new query per page.
  - Disclosure sentence: *"A dot shows when something in Activity needs you, and goes when you've
    answered."*
- **Ship both together,** so the strip never disappears before the dot exists.

### Decision 20 — ⚠ AMENDED: no tab bar on the website; the top menu and phone hamburger stay, with the app's names

> **⚠ AMENDED 2026-12-14, the same day, after Ryan saw the bar built and running in iPhone Safari:**
> *"on safari i DO NOT WANT the app navigation bar I want the menu along the top and a hamburger menu
> on smaller screen. put it back like before just update the names to align."*
>
> - **No bottom tab bar on the website**, on phones or anywhere else. The website keeps its links
>   along the top, and the hamburger menu on smaller screens, listing every page as before.
> - **The names align with the app:** "Dashboard" is **Home** in the header, the phone menu and branded
>   pool headers (the address stays `/dashboard`). Branded pool headers also gain the Activity link
>   they never had.
> - **Decision 19 is unchanged:** the Activity dot sits on the header link, in the phone menu, and on
>   the menu button; the Dashboard crew strip is gone.
> - **Don't re-propose an app-style tab bar for the website.** The original text below is kept as
>   the record of what was first chosen.
>
> **⚠ AMENDED AGAIN 2026-12-20 — no website Results page** (Ryan: *"On the web I like that the
> matches/table are located in the pools themselves and that on the app they are in their own tab"*;
> read back and confirmed: *"Yes, record it"*). This replaces the "Later" item below.
>
> - **Website:** fixtures, results and tables stay inside each pool. No separate Results page, no
>   Results link in the header or the phone menu.
> - **App:** keeps its own Results tab (the Match Centre).
> - This is a deliberate difference between the two platforms, not a gap to close. **Don't
>   re-propose a website Results page.**

Originally settled 2026-12-14 with Ryan, decision 3 of 7 from the design system review: **"A, four tabs now."**

**What happened before:**
- A home-screen-only bottom bar was built on 2026-03-12 (`bfb6e04e`).
- It was dropped from `app/layout.tsx` two days later, by accident, inside an unrelated Banter commit
  (`46c7c4f5`).
- Activity was added to it on 2026-10-07 (`eb4733f9`) without anyone noticing it never rendered.
- Since then, phone web has had only the menu button.

**What it means:**
- **Now:** a bottom tab bar for every phone-width visitor, not just home-screen ones, with the pages
  that exist: **Home · Pools · Activity · Profile**. The Activity dot from Decision 19 lives on it.
  The page is called **Home** everywhere, so the website header's "Dashboard" becomes "Home" to match
  the app.
- ~~**Later:**~~ ⚠ *Withdrawn 2026-12-20, see the amendment above.* A website **Results** page (fixtures and tables, like the app's Match Centre, per Ryan's
  5 Dec note), then added as the fifth tab and in the desktop header. That's a build of its own, not
  part of "now".
- **Still to check when it's built:** the bar and the phone menu shouldn't list the same pages twice.
  Safe areas, dark mode, and the 44px tap targets the accessibility review asked for.

### Decision 21 — Faces on the website leaderboard, and one initials circle on both platforms

Settled 2026-12-14 with Ryan, decision 4 of 7 from the design system review: **"A, faces
everywhere."**

**What it means:**
- **Website leaderboard rows** go rank · face · name, the order Ryan chose for the app.
- **The website podium** shows faces instead of medal emoji.
- **A face is** the member's built avatar if they have one, otherwise their initials circle.
- **The website's initials circle switches to the app's recipe:** a flat member colour, with letters
  in `groundInkFor`, which is dark on all 22 grounds; white fails on every one. Today the website
  draws white letters on a gradient (`components/ui/Avatar.tsx:90-104`). Its own Activity mention
  card (`app/activity/cards.tsx:320`) already uses the app recipe.
- **"Everywhere" includes** the website pool card's member faces and the Showdown ladder, which draw
  initials only today where the app draws faces.

**How, so the page stays light:** reuse Banter's `components/avatar/MemberFace.tsx`. It composes each
member once, cuts the face with the shared crop and gives every row the same small image. Never the
full inline `MemberAvatar`, which is about 3.3 MB of page for 50 rows (its own header says so). Each
build step still needs its own yes.

### Decision 22 — The website's pool card matches the app's Pools-tab card exactly

Settled 2026-12-14 with Ryan, decision 5 of 7 from the design system review (options drawn at
https://claude.ai/artifact/7C6LtpatQWBNiJdjxhFVCA). Ryan: *"I like the way that the home tab uses the
pool cards because they're smaller and more unique, and they also have the avatars… On the pools tab,
I like the way that that's laid out as well, so I think we just match what the app has. Except for on
the New Home tab, that should just look like what the pool card looks like on the Pools page."* Read
back and confirmed: **"Match exactly."**

**What it means:**
- **App: no change.** Its Home keeps the smaller cards with the faces of who's in the pool
  (`mobile/components/home/PoolCard.tsx`). Its Pools tab keeps its card
  (`mobile/components/pools/PoolListItem.tsx`, `mobile/lib/poolCardBlocks.ts`).
- **Website: one card everywhere,** the app's Pools-tab card. That covers the new website Home
  (Decision 20) and the Pools page. There's no small version on the website.
- **What the website card loses,** each confirmed:
  - the lock time;
  - the action button ("6 of 10 picked →"), replaced by the app's status line;
  - the labels above numbers, replaced by captions underneath;
  - the Showdown "You vs opponent" band;
  - the face stack, replaced by a member count.

**How, so the two can't drift again:** the server already builds the app's card
(`lib/pools/appCards.ts` behind `/api/me/pool-cards`). The website should render from that same shape,
so the backend computes once and neither platform keeps its own copy of the tile rules.

**Two notes for the build:**
- The app card's amber "PREDICTIONS NEEDED" text measures 2.15:1. A readable amber goes in on both
  platforms at once, so they still match.
- The number typeface is Decision 23's.

Each build step needs its own yes.

**⚠ AMENDED 2026-12-16 — phones only** (Ryan: "The pool cards on the mobile web view should be the same
cards used on the mobile app and scroll horizontally"). On the website's Home below the `md` width, the cards
are the app's **Home** card (`components/pools/HomePoolCard.tsx`, a copy of
`mobile/components/home/PoolCard.tsx`) in a sideways row that snaps card by card. Tablet and desktop Home, and
the Pools page at every width, keep the Pools-tab card as decided above. The card's values come from
`lib/pools/homeCard.ts`, whose test also reads the app card's source. The dashboard's card read now fetches
members' built avatars (`faceAvatars`), as the app's does. LIVE 2026-12-16: pushed `796346d9..e537e8b7`, Vercel
success. Plan `drafts/2026-12-16_web_home_phone_cards_plan.md`.

**⚠ AMENDED AGAIN 2026-12-17 — tablet and desktop Home** (Ryan, 16 Dec: *"I think I want to create a pool
card specifically for the web home version… the current pool card types would not work on the desktop web
home tab version"*; 17 Dec, choosing option B from the canvas
https://claude.ai/artifact/JsYL83YMrmntY3gakYj6XA: *"Option b but just a little wider to fit three pools
to a row"*). From the `md` width up, the website's Home draws `components/pools/DesktopHomeCard.tsx`: the
app's Home card (the big rank, the faces, the picks ring and points) on the full-size competition rail, with
the Pools card's chips row and status line added. Two across on a tablet, three from 1024px; one or two
pools keep a card's width. Phones keep the sideways row; **the Pools page keeps the Pools-tab card at every
width.**
- **One copy of each piece:** the chips row and the status line moved to `components/pools/cardParts.tsx`
  (the Pools card imports them too), and `HomePoolCard` exports its rank, title, banner and footer. The
  guard `components/pools/__tests__/homeCards.guard.test.ts` fails if a page draws the wrong card or the
  desktop card draws a number or status of its own.
- Website only: every value already came from `WebPoolCard`. No app change, no OTA.
- LIVE 2026-12-17: `3d54da2c`, pushed `6d4fd0d2..3d54da2c`, Vercel success; checked on sportpool.io at
  1440 wide (9 cards, three a row, 357 × 196). Plan `drafts/2026-12-17_desktop_home_card_plan.md`.

### Decision 23 — Numbers are Geist Mono everywhere

Settled 2026-12-14 with Ryan, decision 6 of 7 from the design system review: **"A, Geist Mono."**

**Why it was needed:** the bold monospace numbers (ranks, points, scores) came in four faces:
- Geist Mono on the website (`t-num`);
- Menlo Bold on iPhone;
- Roboto Mono Bold on Android in 2 places;
- Android's plain, non-bold system monospace in 49 places, which skip the Roboto Mono the app loads
  for exactly this reason (`mobile/app/_layout.tsx:94-98`).

The app's own `typography.mono` names `'Menlo'`, which Android doesn't have, and is used 0 times.
Copying the app's face wasn't possible, because Menlo exists only on Apple devices.

**What it means:**
- **The app loads Geist Mono** (`@expo-google-fonts/geist-mono`, 0.4.3 checked on npm), the same way
  it loads Roboto Mono today, so it ships as an app update. Load the weights the website renders.
- **One number style in `mobile/theme/typography.ts`** replaces the broken `mono` and the 53
  hand-written `Platform.OS === 'ios' ? 'Menlo-Bold' : …` choices.
- **Roboto Mono comes out** once nothing uses it.
- **Re-measure the widths that were set for Menlo,** for example the leaderboard rank column's
  "Menlo-Bold at 14 advances ~8.4pt a character". Check those screens on a phone.

Each build step needs its own yes.

### Decision 24 — The same light/dark choice on both platforms, in Settings

Settled 2026-12-14 with Ryan, decision 7 of 7 from the design system review: **"A, same choices."**

**Before:**
- The website had a header button cycling *system → light → dark* (`components/ui/AppHeader.tsx:39-46`,
  stored per browser in `localStorage['sport-pool-color-mode']`).
- The app only followed the phone (`userInterfaceStyle: "automatic"`, `useTheme()` reading
  `useColorScheme`).

**What it means:**
- **Both platforms offer *Automatic / Light / Dark* under Settings,** with Automatic as the default.
  Each device remembers its own choice.
- **The website's choice moves out of the header** into the same Settings spot, which suits the slimmer
  header the tab bar brings (Decision 20).
- **In the app, the choice has to reach every place that reads the scheme directly:**
  - `useTheme()`;
  - `_layout.tsx` and `Splash.tsx`, the two direct `useColorScheme` readers;
  - the phone's own parts (status bar, keyboard, system sheets), through `Appearance.setColorScheme`.
    Check the RN version supports it before building.
- **An explicit Dark choice makes the known dark-mode faults easier to find** (the public demo pool,
  white-on-fill buttons), so those fixes come first or alongside.

Each build step needs its own yes.

## 💎 Later — monetization & cosmetics

### Sponsored pools `Feature` `Monetization`
- **Is:** For self-directed designed pools using the pool-payment model, let "ultra" / paying pools be marked as **sponsored** and pinned to the top of discovery. `#Monetization`
- **Touches:** a `sponsored` flag on pools + discovery sort (pin sponsored to top) + an admin marking path.
- **Audit 2026-07-12:** PARTIAL — the pin-to-top-of-discovery mechanic already ships, but keyed off **branding**, not a `sponsored` flag (`PoolsClient.tsx:289`, `useHomeData.ts:582`). Still need a real `sponsored` flag + paid-tier marking path.
- **Effort:** ~2–3 days.
- **Done when:** a pool can be marked sponsored and reliably appears pinned at the top of discovery.

### Premium analytics `Feature` `Monetization`
- **Is:** In-depth analytics as a paid premium feature — accuracy trends, H2H records, pick patterns, pool history. Deeper than the free analytics.
- **Touches:** an analytics surface gated behind an entitlement/paywall + the underlying stats.
- **Audit 2026-07-12:** TODO — no entitlement/paywall layer; analytics are ungated.
- **Effort:** large — multi-week; gated on a monetization decision.
- **Done when:** a paying user unlocks richer personal analytics not available on the free tier.

### Character avatars + cosmetics IAP `Feature`
- **Is:** Long-term play — a Bitmoji-style character system plus an IAP cosmetics economy (tunnel themes, walkout animations, victory celebrations).
- **Touches:** character rendering + IAP (App Store / Play billing) + cosmetics catalog.
- **Audit 2026-07-12:** TODO — no IAP/cosmetics/character code; also gated on the (unbuilt) Avatars v1.
- 🟡 **THE CHARACTER HALF IS BUILT AND IS A BETA ON THE PROFILE PAGE, 2026-09-26. The cosmetics/IAP half is untouched and still gated.** The 2026-07-12 audit line above ("no character code") is superseded: there is a flat-2D vector character system — 25 hair styles, 15 skin tones, expressions, glasses, earrings, facial hair with its own colour, garments and a shirt colour — composed at render from a **~325-byte config**, never stored as an image, so fixing an asset updates every avatar that was ever built. ⭐ **Three compositors must never drift** (`lib/avatar/compose.ts`, `assets/character-base/nano/compose.py`, `builder-template.html`); `scripts/verify-avatar-parity.mjs` proves it at **420/420 byte-identical** and is the guard to run after any compositor change. The seven-step picker is `components/avatar/AvatarBuilder.tsx`, shared by the admin tab and the member route.
- ✅ **147 — APPLIED to production 2026-09-26** (`lib/migrations/147_a_member_builds_their_face.sql`). Adds `users.avatar_build jsonb` plus a shape-and-size CHECK (`jsonb_typeof = 'object'` and `length(::text) <= 2048`; the real config is ~325 bytes). Verified after apply: column `jsonb`/nullable, CHECK predicate exact, **4,839 users / 0 builds**, and the predicate exercised as a pure expression — a real 209-byte config passes, `null` passes, an array is rejected, a 10 kB payload is rejected. Then driven end to end against the live row: saved, reloaded, round-tripped (`build_bytes: 290`, `stores_background: false`).
  - ⚠⚠ **NOT called `avatar_config`, deliberately.** That name is reserved for EQUIPPED, PAID cosmetics — which is this item. Migration 145's `guard_users_privilege_columns` is a **deny-list of four columns**, so any column added to `public.users` is member-writable from the browser by construction. That is correct for a cosmetic a member simply chooses, and **wrong for one they buy or earn**: anything stored inside this JSON is invisible to that trigger. When the gate opens, an entitlement must be its **own column**, never a key in here.
  - 🆕 **Superseded 2026-10-09 by migration 183** (written and verified in a rolled-back transaction, **not yet applied**). Ownership lives in `avatar_asset_grants`, its own table with its own policy; a trigger on `users` refuses any unowned gated asset in `avatar_build`, for every role; a revoke takes it off the face. So the `avatar_config` reservation is **retired**: an owned item is equipped in `avatar_build` under the lock. Ryan approved this as an amendment to MONETIZATION_V2 rule 17. Built for a one-off gift; earned and paid items reuse it, each behind its own pass through Decision 8. Plan: `drafts/2026-10-09_avatar_asset_grants_plan.md`.
  - ⚠ **`background` is NOT stored.** The avatar's ground IS `users.avatar_colour` (migration 146's whole reason), so it is derived at render via `avatarBackgroundFor(avatarIndexFor(...))`. Storing a hex would be the same fact in two columns, free to disagree — and the disagreement would show as a member whose avatar and duel glow are different colours. ⚠ Known consequence, accepted: the builder's colour step converts a member from **hashed to PICKED**, and `duelColourIndices` gives priority to whoever picked — so on a clash their opponent now moves instead. Fires only on a clash.
  - ⚠ **Beta scope is the profile page ONLY**, and the branch is the gate — this is on `Development`, not deployed to production, and there is no per-feature flag in this app. ✅ *Stale, corrected 2026-10-04: the member builder (`4b0f1ba4`, `app/profile/avatar/`) is on production since 2026-09-27 20:33Z (`dpl_9bCps3qT…`). In the app, faces went beyond the profile page in the runtime-1.2.0 OTAs from 2026-09-28: home cards, Showdown, leaderboards and the members tab. On the web, `MemberAvatar` is still referenced only by `AvatarCard`. Whether the level-of-detail concern below was answered for the app's leaderboards is not checked here.* Measured reason it is not on a leaderboard: the asset bundle is **169 kB gzipped**, compose is **0.8 ms**, but one composed avatar is **15–66 kB of SVG**, so 50 rows is ~3.3 MB of DOM. That needs a level-of-detail strategy which does not exist. `components/avatar/MemberAvatar.tsx` is progressive and **never throws** — it renders initials until the art arrives, and forever for a member who never built a face.
- **Effort:** large — months; gated on Avatars v1 adoption + a Phase-2 monetization decision.
- **Done when:** *(gated — not scoped until the gate opens)*.

---

## 🧰 Streamlining & tech debt (background)

### Bounded reads & server-side aggregation (app-wide) `Infra`
- **Is:** Background "simplify how the app pulls data" cleanup. Many screens fetch large, unbounded row sets to the client and compute a small summary in JS — risking silent truncation at PostgREST's 1000-row cap and wasting egress + CPU. Move the work into the database. **Excludes scoring** (shadow engine owns that).
- **Touches:** the anti-pattern is an unbounded `.in('col', [manyIds])` with no `.limit()`/`.range()`. Sweep (2026-07-10): **161** `.in()` reads on web vs 53 bounded; **30** vs 7 on mobile. User-facing candidates first: mobile `useHomeData.ts`/`usePoolBanter.ts`/`useMatchDetail.ts`/`useActivity.ts`; web `dashboard`/`pools`/`leaderboard`/`activity`/`poolData.ts`/`entryAnalytics.ts`/`profile`. **Skip** scoring + admin one-offs. Fix menu: RPC + window function, view, precomputed columns, or `.range()` pagination. Do **not** raise `max-rows`.
- **Audit 2026-07-12:** the first, confirmed instance (mobile pool-card in `useHomeData.ts`) is **still unfixed** — nothing from this sweep has landed yet.
- ✅ **First landings, 2026-07-26 (local, uncommitted):** the `match_conduct` family — 13 of 14 unfiltered whole-table reads now scoped and paginated via `lib/matchConduct.ts` — plus `predictions` narrowed to its 8 used columns and three unscoped `teams` reads filtered. That is this sweep's exact anti-pattern, and it was **live inside the scoring engines**. See *⚡ Performance & caching*. `useHomeData.ts` is still unfixed.
- **Effort:** ongoing/background — ~0.5–1 day per site.
- **Done when:** no user-facing screen depends on an unbounded multi-row fetch; re-running the sweep shows hot read paths are all bounded or DB-aggregated.

---

## 🧹 Housekeeping

### iCloud corrupts the local checkout `Infra`
- **Is:** The repo lives in iCloud-synced `~/Documents`, which corrupts build artifacts, spawns `" 2"`/`" 3"` duplicate files, and can even flip a byte in tracked source.
- **Touches:** local dev environment only. Workaround: diagnose build artifacts via a clean `npm ci` in a throwaway worktree first; scan `git diff` for null bytes before committing.
- ⚠️ **Audit 2026-07-12:** the hazard is **live right now** — duplicate `.git/index 2` / `.git/index 3` and `.next/* 2` files are present on disk.
- **Effort:** ~1 hour — move the repo off iCloud.
- **Done when:** the working copy lives outside iCloud sync and phantom build failures stop.

---

## 📎 Reference docs (architecture deep-dives, not backlog items)

- `drafts/2026-07-02_shadow_engine_audit_report.md`
- `drafts/2026-07-05_match_status_display_plan.md`
- `drafts/2026-07-09_scoring_table_architecture_deepdive.md`
- `drafts/2026-07-19_caching_infrastructure_plan.md` — the caching *layer* design; superseded in scope by the two below, still valid as the layer sketch.
- `drafts/2026-07-26_performance_optimization_audit.md` — measured baseline + the four tiers of waste (*⚡ Performance & caching*).
- `drafts/2026-07-26_caching_strategy.md` — layer-by-layer strategy, the pool-size distribution it rests on, and the settled decisions.
- `drafts/2026-07-26_analytics_parity_result.md` — the parity failure and the two-writer root cause (**R13**).
- ~~`drafts/M4_read_path_flip.md`~~ — ⚠️ **missing from the repo** (referenced by *Leaderboard precompute* but never created / was removed — recreate or drop the reference).
