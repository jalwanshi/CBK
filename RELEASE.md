# SafarBook v0.5.0

Read [START-HERE.md](START-HERE.md) first. Existing users with owner controls and push should apply 007 only. Its checks run on server writes as well as offline replay. No records are voided by installing the migration. Includes mobile permission setup, map picker, reminder source, booking confirmation without invoice allocation, separate final issue and printing, owner correction for eligible early invoices, closed trip guards and collection reporting. Previous release notes follow.

# SafarBook 0.4.1

The map entry now appears above the journey type selector even when no map key is configured. See the map guide to activate routing.

# SafarBook 0.4.0 · Maps

The booking wizard supports pins, GPS, manual addresses, stops, route reversal and one-way driving estimates. Saved coordinates are included in the existing pricing snapshot. Add the restricted public browser key as described in [the map guide](SafarBook-Maps-Roadmap.md). Existing notifications and manual booking remain available.

# SafarBook 0.3.0

Home adds a seven-day calendar, trip countdown, animated routes, touch feedback and a day or night empty view. Settings include device registration, test and removal. See [SETUP-PUSH.md](SETUP-PUSH.md) for optional migration 006, Edge Function, Vault, Cron and Vercel setup. Existing booking controls remain in place.

# Owner controls update

See [PROGRESS.md](PROGRESS.md) for the current feature set and [START-HERE.md](START-HERE.md) for the 005 upgrade. The notes below describe the earlier core release.

# SafarBook 0.2 · Release notes

The existing React application, branding and Supabase backend are retained. Tender management and optional integrations in phases 11 and 12 are outside this release.

## What changed

- **Bookings and payments** use save_trip_v4 for a transactional customer, booking, fleet assignment, initial fee and advance. Failed transactions roll back. Requests carry retry keys. The server validates the owner, slot, payment direction, linked invoice, and reversal. The cancellation path records the refund once. V2 upgrades retain historical dates and initialize the next booking number. Already migrated V3 dates are flagged for human comparison rather than rewritten.
- **Calendar and trips** include secondary vehicles in conflicts and filter results. Changes to the main booking update assignment times. New bookings support local journeys and optional times. A cancelled vehicle is released. The database rejects conflicts even if an older screen showed availability.
- **Accounts** ignore reversed transactions and their reversal entries. Payment breakdown shows receipts, refunds, expenses and net movement by method. For a multi-car booking with one combined price, vehicle report amounts are split equally, with rounding allocated to the primary vehicle. Expenses remain on the recorded vehicle. Customer totals stay unchanged. This allocation is a reporting convention. Individual negotiated rates and per-car journey records are not part of this model.
- **Offline mode** stores per-owner, encrypted IndexedDB drafts, queued actions and previously fetched database responses. Queue writes use browser locks when available. Failed requests remain visible and block later replay so a settlement cannot overtake a missing advance. Replay runs when the authenticated app starts or reconnects. Offline edits, starts, reschedules, cancellations and settlements are requests pending server confirmation. Refresh after sync. Cached data may be stale. The app cannot guarantee new logins, uncached screens, expired sessions, background sync or issuing a final invoice without a connection. Never promise a vehicle from a queued booking before server confirmation.
- **Security and recovery** add owner-scoped encrypted records, protected payment history, restricted audit log changes, safer public receipt responses, revocable links and 30-day expiry. A link still grants access to customer-facing invoice details. Share only with the intended recipient. Device storage protects against accidental cross-account reads, not a compromised browser. Auth sessions remain managed by Supabase.
- **Backup** covers all 13 business tables. CSV exports use actual returned columns and omit public tokens. The portable encrypted JSON file includes currently referenced profile, vehicle and expense media. Automatic local snapshots retain seven days with activity, without images. They run when the app starts online or reconnects. They are local copies, not independent cloud backups. The internal replay log and unsynced drafts are excluded. Restore adds missing records for the same owner, preserves existing IDs and only advances counters. Restored bill links are disabled. Media uploads are separate and never overwrite existing files. Review the skipped count. A merge cannot undo edits to existing rows.
- **UX and speed** include day/night mobile and desktop sign-in, local fonts, compressed WebP assets, clearer CTAs, accessible zoom, reduced motion, route and step transitions, limited initial list rendering and chunked database reads. Reads are still aggregated in the browser. Very large businesses should benchmark report queries and backup size on their real devices.
- **Alerts** support 12 h, 6 h, 3 h, 1 h and 15 min departure windows, plus overdue reminders. They depend on browser permission and an active online app. Leave the app open. WhatsApp sends remain manual.

## Verification

Run these commands from the project root after npm ci. Stop local servers on ports 5174 and 5191 first. The browser tests use Playwright Chromium. An installed compatible browser can also be supplied via CHROMIUM_PATH.

```sh
npm run build
node tests/deployment.mjs
npm test
npm run test:db
npx playwright install chromium
npm run test:workflow
npm run test:ui
```

The database suite runs in a temporary PGlite database with stubbed Supabase auth and storage schemas. It covers legacy migration, number allocation, refund, overlapping cars, retries, rollback, rescheduling, reversal, expense recovery, settlement, link revocation and backup merge. The browser workflow uses local fixtures for login state and database replies. It checks protected screens, booking entry and local account isolation. Responsive checks cover login, design samples and the navigation shell in both themes. These tests do not establish production readiness for a specific hosted project.

## Remaining limits

Live Google OAuth, real Supabase policies, device storage quotas, Android installation, physical printer output and production deployment require live validation. No live system has been changed. Separate vehicle-specific pricing and settlements, server-scheduled push, a complete offline database replica, cross-device alert history, a separate app PIN, biometric unlock, daily cash closing, automatic bank verification and a complete rewrite of every large screen are not included. Some existing labels and error text remain in English. Legacy records with ambiguous history require review. Run the checks in START-HERE.md on a staging project first.
