# SafarBook 5.4

Read PAYTM.md first for the 5.2 upgrade, mobile checkout, merchant setup and GitHub steps. Older notes below describe earlier releases.

# SafarBook V5.2 · 0.5.2

Full private source release for the existing SafarBook Connect app. The ZIP includes your frontend .env.local and points at the existing Supabase project. Keep it private. Use a staging project to test actions that modify records.

## Run locally with Node 24

```sh
npm ci && npm run build && npm run dev
```

Open the Local URL printed by Vite. For an existing installation through migration 014 and map-checkout there are no new database or function changes. For an installation through 013 follow CONNECT.md to finish the map upgrade. Never replay old migrations over an upgraded project.

## Optional GitHub update

From this folder run `bash scripts/push-connect.sh` if jalwanshi/CBK main already contains Connect 013. It clones main into a temporary folder, overlays the listed release files, runs checks and waits for PUSH. Review the diff for local or remote customizations before confirming. It excludes .env.local. A push does not deploy Supabase SQL or functions.

## Quick check

Switch light and dark themes. Use More to search by registration, customer phone and destination. Open the route delete sheet and choose Cancel. Check all four Settings shortcuts. On staging, review a round trip and verify the estimate, advance and balance on its receipt. Confirm that an unverified UTR alone never marks a payment received.

## Historical setup notes
For the Connect update, start with CONNECT.md. The notes below describe the earlier V5.1 base.

# SafarBook V5.1 · 0.5.1

Private upgrade for the existing V5 application. No subscriptions or checkout. Read this before earlier setup notes. The live database has not been changed.

## Safe deployment

1. Sync pending offline work on every device and take database, storage and app backups. First try on a staging project with synthetic records. This private ZIP includes the previous four browser configuration values in .env.local. They point to the existing project. Replace them with staging values before trying destructive features. Keep the ZIP private. Never put a service key or reminder secret in VITE variables.
2. On the old build, sign in with Google as ankitnishad703@gmail.com at least once on the target project. The new migration pins that confirmed Google account's UUID. Never register an alternative admin through the UI. Use Google two-step verification. On a fresh test database run schema.sql and migrations 002 through 009 in order and use the previous client to sign in before 010.
3. In Supabase SQL Editor run supabase/preflight_051.sql. Check verified_google_admin is true. The standard pgcrypto schema is extensions. If pgcrypto is installed elsewhere, align the crypt and gen_salt schema in 010 with your trusted installation before running. Do not change the identity checks. Confirm projects already on V5 have 006 and 007. Run only missing migrations 008_owner_reset.sql and 009_booking_receipt.sql in sequence from supabase/migrations. If you have a customized 009, compare receipt_links_v9 columns before proceeding.
4. Run supabase/migrations/010_control.sql once as the database owner. It installs the private sb51 schema, access gates, server-side MPIN verification, private proof51 bucket, admin RPC, receipt checks and revised cleanup. It starts a 7-day grace period for all previously registered non-admin users. It neither resets nor removes existing bookings. Never re-run 008 or 009 after 010. Do not expose the sb51 schema in the Data API. Recheck the preflight query. All boolean values should now be true.
5. Configure the same allowed Supabase Google redirect URLs for the production origin and the local Vite origin with trailing slash. Use the same browser tab for Google sign-in and callback. This build uses PKCE.
6. In the extracted folder use Node 24 and run

```sh
npm ci
npm run build
npm run dev
```

7. For broadcasts and approval alerts redeploy the reminders Edge Function after SQL installation. Check your CLI project carefully. The example below targets the existing SafarBook production project. Use your staging reference instead when testing.

```sh
npx supabase functions deploy reminders --no-verify-jwt --use-api --project-ref ashthrbatpswvqldpqmv
```

Keep the existing REMINDER_KEY header check, VAPID keys, Vault and cron schedule. Do not create a duplicate cron. The Edge Function accepts POST only with the private scheduler secret. Confirm an enabled test device receives one notification. The SQL migration alone enables the in-app inbox. The reminders function also polls the last hour of notices with per-device deduplication. Delivery depends on permission, provider and device. Do not include sensitive content in broadcasts.
8. Deploy the frontend with the four existing VITE variables on your host, apply the PWA update, and sign in. Use More → Super Admin. To update GitHub, copy this project into a checkout of your existing repository while preserving its .git directory. Review staged files and keep .env.local excluded. No forced push is needed.

## Manual checks

- Admin account opens the overview. A second account cannot open /admin. Submit a business profile and a masked vehicle photo with the displayed reference or business evidence. Review under Users. The code is an application reference. There is no automatic government verification. Clear reviewed evidence after deciding. A signed image link lasts 60 seconds.
- Previous users see a verification banner. The deadline is calculated from installation. After expiry they can see existing records and finish an ongoing trip subject to feature restrictions. Use Approve, Ask for changes or Allow 7 days as appropriate. Closed mode restricts new app accounts. It does not disable Google auth registration on Supabase.
- Defaults are manual review, unrestricted quotas and free access. Account limits count stored vehicles and all bookings including archived. Global and per-user restrictions apply to database writes. Dependent operations can be restricted together. Some UI actions remain visible and show the server denial on submission. Force sign-in blocks previous OAuth sessions on protected business operations. The app checks access periodically, on resume and on reconnect. It does not remotely erase offline data or invalidate every Supabase refresh token.
- Settings → 4-digit MPIN → Set PIN. Set it within five minutes of Google sign-in. Full reload or five minutes in the background triggers app lock. Five failed PINs cause a 15-minute cooldown. Recovery requires a new Google login. This is an online screen lock. It does not encrypt an existing authenticated session or replace MFA. Offline launch is limited to recently approved non-admin users without MPIN, with cached access up to 24 hours.
- Use a dummy completed booking. Manage booking → permanent delete → review → Erase booking & history. If asked, sign in again within five minutes in the same tab. Check the exact booking and owner. Confirm the records, wait 20 seconds and type the random phrase within three minutes. The final action is never automatic. A new login from a different account, browser or PWA window cannot resume the same tab's stored intent. Reopen the review manually in that case.
- This operation removes linked live trip records, payments, expenses, corrections, invoices and matching history. Keep required financial copies. Cross-linked records, pending sync and refund cases can be blocked. Customer and vehicle masters stay. Minimal anti-replay identifiers and security events stay. Exported files, separate storage photos, external copies and other devices' caches may remain. Do not test on genuine financial records.
- Reset my account retains the login, verification, security settings, support and administrative records. It clears the business profile, business tables and current local vault, then attempts account media removal. A partial media cleanup shows a warning. Recheck the server and another device on a staging account.
- Review the private proof, accounts, controls, support, usage, login, broadcasts and error events with two test accounts. Admin and some new screens are English-first. The dashboard covers database size, device count, last push acceptance, usage, recent 200 events and 200 open tickets. It is intended for the current small deployment. No provider-wide quota dashboard or general server log ingestion is included.

## Local tests

```sh
npm test
npm run test:db
node tests/database/control.mjs
node tests/push.mjs
npx playwright install chromium
node tests/admin.mjs
npm run test:workflow
```

The browser checks use mocked Supabase responses. PGlite tests use local fixtures with simulated identity claims. Verify production migrations, private storage, OAuth, native iPhone PWA behavior and real push on staging before launch. Restore a verified backup if rollback is needed. Replacing only the frontend does not remove database access rules.
