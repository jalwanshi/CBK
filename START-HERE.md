# SafarBook v0.5.0 · Existing project upgrade

1. Sabhi devices par pending offline records sync karein. Backup export kar lein. Purane app ke tabs band karein. Agar pehle se pending settlement hai toh pehle verify karein ki trip start record hua tha.
2. SafarBook Supabase project ke SQL Editor mein sirf `supabase/migrations/007_trip_lifecycle.sql` ek baar run karein. Ye existing 005 owner controls wale project ke liye hai. Agar 006 push bhi laga hai toh use dobara chalana nahi hai. Purane schema aur migrations repeat na karein. Core version 4 rehna expected hai.
3. Extracted folder mein package.json ke saath hidden .env.local maujood hai. Node 24 par test kiya hai. Terminal mein chalayein

```sh
npm ci && npm run dev
```

4. Settings mein v0.5.0 check karein. Production build ke liye `npm run build`. Vercel par wahi chaar VITE variables rakhein. ZIP private rakhein. .env.local gitignored hai. Isse force-add na karein.
5. Background reminder rules ke liye linked SafarBook project se function redeploy karein. Existing secrets aur cron ko retain karein. Target project verify karne ke baad hi deploy accept karein.

```sh
npx supabase link --project-ref ashthrbatpswvqldpqmv
npx supabase functions deploy reminders --no-verify-jwt --use-api --project-ref ashthrbatpswvqldpqmv
```

The function checks its existing private reminder key. No private server keys belong in .env.local. Do not regenerate the existing push keys.

## Purana galat invoice

Booking > Manage booking > Review invoices. Check status, amount, references and original records. If the invoice really was issued by mistake, sign in again when asked and reopen the review within ten minutes. Enter the reason and exact invoice number. Tap Void premature invoice only after verifying the original. The invoice remains in history as cancelled. Its public link stops working. No automatic refund, deletion or fare correction happens. Adjusted, replaced or payment-linked invoices require separate review. Never void a genuine invoice simply to remove a booking.

## Quick checks

- Confirm a test booking. Print confirmation or share its text without creating an invoice. Payment receipts remain separate.
- Start the trip, then approve actual return time and final charges. Review the draft and choose Issue invoice. Printing is a separate action. A full payment is not required to issue the invoice.
- Try a manual total of 250 km plus 5 km repositioning. Editing again should keep 255 km.
- Check upstream setup with Test push and then refresh status. Check mobile permissions and map access on the intended device.
- Use Cancel for an unused reservation. Archive is available after cancellation or completion. Archiving does not remove ledger entries.

## Limits and recovery

Older completed trips without actual times or an approved fare may require manual reconciliation before a new invoice can be issued. Previously issued invoices retain their original data. Public links for drafts and premature final invoices stop serving those documents. Review queued items from older clients before retrying. If a validation fails, do not force a status change or delete ledger rows. Keep the backup and check the trip timeline.

For a fresh empty project only, apply schema.sql followed by migrations 002 through 007 in order. See SETUP-PUSH.md for first-time background delivery.
