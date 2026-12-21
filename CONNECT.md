# SafarBook Connect · Calendar and map upgrade

Apply this patch to the existing Connect project with migration 013 already installed. Copy the included files into matching paths, preserving all other files. Keep your original .env.local. Requires Node 24.

1. Back up the database. Pause new requests in More → Online bookings → Website during the upgrade. The new flow accepts any routable pickup and drop instead of limiting customers to saved routes. Check your fleet rates and service area before publishing.
2. In Supabase SQL Editor run supabase/migrations/014_map_checkout.sql. No need to rerun 013. Existing customers can still track their bookings.
3. Run bash scripts/deploy-map.sh from your project root. It reads .env.local, sets only GEOAPIFY_API_KEY in Supabase and deploys map-checkout. This public function handles guest bookings. It needs server access to Geoapify routing. For browser-restricted keys, put a separate server-compatible GEOAPIFY_API_KEY in .env.local alongside the existing VITE_GEOAPIFY_API_KEY. Keep both out of Git. Keep the browser variable in Vercel. No changes to reminders.
4. Run npm ci && npm run build && npm run dev. For GitHub run bash scripts/push-connect.sh and review the list before typing PUSH. This targets jalwanshi/CBK main. It expects the previous Connect update already on main.
5. Publish and test from the HTTPS production URL. Use your existing QR. Select the vehicles that should appear online. For local checks, use a staging project where possible. The provided deploy script explicitly targets your existing project.

## Test the workflow

- Set pickup and end times in IST, plus the end day. The calendar counts available published vehicles for each potential start date. Past times and departures less than 45 minutes away are disabled. Check a busy date, a free date and an overnight trip.
- Choose a car and direction, then search or place two pins. Geoapify receives coordinates for directions. One-way driving km is rounded to 0.1 km and doubled for a round trip. Base applies once. Availability and road distance are checked again before a 10-minute payment hold. The estimate excludes extras. Geoapify quota and connectivity are required.
- Test a 150 km route at ₹10/km plus ₹2,000 base. Round trip estimates ₹5,000 and requires ₹250 advance. One way estimates ₹3,500 with ₹175 advance.
- Mobile UPI intent depends on the phone, browser and bank. Scan the QR from another phone or use the payee ID if the app does not open. Verify the bank payee before paying. Keep the tracking link private. Submit a genuine 12-digit UTR. No screenshot is collected.
- During the unpaid hold the owner sees no entry. After UTR submission the owner sees payment review information only. Verify the actual bank entry before confirming. The app cannot verify credits automatically. Confirmation reveals contact and trip details and records one adjustable advance. The receipt and final invoice retain existing link rules.
- A timely submission reserves the slot for 30 more minutes. Late credits require availability review. Declines and corrections release the hold. Any refund must be transferred separately. PII is stored in the private database during the hold. Visibility in the owner app is restricted, not access by the database administrator.
- Local regression checks use npm test and CONNECT_TEST=1 node tests/database/control.mjs. Browser tests use mocked routing and Supabase with Playwright Chromium.
