#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
work="$(mktemp -d)"
echo "Working copy at $work/CBK"
git clone --branch main --single-branch https://github.com/jalwanshi/CBK.git "$work/CBK"
cd "$work/CBK"
files=(
 package.json package-lock.json START-HERE.md PROGRESS.md src/main.tsx src/release52.css
 src/i18n/translations.ts src/components/DirectorySearch.tsx src/components/useDecision.tsx
 src/components/StateView.tsx src/components/Page.tsx tests/screens52.mjs
 src/pages/{Accounts,Bill,BookingDetail,BookingForm,BookingReceipt,Customers,More,Routes,Settings,Settlement,Vehicles}Page.tsx
 src/pages/Connect.tsx src/pages/ConnectDesk.tsx src/pages/connect.css
 src/components/TripPlanner.tsx supabase/migrations/014_map_checkout.sql
 supabase/functions/map-checkout/index.ts scripts/deploy-map.sh scripts/push-connect.sh
 tests/database/control.mjs tests/database/connect.mjs tests/connect-ui.mjs tests/connect-owner.mjs
 CONNECT.md
)
if [ ! -f supabase/migrations/013_connect.sql ]; then
  echo 'This script needs SafarBook Connect 013 on main. No changes published.'
  exit 1
fi
for f in "${files[@]}"; do
  mkdir -p "$(dirname "$f")"
  cp "$root/$f" "$f"
done
git add -- "${files[@]}"
if git diff --cached --quiet; then echo 'SafarBook V5.2 already matches main'; exit 0; fi
git --no-pager diff --cached --stat
npm ci
npm test
CONNECT_TEST=1 node tests/database/control.mjs
npm run build
echo "Review changes in $PWD with git diff --cached in a second terminal if needed."
read -r -p 'Type PUSH to publish these files on main: ' answer
[ "$answer" = PUSH ] || exit 0
git commit -m 'SafarBook V5.2 workspace, search, decision sheets and Connect map checkout'
git push origin HEAD:main
echo 'Pushed to jalwanshi/CBK main'
