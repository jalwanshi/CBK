#!/usr/bin/env bash
set +x
set -euo pipefail
cd "$(dirname "$0")/.."
project=ashthrbatpswvqldpqmv
echo "Target SafarBook ($project). Apply 015 first. Site origin is shared by all operators."
read -r -p 'Public app HTTPS origin without trailing slash: ' origin
[[ "$origin" =~ ^https://[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || exit 1
read -r -p 'Owner UUID from Payments: ' uid
[[ "$uid" =~ ^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$ ]] || exit 1
read -r -p 'Type STAGE or LIVE: ' mode
case "$mode" in STAGE) db=stage;; LIVE) db=live;; *) exit 1;; esac
read -r -p 'Paytm MID (case sensitive): ' mid
[[ "$mid" =~ ^[A-Za-z0-9]{6,30}$ ]] || exit 1
echo "$mode / $mid / $uid / $origin"
read -r -p 'Type DEPLOY to update secrets and deploy paytm and map-checkout: ' ok
[[ "$ok" = DEPLOY ]] || exit 0
umask 077
tmp="$(mktemp -d)"
trap 'rm -f "$tmp/key.env"; rmdir "$tmp"' EXIT
read -rs -p 'Merchant key (hidden): ' merchantkey
echo
export LC_ALL=C
if [[ "${#merchantkey}" != 16 || "$merchantkey" == *"'"* || "$merchantkey" == *'\'* || "$merchantkey" =~ [[:space:]] ]]; then
 echo "Unsupported key format. Use the dashboard instructions in PAYTM.md."
 exit 1
fi
printf "PAYTM_SITE_URL='%s'\nSB_PAYTM_%s_%s='%s'\n" "$origin" "$mode" "$mid" "$merchantkey" > "$tmp/key.env"
unset merchantkey
npx supabase secrets set --env-file "$tmp/key.env" --project-ref "$project"
for name in paytm map-checkout; do
 npx supabase functions deploy "$name" --project-ref "$project" --use-api --no-verify-jwt
done
echo "Verify the owner and MID again before running this in Supabase SQL Editor."
cat <<SQL
insert into sb51.pg_merchants(uid,mid,environment,enabled)
values ('$uid','$mid','$db',false)
on conflict(uid) do update set mid=excluded.mid, environment=excluded.environment, enabled=false;
SQL
echo "Webhook https://$project.supabase.co/functions/v1/paytm/webhook"
