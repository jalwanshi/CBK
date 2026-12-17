# SafarBook 0.2 · Setup aur upgrade

## Existing app update kar rahe hain?

1. **Pehle old app mein pending offline entries sync karein.** Saare devices par advance, expense, draft aur pending booking check karein. Purane version ki unscoped queue ko naye account mein automatic import nahi karte. Browser storage clear na karein. Purani unsynced entries hon to pehle original app mein unko reconcile karein.
2. Supabase database aur private media ka independent backup rakhein. Is ZIP mein real database ya credentials nahi hain. Pehle staging copy par upgrade aur sample booking check karna best hai.
3. Supabase SQL Editor mein neeche diye gaye order mein sirf missing migrations run karein. Poora file ek baar mein run karein. Purana schema ya migration 002/003 dubara run na karein. SQL apply karne se pehle existing customers ke booking confirmations complete kar lein.

| Abhi kya installed hai | Kya run karein |
|---|---|
| V4 already installed and validated | Koi migration nahi |
| V3 installed, booking_vehicles and audit_logs available | supabase/migrations/004_reliability.sql |
| V2 installed, bills available, booking_vehicles missing | supabase/migrations/003_booking_module_v3.sql, phir 004_reliability.sql |
| Sirf base schema | 002_v2.sql, phir 003_booking_module_v3.sql, phir 004_reliability.sql |
| Empty Supabase project | supabase/schema.sql, phir migrations folder mein 002, 003, 004 |

Version aur purane conflicts ke liye supabase/check_before_upgrade.sql ka pehla query pehle dekhein. Doosre queries sirf V3/V4 par run karein. Agar 004 mein 23P01 error aaye to purani assignments overlap kar rahi hain. Transaction rollback ho jayega. Original confirmations se dates aur vehicle assignments verify karke correct karein, phir 004 run karein. Constraints disable na karein.

4. SQL Editor mein `select public.app_schema_version();` ka result **4** hona chahiye. App schema mismatch par write requests se pehle rukti hai.
5. Existing Supabase project ka Google provider, site URL, redirect URLs aur media bucket verify karein. Local URL usually http://localhost:5173 hai. Existing project ki original .env.local new project folder mein rakhein. Agar local file nahi hai, .env.example ko copy karke values bharein. Vercel environment variables apni existing Vercel project settings mein hi rakhein. Browser build mein sirf project URL aur publishable key use karein. Admin key kabhi na daalein.

## Mac par run karein

Terminal mein extracted SafarBook folder open karein. Node 24 par test kiya hai. npm lockfile included hai. node_modules aur generated dist intentionally exclude kiye hain.

```sh
npm ci
npm run dev
```

Build ke liye `npm run build`, local production preview ke liye `npm run preview`. Production build ke time dono VITE variables configured hone chahiye. Agar Vercel use kar rahe hain to project root wahi folder hai jisme package.json aur vercel.json hain. Build command `npm run build` aur output directory `dist` hai. Vercel mein project ko deploy karna separate action hai.

## Test karne ka order

- Test Google account se login karein. Business profile mein multi-vehicle setting enable karein.
- ₹3,000 fixed fare aur ₹500 adjustable advance ke saath do cars assign karein. ₹2,500 balance aur calendar mein dono cars busy verify karein. Usi slot mein second car book karne par conflict aana chahiye.
- Booking reschedule karein. Dono cars ka old slot free aur new slot busy verify karein. Exact start aur end time optional hain. Blank end time poora return day reserve karta hai. Unknown return par sirf journey day reserve hota hai. Extra days ke liye date zaroor enter karein.
- ₹500 cancellation refund karein. Payment ledger mein ek -₹500 entry aur booking mein ₹500 refund check karein. Doosri booking par ₹500 transaction reverse karne ke baad Accounts cash aur refunds total unchanged hone chahiye.
- Online rehkar required pages ek baar open karein. Device offline karke entry queue karein, reconnect karein aur synced record refresh karke dekhein. Failed item ko retry ya reconcile karein. Delete karne par unsynced item local queue se chala jayega.
- Bill page par link revoke karein. Old link private browser mein invalid hona chahiye. New link banane par expiry 30 din hai. Schedule edit ke baad draft link rotate karein.
- Settings mein password protected backup download karein. Restore sirf usi owner ke liye hai. Wrong password reject hona chahiye. Existing IDs preserve hote hain. Backup password bhoolne par file recover nahi ho sakti.

Release scope aur tests ke liye RELEASE.md dekhein. Production database ya Vercel deployment is package ne automatically change nahi kiya hai.
