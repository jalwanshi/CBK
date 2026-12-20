#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
work="$(mktemp -d)"
echo "Working copy at $work/CBK"
git clone --branch main --single-branch https://github.com/jalwanshi/CBK.git "$work/CBK"
cd "$work/CBK"
files=(
 src/App.tsx src/lib/routeLayout.ts src/lib/fare.ts src/lib/fare.test.ts
 src/pages/MorePage.tsx src/pages/BookingReceiptPage.tsx
 src/pages/Connect.tsx src/pages/ConnectDesk.tsx src/pages/connectShared.tsx src/pages/connect.css
 src/components/BillDocument.tsx src/components/TripPlanner.tsx
 supabase/migrations/013_connect.sql supabase/functions/reminders/index.ts public/notifications.js
 tests/database/control.mjs tests/database/connect.mjs tests/connect-ui.mjs tests/connect-owner.mjs
 CONNECT.md scripts/push-connect.sh
)
for f in "${files[@]}"; do
  mkdir -p "$(dirname "$f")"
  cp "$root/$f" "$f"
done
git add -- "${files[@]}"
if git diff --cached --quiet; then echo 'Connect already matches main'; exit 0; fi
git diff --cached --stat
npm ci
npm test
CONNECT_TEST=1 node tests/database/control.mjs
npm run build
echo "Review changes in $PWD with git diff --cached in a second terminal if needed."
read -r -p 'Type PUSH to publish these files on main: ' answer
[ "$answer" = PUSH ] || exit 0
git commit -m 'Add SafarBook Connect booking sites, verified UPI advances and itemised receipts'
git push origin HEAD:main
echo 'Pushed to jalwanshi/CBK main'
