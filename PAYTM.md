# SafarBook 5.3 • Connect checkout

## Run locally on Mac
Use Node 24 and npm. Extract the private archive and open Terminal in its folder.

```bash
npm ci && npm test && npm run build && npm run dev -- --open
```

This copy contains .env.local pointing at your existing Supabase project. Real edits from localhost affect that project. Keep the ZIP private. Use a test project for isolated checks. No merchant key belongs in Vite, a browser, SQL, Git, screenshots or chat.

## Upgrade from 5.2
1. Back up first. Check migration 014 is installed. Run supabase/migrations/015_paytm.sql once in Supabase SQL Editor. If already on 015, compare the installed version before making changes. Never rerun schema.sql on your live project.
2. Run bash scripts/push-connect.sh from this folder. This clones jalwanshi/CBK main to a temporary directory, copies a fixed file list, tests and builds. Review the staged changes, especially if main contains edits since 5.2. Type PUSH to publish. It does not copy .env.local. Keep your existing four VITE settings in Vercel. Wait for deployment.
3. Open More → Online bookings → Payments. Copy the correct business owner's UUID. Keep the website profile, UPI ID, rates and fleet configured. Manual UPI works without a Paytm merchant. The customer submits the required UTR. The owner must check the bank credit and amount before accepting.
4. For automatic UPI, use that operator's Paytm Payment Gateway MID and merchant key with UPI enabled. Verify the merchant's settlement account and charges with Paytm first. Use each operator's own MID. The merchant mapping determines who receives funds. Public website links must use the exact same HTTPS origin as the return site.
5. With the Supabase CLI signed in, run bash scripts/setup-paytm.sh. The target is ashthrbatpswvqldpqmv. Enter the public Vercel origin without a path, owner UUID, STAGE, test MID, DEPLOY and the hidden test key. The script changes project secrets and deploys paytm and map-checkout. Keep GEOAPIFY_API_KEY configured. Check the owner and MID before running the generated mapping SQL in SQL Editor. Enable the switch in Payments. The switch is initially off. Stage shows a test choice on this operator's site, so use a dedicated test operator.
6. Alternative dashboard setup for unsupported key characters. Set PAYTM_SITE_URL and SB_PAYTM_STAGE_<MID> (replace the entire placeholder with the exact MID, use SB_PAYTM_LIVE_<MID> for production) as Supabase Edge secrets. Deploy both functions with the flags in the script. Use the SQL template in that script with your checked UUID, MID and environment stage or live.
7. Configure payment status webhook in Paytm for the relevant environment using https://ashthrbatpswvqldpqmv.supabase.co/functions/v1/paytm/webhook . The server sets the /paytm/callback return URL. Both endpoints expect signed form POSTs. The public functions require no Supabase login. The server verifies the signed Paytm order status before posting a payment.
8. Optional backup check after deployment with pg_cron and pg_net enabled. Run supabase/enable_paytm_cron.sql once. It checks up to ten pending orders per minute for the first 24 hours, less often after 15 minutes. Monitor function usage and unresolved orders. Change the embedded project URL and vercel.json policy if using another project.

## Acceptance checklist
- Scan the booking QR on a phone. Select dates, available car, map pins, journey type and details. Check 150 km each way at ₹10/km plus ₹2,000 gives ₹5,000, advance ₹250, estimated balance ₹4,750.
- Choose Paytm TEST explicitly. Save the private tracking link before redirect. Check success, failure, back, refresh and interrupted return in the same browser. Staging must never create a real booking or payment. Manual UPI remains a real transfer even in stage.
- Check manual UPI on a separate hold. Verify a missing UTR is blocked and the owner must review. Never pay twice for a pending order. A late success or amount mismatch needs operator review. Issue any refund via Paytm first, then record the reference in Payments. The app does not transfer refunds.
- For production, first finish staging and verify real credentials, allowed domain, callback, webhook, transaction limits and settlement. Repeat setup with LIVE credentials, run the new mapping and re-enable the switch. Verify one authorized payment and refresh twice. Confirm one booking, one advance, receipt, remaining balance and merchant settlement. Keep old keys available while reconciling pending orders. To stop new Paytm orders turn the switch off.
- Local checks use a simulated gateway. Run npm run test:db, then npx playwright install chromium and npm run test:connect. With Deno 2 installed run npm run test:paytm. External merchant checkout and live settlement require your own testing.
