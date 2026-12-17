# SafarBook Product Spec (v2)

## Screens
1. Login: "Continue with Google" only.
2. Profile: sectioned form with business name, owner name, phone (only these three required), alternate phone, email, full address, garage location, UPI ID, bank details, logo upload, optional signature upload, bill terms, and GST switch (when on: GSTIN, GST rate typed by owner, SAC code). Row in `profiles` has `id = user id`. Uploaded media goes to the private `media` bucket under `<user id>/...` (compressed < 300 KB) and renders via signed URLs.
3. Home: period filter (`this month`, `this year`, `all time`, `custom`), KPI cards (total booking value, received, pending, number of bookings with explainer text), lists (latest bookings, upcoming trips in 7 days, pending payments with call & WhatsApp actions, document expiry warnings), and Recharts visualizations (monthly received last 12 months, received vs pending donut, income per car, bookings by fare type, income vs expenses). Tapping cards or chart items opens the matching bookings.
4. Vehicles: name, number, photo (stored in private `media` bucket), fuel type (`petrol`, `diesel`, `cng`, `petrol_cng`, `electric`), seats, color, per km rate, base price, insurance/PUC/permit expiry. Photo cards; vehicles are deactivated, not deleted.
5. Customers: list, search, add, edit, tap to call, booking history, pending balance, optional address and GSTIN.
6. Routes: saved routes with fixed/estimated prices (e.g., Bhiti to Lucknow), one way and round trip, used to prefill bookings.
7. New/edit booking (single-page sectioned form):
   - Customer: phone and name (suggest existing customer by phone), optional address and GSTIN.
   - Trip: automatic booking date (today), journey date, return date (defaults to journey date), from, to, one way / round trip. No time fields: whole-day block (`start_at = journey_date 00:00 Asia/Kolkata`, `end_at = day after return_date 00:00`).
   - Car: photo cards, only free cars selectable.
   - Fare: three big choices (`base_km`, `per_km`, `fixed`), showing only the fields needed. For km fares, one-way km is auto-doubled for round trips and remains editable. Saved routes can prefill.
   - Optional extras (collapsed): driver, toll, parking, night halt, discount, note, GST settings (defaulted from profile). Fuel (diesel/CNG/petrol) cost is always included; there is no diesel-included toggle.
   - Optional advance: amount, mode (`cash`/`upi`/`bank`), date, and `"adjust in total bill"` switch (default on).
   - Sticky live summary (`fare`, `extras`, `GST`, `total`, `advance`, `pending`), `"Save booking"` and `"Save and make bill"`. Customer, booking, and advance save cleanly without half-saved data on failure.
8. Booking detail & list:
   - List: search, filters (`upcoming`, `completed`, `cancelled`, `pending money`), date range.
   - Detail: editable anytime, add more payments (with `adjusts_bill` option), optional start/end meter reading to recalculate km, `"Mark completed"`, Cancel (keeps history, records `cancel_reason` and `cancelled_at`), and Delete (separate red action with confirmation that permanently removes booking, payments, and bill).
9. Calendar: month view with one color per car and multi-day bars. Desktop hover popover with trip summary. Phone/tablet tap (and wide-screen side panel) opens full day bookings with call, WhatsApp, edit, bill actions, plus free cars with a `"Book"` button that prefills date and car. Filter by car.
10. Bill: A4 printable page (`Tax Invoice` when GST is on, `Bill` otherwise, `Cancellation Receipt` when booking is cancelled) with owner logo, business details, car (number & fuel), customer, bill number (`assign_bill_no`), booking/journey/return dates, from-to, meter/km if present, fare math line, extras, discount, GST (CGST + SGST half each or IGST) with GSTIN and SAC when GST is on, payments, non-adjusted advance shown separately, pending, UPI QR for pending, bank details, terms, signature. Empty rows hidden. WhatsApp button.
11. Accounts: expenses, per-vehicle monthly income, expense and profit.
12. Settings: language, theme, routes, backup download (CSV for each table), logout.

Navigation tabs: Home, Bookings, Calendar, Bills, More (plus expandable `+ Booking` FAB on `<840px`, navigation rail at `840–1199px`, sidebar at `1200px+`). System / Light / Dark theme (`src/index.css` semantic tokens), Lucide `<Icon>` wrapper, responsive `BottomSheet` (`<840px` sheet / `>=840px` dialog), lazy-loaded routes & charts.

## Booking rules
- No enquiry status in UI: every new booking is directly `confirmed`. UI statuses: `confirmed`, `completed`, `cancelled` (display `"on trip"` automatically from dates). Cancelled bookings keep history and do not block the vehicle (`cancelled_at` / `cancel_reason`).
- Overlap is rejected by the database (`no_double_booking`, Postgres error code `23P01`). Show: "Is gadi ki is samay par pehle se booking hai."
- Also check availability in the UI before saving.
- Rates as well as `gst_enabled`, `gst_rate`, and `gst_type` are copied into the booking row, so later profile/rate changes do not alter old bills.
- Fuel (diesel/CNG/petrol) cost is always included in the fare.
- Fare & balance rules (computed only in `src/lib/fare.ts`):
  - `per_km = km * rate` (`Math.max(km, min_km) * rate`, `min_km` defaults to 0)
  - `base_km = base_price + max(0, km - free_km) * rate` (`free_km` defaults to 0)
  - `fixed = fixed_price`
  - `subtotal = max(0, fare + extras - discount)`
  - If GST is on: `gst = subtotal * gst_rate / 100`, `total = subtotal + gst`
  - Each payment has `adjusts_bill` (default true). `pending = total - sum(payments where adjusts_bill = true)`. A non-adjusted advance is money received but does not reduce `pending`.
  - Cancelled booking: no refund; money already received stays as income; `pending = 0`; car becomes free.
- Trip km come from meter readings when both exist, else `estimated_km`.

## Bill
Owner logo, business details (name, owner, phone, alt phone, address, garage location), car number and fuel, customer details (including optional address/GSTIN), bill number (`assign_bill_no` RPC with `p_booking`), booking date, journey and return dates, pickup and drop, meter readings and km if present, fare calculation line, each non-zero extra, discount, GST breakdown (CGST + SGST half each, or IGST) with GSTIN and SAC when GST is on, payments, non-adjusted advance shown separately, pending balance, bank details, bill terms, signature image/space. Title is `Tax Invoice` when GST is on, `Bill` when GST is off, and `Cancellation Receipt` when cancelled. If pending > 0 and UPI ID exists, show UPI QR (`upi://pay?pa=<upi_id>&pn=<business_name>&am=<pending>&cu=INR&tn=Bill-<bill_no>`). WhatsApp button opens `https://wa.me/91<10-digit phone>?text=<short summary>`.

## Out of scope for version 2
Customer login, online payment gateway, SMS/OTP, driver login, push notifications.
