import { gateway } from './gateway.ts';
const env = (key: string) => Deno.env.get(key)?.trim() || '';
async function db(op: string, args: Record<string, unknown>) {
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  const r = await fetch(env('SUPABASE_URL') + '/rest/v1/rpc/paytm_edge', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(9000),
    headers: {
      apikey: key,
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ op, args }),
  });
  if (!r.ok) {
    console.error('Paytm database operation failed', op, r.status);
    throw Error('Database unavailable');
  }
  return r.json();
}
Deno.serve(gateway(db, env));
