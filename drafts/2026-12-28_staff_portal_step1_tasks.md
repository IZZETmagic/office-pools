# Staff portal, step 1: sign-in, search and read-only pages — task list

> **For agentic workers:** superpowers:executing-plans, task by task.

**Goal:** `sportpool.io/staff`: sign in, find a person or pool, look at it. Nothing can be changed from it.

**Spec:** `drafts/2026-12-28_staff_portal_plan.md` (approved by Ryan, 28 Dec 2026) and the mockup beside it.

**Architecture:** a client shell at `app/staff/[[...path]]` calls `app/staff/api/**`. Every route is wrapped in `staffRoute()`, which runs the gate, then one read function in `lib/staff/read/`. Reads use the service-role client and the readers the player pages already use, so points and places match what members see.

## Global constraints

- No database change applied, no push, no email or code sent, no account made without Ryan's own yes.
- Picks are hidden until their deadline: "In" or "Missing", never the pick.
- Last Man Standing never shows a place. League places are read, never worked out.
- Labels and values only. SportPool design system, light and dark, 390 and 1440 wide.
- No member's name or email in a web address, a log summary or a file in this (public) repository.

## Choices made while writing this

- Reads are TypeScript, not one SQL function per screen: the scoring readers already exist there. Only the search is SQL.
- No trigram index: `staff_search` compares letters exactly, and 4,854 people take a few milliseconds.
- Search is a POST, so an email address never lands in a web address or a request log.
- `staff_log` stores links, not names. Deleting an account leaves "Deleted account" behind.
- Refunds, Purchases, Reports, Broadcast, Finance, Dashboard, Health and Staff aren't in the menu until they're built.

## Review focus

1. A session older than an hour: the refreshed sign-in has to be saved, or staff are signed out at random.
2. A person whose profile email differs from their sign-in email (19 today): both are shown.
3. A pool that's never been scored, or with nobody in it.
4. A matchweek with a postponed match and no score.
5. Two entries in one pool for one person.

## Tasks

- [x] 1. Migration 227: `staff`, `staff_log`, `staff_notes`, `staff_search`, `handle_new_user` skips staff
- [x] 2. `lib/staff/gate.ts` (`checkStaff`, `requireStaff`), `session.ts`, `log.ts`, `route.ts`; tests for each refusal, and the source test over every route file
- [x] 3. Sign-in: email, code, authenticator (first time and after), sign out; `scripts/add-staff.ts`
- [x] 4. Reads: search, home, person (+ messages, history), entry, pool (+ members, design, history), activity; tests for picks, places and empty cases
- [x] 5. Shell and screens in `components/staff/`; `/staff` has no player header, footer, presence or Google tag
- [x] 6. `/dev-harness/staff` with made-up people; every page at 390 and 1440, light and dark
- [x] 7. Migration tried on a throwaway PostgreSQL 17 on this Mac, twice over, with made-up rows (not on the live database: even a rolled-back change locks `users`, `pools` and `pool_entries`); tests, type check, lint, build

## Result (28 Dec 2026)

Built and committed on `claude/staff-portal`. **Not pushed. 227 applied to the live database 28 Dec 2026 (Ryan's yes). One staff account.**

- Read against the live data, changing nothing: 41 pools of every game, 76 entries, 25 people. No failures; totals and places agree between pool and entry pages; 63 weeks compared with their deadlines, none shown early.
- That check found a bug the tests couldn't: two links join `pools` and `crews`, so the pool read must name one (`crews!crew_id`).
- After 227: `staff_search` works on live data (under 0.25 s), and signed-out callers are refused on all three tables and the search.
- Not tried yet, because they need a staff account: a real sign-in, and the log being written.

Before it can go live: Ryan pastes the sign-in email into Supabase (`staff-sign-in` in `lib/email/supabaseAuthTemplates.ts`), and says yes to a push. The first super admin was added 28 Dec 2026.

## If a super admin loses their authenticator

Only on that person's own request, confirmed with them outside the portal:

1. In Supabase, open Authentication → Users, find their @sportpool.io account and remove its authenticator (MFA) factor. Leave the account and its `staff` row alone.
2. They sign in again with a code by email, and the portal asks them to set up a new authenticator.

Lost the mailbox too: get the mailbox back first. The email code goes nowhere else.
