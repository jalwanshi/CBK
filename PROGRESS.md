# SafarBook V5.2

- Updated More, Settings, directories, account totals, calendar, profile, booking progress, booking actions and receipts. Added vehicle and route lookup, shared decision sheets and localized labels. Connect and the original navy and gold theme are included.
- Checked the production build, 103 unit tests, local database fixtures and simulated guest and owner checkout. Browser layout checks use synthetic data with no real transactions.
- Next, follow START-HERE.md and verify installed PWA behavior and receipt printing on real devices. No new migration for the UI.

# SafarBook v0.5.0

Read [START-HERE.md](START-HERE.md) first. Existing users with owner controls and push should apply 007 only. Its checks run on server writes as well as offline replay. No records are voided by installing the migration. Includes mobile permission setup, map picker, reminder source, booking confirmation without invoice allocation, separate final issue and printing, owner correction for eligible early invoices, closed trip guards and collection reporting. Previous release notes follow.

# 0.4.1 · Map button visibility

Step 3 now places Plan on map immediately below the section title, above journey type and vehicles. Without the key, tap for configuration help. The keyless visibility check passed at 320, 375, 414 and 840 px. Test with node tests/map-entry.mjs. Configure the restricted Geoapify browser key to check real routes.

# 0.4.0 · Map booking

Implemented the optional Leaflet picker, Geoapify India search and reverse lookup, routing, map-aware drafts, saved pins, on-device favourites and external directions. Added tests for persistence through save_trip_v4, distance and route parsing, cancellation, history, simulated GPS and two-way KM. Build, 102 unit tests, 76 UI checks, database suite, deployment paths and mock map workflow passed. Run tests/map.mjs with Chromium installed. Next, configure the restricted browser key, deploy, and check real location precision and map coverage on owner devices. No live deployment or SQL changes.

# 0.3.0 · Home and notifications

Navy and gold Home, seven date links, trip actions, reduced-motion support, private Web Push payloads and optional Supabase scheduler are packaged. Checked the production build, 99 unit tests, booking flow, owner controls, an isolated database upgrade, reminder rules, Deno encryption with a mocked endpoint and Chromium service worker routing. No live deployment. Physical iPhone and Android lock-screen delivery remain unverified. Follow SETUP-PUSH.md, test a synced trip, tap its alert and verify removal on each phone.

# SafarBook · Owner controls and mobile UI · 18 December 2026

Start with START-HERE.md. Core V4 is unchanged. Owner actions use the separate 005 migration. This is a source handoff. The live database, Git repository and deployment have not been modified.

## Navy and gold theme restoration

Restored the original shared palette, sign-in artwork, browser theme and installed-app colors from SafarBook-UI-Update.zip. The latest booking layout, motion, money logic, owner controls and migration 005 stay in place. See docs/SafarBook-Navy-Gold-Prompt.txt for the matching design brief. No additional SQL is needed for this visual update. If 005 is already installed, skip the database upgrade.

Check both appearance modes in Settings. Switch between Light, Dark and System, open New Booking and confirm the gold button stays legible. Use a sample booking on staging to check the green tick. Refresh a previously installed PWA online and relaunch it after the service worker updates. Keep unsynced data intact.

## Current implementation

- A route-first dashboard, vehicle thumbnail and registration, payment overview, booking agenda, archive tab, compact six-step form and a gold create button. The form locks while saving and shows a green check and sparkles on a newly confirmed online booking. Draft, offline and edited records use separate states.
- Restored light and navy theme tokens, original day and night Ayodhya sign-in artwork, transitions, reduced motion, scoped mobile pinch handling, localized owner actions and safe-area spacing. Account, calendar, document and settings screens retain their existing business workflows and some prior layouts. This is not a claim that every visual detail in the master prompt has been implemented.
- Cancel uses the existing settlement flow. Archive preserves commitments and money. Permanent delete uses an online owner check, itemized review, reason, acknowledgement, typed reference and a short-lived single-use ticket. Protected invoices and corrections block the whole deletion. Private markers block replay by ID and submission key in the same database.
- Public bill rendering treats missing or malformed payloads as unavailable. The fare payment label now includes payments received after the advance. Fare, tax, reporting functions, package lock and previous migrations are unchanged.

## Local verification

Node 24, synthetic records, no production credentials. Browser workflows use intercepted responses. SQL tests run independently in PGlite with simulated auth claims. Run the browser checks sequentially with Playwright Chromium installed.

```sh
npm ci
npm run build
npm test
npm run test:db
node tests/deployment.mjs
npx playwright install chromium
npm run test:ui
npm run test:workflow
node tests/owner.mjs
```

- Production build, PWA generation, deep links, 99 unit tests and 76 Chromium shell/layout tests passed. Browser route smoke checks used all 19 current route patterns, with sample data or empty states. They do not cover every action on every route.
- Local database checks included repeated migration, direct delete rejection, archived reservation conflicts, restore, cancellation with ₹200 retained and ₹300 due, stale review, rollback on injected failure, replay, owner isolation, document and adjustment protection. Removing a test trip reduced receipts by ₹500 and expenses by ₹320.
- Owner UI checks covered list actions, archive and restore, an issued bill, stale login prompt, the two confirmations and list refresh. Six-step booking and confirmation were exercised in Chromium, WebKit and Firefox. At 414 × 896, a ₹4,500 sample with ₹500 received showed ₹4,000 pending. A second submit was blocked while saving. The same flow with reduced motion displayed the completed check without a particle animation. A separate sample A4 bill with another ₹1,000 received showed ₹3,000 due.
- Hindi and Hinglish smoke checks at 320px covered home, vehicles, calendar and bookings. The visual evidence bundle contains browser renders. They are not physical iPhone captures.

## Before using real data

1. Test 005 on a backed-up staging copy. Verify owner sign-in, migration capability and actual Supabase access rules. Try cancellation, archive and restore. Test deletion only on disposable records. Check the ledger, public links and backup behavior after refresh.
2. Test on real iPhone Safari, installed PWA and Android. Check a focused input, keyboard, safe areas, orientation, back navigation, scroll, pinch, reduced motion, offline submission and reconnect on multiple devices. OS accessibility and browser zoom overrides can still work.
3. Hosted OAuth, live payments or transfers, true simultaneous devices, hardware printing, long multipage invoices, performance under production load and full accessibility review remain open. No real customer message was sent.

---

## Earlier V4 release history


# SafarBook 0.2.0 · 17 December 2026

Read START-HERE.md for the upgrade order, test transactions and expected results. RELEASE.md covers the features, reporting conventions and limits. The original project brief is retained in docs/SPEC.md.

## Completed in this source package

- Transactional booking saves, payment and cancellation fixes, server conflict checks, secondary vehicle support and billing history protections.
- Recovery of queued work, encrypted per-owner storage, manual backup and merge, local snapshots, link expiry and revocation.
- Login redesign, light and dark layouts, form and navigation transitions, button feedback, smaller images, local fonts and split bundles.
- Shared data transport and persistence helpers, regression tests, migration checks and hosting rewrite correction. Phases 11 and 12 are excluded.

## Verification on a separate clean installation

Node 24.24.0 with the included lockfile. Dependencies installed using npm ci --ignore-scripts --no-fund --no-audit. Build and PWA generation passed. The build used no real environment credentials. Rebuild after configuring your own environment.

| Check | Result |
|---|---|
| Vitest | 99 passed in 23 files |
| Playwright Chromium | 76 passed |
| Temporary PostgreSQL via PGlite | Migration and transaction scenarios passed |
| Chromium simulated owner workflow | Booking and local account isolation passed |
| Local route pattern check | App paths and 63 built files passed |

Also applied 004 to a separate local fixture created using the original V3 migration. It retained the original V3 booking date, which could be the migration date. Compare flagged historical dates against customer confirmations before editing them.

## Next verification

Sync the previous installation, back up data, and validate on a staging copy. Test real authentication, vehicle availability, payment reconciliation, receipt sharing and restore using START-HERE.md. Test an installed PWA on the actual phone. No live accounts, deployment settings or remote data were modified.
V5.1 implements free admin controls, approval, app PIN, resumed owner reviews, verified cleanup, receipt restoration and broadcast dispatch. Read START-HERE.md before applying 010. Staging validation remains.

## Connect
Added branded storefronts, holds, manual UTR review, advance ledger, online receipts and invoice links. See CONNECT.md for migration 013, reminders deployment, test steps and limits. No production changes applied.

## V5.2 schedule update
Pickup and end calendars, time validation, duration and availability summary. Build and 103 tests passed. Simulated guest checks covered overnight, month boundary, same-day and checkout. Next check Safari and Android on staging.

## 5.3 • Connect checkout
Added per-owner Paytm UPI, mandatory UTR for manual payments, payment review, tracking and a receipt label. Added migration 015, optional reconciliation and setup scripts. Local build, unit checks, database suite and simulated checkout tests passed. Next, follow PAYTM.md with the operator's test MID before live activation. No remote changes applied.

## 5.4 • Bookings and documents
Updated owner cards, form, booking detail, confirmation, invoice list, invoice, public receipt, payment actions and copy fallback. No change to pricing, SQL or deployed services. On an existing 5.3 installation only the web release is required. Check a booking with an outstanding balance, print and WhatsApp on a phone, and verify a paid invoice. Browser fixture check with npx playwright install chromium followed by node tests/documents54.mjs.
