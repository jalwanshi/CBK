#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
project=ashthrbatpswvqldpqmv
umask 077
scope="$(mktemp -d)"
trap 'rm -f "$scope/geo.env"; rmdir "$scope"' EXIT
node --input-type=module - "$scope/geo.env" <<'JS'
import {readFileSync,writeFileSync} from 'node:fs'
import {parseEnv} from 'node:util'
const env=parseEnv(readFileSync('.env.local','utf8'))
const key=env.GEOAPIFY_API_KEY || env.VITE_GEOAPIFY_API_KEY
if(!key || !/^[a-zA-Z0-9_-]{12,150}$/.test(key))throw Error('Add a valid Geoapify key in .env.local')
if(new URL(env.VITE_SUPABASE_URL).hostname!=='ashthrbatpswvqldpqmv.supabase.co')throw Error('Check project URL')
writeFileSync(process.argv[2],'GEOAPIFY_API_KEY='+key+'\n',{mode:0o600})
JS
echo "Target is SafarBook ($project). Only GEOAPIFY_API_KEY will be set."
npx supabase secrets set --env-file "$scope/geo.env" --project-ref "$project"
npx supabase functions deploy map-checkout --project-ref "$project" --use-api --no-verify-jwt
