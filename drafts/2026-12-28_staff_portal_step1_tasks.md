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

- [ ] 1. Migration 227: `staff`, `staff_log`, `staff_notes`, `staff_search`, `handle_new_user` skips staff
- [ ] 2. `lib/staff/gate.ts` (`checkStaff`, `requireStaff`), `session.ts`, `log.ts`, `route.ts`; tests for each refusal, and the source test over every route file
- [ ] 3. Sign-in: email, code, authenticator (first time and after), sign out; `scripts/add-staff.ts`
- [ ] 4. Reads: search, home, person (+ messages, history), entry, pool (+ members, design, history), activity; tests for picks, places and empty cases
- [ ] 5. Shell and screens in `components/staff/`; `/staff` has no player header, footer, presence or Google tag
- [ ] 6. `/dev-harness/staff` with made-up people; every page at 390 and 1440, light and dark
- [ ] 7. Migration tried inside a transaction that's rolled back; tests, type check, lint, build
