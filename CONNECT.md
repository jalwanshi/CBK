# SafarBook Connect

## What the customer sees

1. A permanent website QR opens the operator's page without an account. The business supplies the public logo, name, phone, routes, fleet and terms. Keep the same production domain for printed QRs. The website QR and the payment QR serve different purposes.
2. Choose one way or round trip, a published route, pickup time and estimated end time in IST. For a round trip the end time is the return to origin. Book 45 minutes to two years ahead for up to 30 days.
3. Choose a free car, add contact and address details and optionally pick map points with Geoapify. The operator's published distance determines the estimate. Map points guide pickup and drop. No free-form route pricing.
4. Accept terms. The server rechecks the quote and holds the vehicle for ten minutes. Save the private tracking link before switching to a payment app.
5. Pay the displayed 5% directly to the merchant UPI ID. Check the bank payee. UPI intent, QR and copy-ID options are provided. Device and bank support vary. Submit the mandatory 12-digit numeric UTR. A cropped proof image is optional.
6. An on-time submission extends the hold to 30 minutes from submission. Late submissions go to review without extending the hold. Reviewers can request a corrected UTR, decline an unpaid request, flag a dispute or log a refund already made separately. These actions release the hold. Do not pay twice.
7. The operator checks the actual bank credit, amount, UTR and payer. Confirmation rechecks availability and creates a booking, vehicle assignment, adjustable advance, receipt and audit entry together. The customer can refresh the tracking page or receive the link via WhatsApp. Notifications go to subscribed owners only.
8. After actual start and completion, approve the final fare and issue the invoice in SafarBook. The status page links to the issued invoice while valid. The receipt and issued invoice each use the existing 30-day link validity. Tracking expires 30 days after scheduled end. Keep links private.

## Example

| Ayodhya to Lucknow | One way | Round trip |
|---|---:|---:|
| One-way route distance | 150 km | 150 km |
| Chargeable route | 150 km | 300 km |
| Distance at ₹10/km | ₹1,500 | ₹3,000 |
| Base charged once | ₹2,000 | ₹2,000 |
| Estimate | ₹3,500 | ₹5,000 |
| 5% advance | ₹175 | ₹250 |
| Due if unchanged | ₹3,325 | ₹4,750 |

The server rounds the quote and advance to paise. Online estimates use base plus distance only. Specify extra charges and cancellation policies before publishing. The final invoice uses approved charges and the payment ledger. If the approved total is ₹5,200 and only ₹250 was credited, the balance is ₹4,950.

## Upgrade an existing installation

1. Sync offline work and back up Supabase. Confirm migrations through 012 are installed. Run only missing migrations in order. For a 012 installation, run supabase/migrations/013_connect.sql once in the Supabase SQL Editor. Test on staging first. Keep production credentials out of Git.
2. Use Node 24. Keep your existing Vercel VITE variables. The private ZIP includes the existing four browser variables in .env.local. Keep this ZIP private. Never upload the ZIP to a public repo.
3. For the existing reminders deployment, run the following from the extracted folder after installing SQL. Preserve your existing secrets and cron.

```bash
npx supabase functions deploy reminders --no-verify-jwt --use-api --project-ref ashthrbatpswvqldpqmv
```

4. Use the following in the extracted directory.

```bash
npm ci
npm test
CONNECT_TEST=1 node tests/database/control.mjs
npm run build
npm run dev
```

5. Run bash scripts/push-connect.sh for the existing GitHub project. It clones main, replaces the listed files in that copy, tests and builds with the repo dependencies and asks for PUSH. Review differences before confirming, especially if those same files have newer changes. It excludes .env.local. Vercel needs a connected GitHub repo and production environment variables.
6. In Profile set business name, contact and merchant UPI. Set base and rate in Vehicles. Open More → Online bookings → Website. Add logo, select cars, enter routes and distance, provide terms, then Save & publish. Preview and download QR only on the permanent HTTPS domain.

## Acceptance checks

Use a staging merchant and controlled test data. Check both prices above on a phone and desktop. Try overlapping dates, an expired hold, invalid UTR, duplicate UTR, a correction and a late credit. Confirm the bank independently before approving. Check Calendar, Accounts and receipt. Complete the trip and verify only one advance appears on the issued invoice. Confirm delivery on a subscribed phone after deploying reminders.

## Operational limits

No bank API, automatic reconciliation or automatic refunds. Rate limits by phone and car, duplicate checks and expiring holds reduce abuse. There is no CAPTCHA or phone OTP. Monitor before a broad public rollout. Unsubmitted holds are cleaned up on subsequent holds after seven days. Submitted records remain in the private schema, proof is cleared on confirmation, decline or recorded refund. Back up the database including sb51. The existing app JSON export does not include website settings and pending requests. Owner reset clears these with the profile. UI copy for the new screens is English.
