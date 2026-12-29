# Staff portal, step 2: reports and actions — task list

**Goal:** staff can act from `/staff`: handle reports, and change a person, pool or entry.
**Spec:** `2026-12-28_staff_portal_plan.md`, step 2, and the mockup beside it. Then stop.

## Rules

- Nothing goes live and no database change is applied without Ryan's own yes. No email is sent as a test.
- Log first: `act()` writes the staff log, then does the work. No log, no action. If the work fails, a second line says so.
- Refuse what can't work **before** logging, with a sentence staff can read (`Stop`).
- Player routes and staff share one function wherever both do the same thing.
- A staff member isn't a player. Their id never goes in a column that points at `users`.

## Settled first

| Tool | World Cup pools | League pools | Decision |
|---|---|---|---|
| Adjust points | `pool_entries.point_adjustment` + `lite_recalc_entry` | That column is never read. The league total has its own `league_entry_totals.point_adjustment`, which every re-score keeps | Built, writing to the right place for each. Left out for Last Man Standing, which has no points |
| Unlock picks | Every World Cup pool is finished | `has_submitted_predictions` is never read; the deadline is what locks picks | Left out everywhere |

## Tasks

1. `lib/staff/route.ts` `Stop`; `lib/staff/actions/run.ts` `act`, `whyFrom`; tests: log fails → work not called; work fails → logged.
2. Shared: `lib/account/deleteAccount.ts`, `lib/pools/removePlayer.ts`, `lib/pools/saveDesign.ts`; the player routes call them.
3. `lib/staff/actions/{people,pools,entries,reports}.ts`, `lib/staff/read/reports.ts`, routes. Support: reports (messages and pages), password codes, notes and flags. Super admin only: everything else that changes something (`routes.guard.test.ts` holds the list).
4. Screens: Reports, a shared pop-up, Actions panels, member menu, design editor, menu count, Home tile. Alert email links to `/staff/reports`.
5. Real SQL on a throwaway database; browser at 390 and 1440, light and dark; tests, types, lint, build.

## Built 28 Dec 2026 (not live until Ryan says push)

- No database change.
- **Unlock picks is left out.** No game still running has picks that unlocking would change.
- **Adjust points** writes `league_entry_totals` for league pools and `pool_entries` for World Cup pools. Not offered in Last Man Standing.
- A message staff remove reads "Message deleted" in the chat: `deleted_by` can only hold a player.
- Checked: unit tests; the real action code on a throwaway Postgres with the live constraints; the new reads on live data, read only; every page at 390 and 1440, light and dark. No email sent.
- Not checked: a password code really arriving (it would send an email), and a real deletion of an account.
