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
