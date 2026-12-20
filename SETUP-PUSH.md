# SafarBook v0.3.0 · Phone reminders

Home aur animations ka update bina push setup ke bhi chal sakta hai. App band hone par alerts ke liye neeche ka one-time setup chahiye. Ye reminders signed-in owner ke devices ke liye hain. Customer ko SMS ya WhatsApp message nahi jata.

## 1. Existing app aur database

Pehle offline changes sync karein aur backup lein. Existing Supabase project, Vercel domain aur login settings preserve karein. Pehle staging par test karein. ZIP extract karke terminal mein SafarBook folder kholein. Node 24 ke saath local checks ke liye apni existing .env.local file rakhein.

```bash
npm ci
npm run build
npm run preview
```

UI development ke liye `npm run dev` hai. Real push ko deployed HTTPS production build par test karein.

SQL Editor mein check karein.

```sql
select public.app_schema_version() as core,
 exists (select 1 from information_schema.columns where table_schema='public'
 and table_name='bookings' and column_name='archived_at') as owner_controls;
```

Result 4 aur true hona chahiye. Agar 005 missing hai toh START-HERE.md ke order mein sirf missing migrations lagayein. Existing schema dobara mat chalayein. Phir SQL Editor mein **supabase/migrations/006_background_push.sql** ek baar run karein. Alag download wali 006 same file hai. Ye device subscriptions aur duplicate alerts rokne ke records banati hai.

## 2. Keys aur Edge Function

Mac terminal mein project root se commands chalayein. PROJECT_REF mein Supabase URL ka pehla hissa aur email mein apna support email daalein. VAPID contact push provider ko visible ho sakta hai.

```bash
PROJECT_REF='YOUR_PROJECT_REF'
node scripts/push-keys.mjs owner@example.com
npx supabase login
npx supabase secrets set --env-file "$HOME/.safarbook-push.env" --project-ref "$PROJECT_REF"
npx supabase functions deploy reminders --no-verify-jwt --project-ref "$PROJECT_REF"
```

- Key generator ek hi baar chalayein. Existing keys par wahi secure backup use karein. Terminal mein aayi VITE_VAPID_PUBLIC_KEY line ka value Vercel ke liye rakhein.
- ~/.safarbook-push.env ka encrypted backup rakhein. Is file, VAPID_PRIVATE, REMINDER_KEY aur service role key ko GitHub, frontend ya chat mein kabhi paste na karein. VAPID keys badalne par devices ko phir se register karna padega.
- Function POST par private x-reminder-key check karta hai. JWT check off sirf reminders function ke liye hai. SUPABASE_URL aur SUPABASE_SERVICE_ROLE_KEY function runtime mein available hone chahiye.

## 3. Har minute schedule

Supabase mein Cron (pg_cron), pg_net aur Vault enable karein. Vault mein ye do secrets set karein.

| Name | Value |
| --- | --- |
| sb_push_url | https://YOUR_PROJECT_REF.supabase.co/functions/v1/reminders mein apna project ref daalein |
| sb_push_key | ~/.safarbook-push.env se REMINDER_KEY ka sirf value |

Mac par key ko terminal mein print kiye bina copy karne ke liye ye command hai. Paste karne ke baad clipboard clear karein.

```bash
awk -F= '/^REMINDER_KEY=/{printf "%s",$2}' "$HOME/.safarbook-push.env" | pbcopy
```

SQL Editor mein **supabase/enable_push_cron.sql** poori run karein. Ye har minute function call karega, lagbhag 43,200 calls per 30 days. Supabase usage monitor karein. Hosting limits aur network delivery par asar daal sakte hain. Cron pause karne ke liye alag se ye chalayein.

```sql
select cron.unschedule('safarbook-reminders');
```

## 4. Vercel aur phone

1. Vercel mein existing VITE_SUPABASE_URL aur VITE_SUPABASE_PUBLISHABLE_KEY rakhein. **VITE_VAPID_PUBLIC_KEY** add karein. Naya source deploy karke rebuild karein. Public key dobara dekhne ka command `grep '^VAPID_PUBLIC=' "$HOME/.safarbook-push.env"` hai.
2. App update prompt par refresh karein. Settings mein logout ke paas **SafarBook v0.3.0** dekhein. Pending data ho toh site storage clear na karein.
3. iPhone par Safari → Share → Add to Home Screen se install karke icon se kholein. Android par Chrome mein HTTPS app kholein. Har device par sign in karein.
4. Settings → Background reminders → Enable on this device → Allow. Pehla test queue hoga. Login rehne dein, app close karein aur phone lock karein. Ek ya do minute baad Settings → Refresh status dekhein. Test push se dobara test kar sakte hain. Last accepted ka matlab provider ne request li hai. Phone par alert khud verify karein.
5. Settings mein departure times chunein. 14 minute baad ki test booking banayein, 15 min option on rakhein aur sync hone dein. Notification tap karke correct booking check karein. Turn off isi device ka background push band karta hai. Sign out se bhi registration hatane ki koshish hoti hai. Saare system alerts band karne ke liye OS permission off karein.

## Alert rules aur troubleshooting

- 12h, 6h, 3h, 1h aur 15 min windows. Late booking par sabse nazdeek applicable window ka alert aayega. Cancelled, archived aur started trips par departure push nahi jata. Offline changes server par sync hone ke baad apply hote hain.
- Subah 7 baje IST ke aas-paas aaj ki upcoming trips, overdue running trips aur agle 7 din mein due ya expired insurance, permit aur PUC ke alerts. Due balance rahe toh payment summary har 3 din. Customer name, phone aur amount push mein nahi bhejte.
- Test pending rahe toh Cron run history, Edge Function logs, Vault URL aur dono secrets check karein. HTTP 403 par REMINDER_KEY match karein. HTTP 502 par migration, permissions, keys aur expired subscriptions check karein. 404/410 push responses par invalid registration remove hota hai. Permission denied ho toh device settings, Focus aur internet check karein.
- Maximum 10 registered devices per owner. Purane phone par Turn off karein. Browser ya OS delay kar sakta hai. Critical journey ke liye phone alarm bhi rakhein.
- Local checks ke liye `npm test`, `npm run test:db` aur `node tests/push.mjs` chalayein. Fare logic change karne par `node scripts/push-finance.mjs` chalakar Edge Function dobara deploy karein.
