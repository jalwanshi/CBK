# SafarBook v0.4.0 · Maps roadmap aur setup

**Base** — SafarBook v0.3.0 Navy Gold ZIP. Existing Supabase project, booking steps, notifications aur owner controls preserve kiye gaye hain. Ye release manually deploy karni hai. Maps ke liye koi nayi SQL migration nahi hai.

## Ek baar setup karein

1. Purane app ke offline records sync karein aur backup rakhein. Naya ZIP extract karein. SafarBook ke andar package.json aur vercel.json same level par hain. Isi folder ko project root rakhein.
2. [Geoapify](https://myprojects.geoapify.com/) mein free project banayein. Maps, Geocoding aur Routing ke liye browser API key lein. Key ki allowed origins/referrers mein apna exact HTTPS domain allow karein. Local testing ke liye localhost ka sahi port allow karein. Development aur production ke liye alag keys rakh sakte hain.
3. Existing .env.local ko naye folder mein rakhein. Supabase URL, publishable key aur optional notification public key preserve karein. Nayi line add karein aur placeholder replace karein.

```dotenv
VITE_GEOAPIFY_API_KEY=YOUR_BROWSER_KEY
```

4. Mac terminal ko SafarBook folder mein khol kar Node 24 ke saath chalayein.

```bash
npm ci && npm run dev
```

5. Vercel → project → Settings → Environment Variables mein VITE_GEOAPIFY_API_KEY aur uski value add karein. Updated source deploy karein. Key badalne ke baad rebuild karein. .env.local ko Git mein commit na karein. VITE variables browser mein visible hote hain. Supabase service role ya VAPID private key yahan kabhi na rakhein.
6. Phone par update refresh karein. Settings ke end mein SafarBook v0.4.0 check karein. Agar purana version dikh raha hai toh deployment aur PWA refresh check karein. Pending entries ke saath site storage clear na karein.

## Roadmap aur release status

| Phase | Is version mein kya hai | Kaise verify karein |
| --- | --- | --- |
| 1 · Booking integration | Step 3 mein Plan on map aur pehle ke manual inputs | Key ke bina bhi manually booking save karein |
| 2 · Pin selection | India place search, GPS, map tap, centre aur selected pin drag | Gate tak zoom karein. Pencil se landmark theek karein |
| 3 · Route | A pickup, B drop, chaar naye Via stops tak, route reverse, road line, estimated KM aur duration | Via add ya remove karke route update dekhein |
| 4 · Fare | Use this route par one-way KM existing fare engine ko milte hain | One way, two way, fixed aur repositioning KM check karein |
| 5 · Save aur reuse | Booking mein coordinates, local favourites, recent pins, Google Maps aur WhatsApp route link | Booking edit mein pin kholein, share se pehle destination verify karein |
| 6 · Go-live | Owner ki restricted API key aur Vercel deployment pending | iPhone aur Android par actual route aur GPS accuracy verify karein |

## Booking ka flow

New Booking → Customer → Date → Step 3 → Plan on map. Pickup naam likhkar search button dabayein aur result chunein. Ya GPS icon se current location lein. Map pan karke Use centre ya road par tap karein. Active pin ko drag kar sakte hain. Next pin se Drop select karein. Via aur reverse controls header mein hain. Star se favourite aur history se recent location select karein.

Dono pins aur har Via set hone ke baad route calculate hoga. Preview check karke **Use this route** dabayein. Close karne par pehle ka booking form waise hi rahega. Map ke bahar app ka existing zoom behaviour preserve hai. Search India tak limited hai. Agar kisi village ka naam available na ho toh road ke paas pin select karke ghar ya gate ka naam edit karein.

### KM aur fare rules

- Map distance selected driving route ka estimate hai. Actual odometer aur live traffic alag ho sakte hain. Exact pin aur nearest drivable road ke beech farq ho sakta hai.
- KM ek decimal place tak aata hai. 125 km ka map estimate one-way par 125 aur two-way par 250 km chargeable route deta hai. 5 km repositioning ho toh total 255 km. Return ka alag route calculate nahi hota. Agar return alag hai toh Total mode mein agreed distance enter karein.
- Local mein automatic doubling nahi hoti. Existing fixed price ko map override nahi karta. Manual KM edit kar sakte hain. Map dobara apply karne par fresh estimate aata hai.
- Applied route ka pickup, drop ya Via manually badalne par purane pins aur estimated KM clear hote hain. Distance-based fare ke liye dobara KM dein. Purani text-only bookings ke addresses ko pehli baar search karke pins confirm karne honge.

### Data aur limits

- Route metadata bookings.pricing_snapshot.route_map mein save hota hai. Existing save_trip_v4, offline queue aur owner backup use hote hain. Full road line dobara fetch hoti hai. Purana app version map-aware nahi hai, isliye edit ke liye updated version use karein.
- Search text, map area aur selected coordinates Geoapify ko bheje jaate hain. Search mein customer phone ya private notes na daalein. GPS sirf button par request hota hai. Last 10 recent pins aur 20 favourites isi browser ke owner vault mein rehte hain. Booking delete karne se local favourites ya recent pins automatically clear nahi hote.
- Google Maps aur WhatsApp links selected pins share karte hain. Recipient aur permissions check karein. External apps apna route bana sakte hain. Google Maps mein stops ki support device ke hisaab se badal sakti hai.
- [Geoapify pricing](https://www.geoapify.com/pricing/) par free quota aur attribution terms dekhein. Tiles, searches, address lookups aur routes credits consume karte hain. Map par provider credit visible rakhein. Quota cross ya network fail ho toh manual mode use karein.

### Troubleshooting

| Issue | Action |
| --- | --- |
| Setup prompt | Key ka exact naam check karein, Vite restart ya Vercel redeploy karein |
| Map blank / 401 / 403 | Key, allowed origin, HTTPS aur credits check karein. Retry dabayein |
| GPS denied | Site ki location permission allow karein ya pin manually lagayein |
| Route missing | Har Via ke liye pin select karein. Road ke paas marker adjust karein |
| Offline | Manual address aur KM daal kar existing offline flow use karein |

### Developer checks

```bash
npm run build && npm test && npm run test:db
node tests/deployment.mjs
npx playwright install chromium
node tests/map.mjs
npm run test:workflow
npm run test:ui
```

Automated map workflow simulated GPS, map tiles aur API fixtures use karta hai. Local tests kisi live customer ya payment record ko modify nahi karte. Actual free-tier quota, road coverage aur physical phone delivery field test mein check karein.

### Baad ke optional improvements

Alag return route, alternate road comparison aur customer ke bheje hue coordinates import karna next phase ke options hain. Inke liye business rule aur API usage review pehle karein. Live location tracking aur background GPS is release mein shamil nahi hain.
