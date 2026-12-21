// Public storefront. Only this endpoint may submit a server-measured distance.
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'content-type, apikey, authorization, x-client-info',
  'Cache-Control': 'no-store',
};
const reply = (v: unknown, status = 200) =>
  Response.json(v, { headers, status });
const env = (key: string) => Deno.env.get(key)?.trim();
type Point = { lat: number; lon: number; label: string };
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return reply({ error: 'POST required' }, 405);
  const key = env('GEOAPIFY_API_KEY'),
    service = env('SUPABASE_SERVICE_ROLE_KEY'),
    base = env('SUPABASE_URL');
  if (!key || !service || !base)
    return reply({
      error: 'Map checkout is not configured. Contact the operator.',
    });
  try {
    const raw = await req.text();
    if (raw.length > 5000) return reply({ error: 'Request too large' });
    const {
      slug,
      car,
      start,
      end,
      type,
      points,
      brand,
      terms,
      total,
      previewKm,
      channel,
      environment,
      agree,
      name,
      phone,
    } = JSON.parse(raw);
    const uuid =
      /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
    if (
      !uuid.test(slug) ||
      !uuid.test(car) ||
      agree !== true ||
      !/^([6-9][0-9]{9})$/.test(phone) ||
      typeof name !== 'string' ||
      !Number.isFinite(total) ||
      !Array.isArray(points) ||
      points.length !== 2 ||
      points.some(
        (p) =>
          !Number.isFinite(p?.lat) ||
          !Number.isFinite(p.lon) ||
          Math.abs(p.lat) > 90 ||
          Math.abs(p.lon) > 180 ||
          typeof p.label !== 'string' ||
          !p.label.trim(),
      )
    )
      return reply({ error: 'Check passenger and map details.' });
    const rpc = async (fn: string, data: unknown) => {
      const res = await fetch(base + '/rest/v1/rpc/' + fn, {
        headers: {
          apikey: service,
          Authorization: 'Bearer ' + service,
          'Content-Type': 'application/json',
        },
        method: 'POST',
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(10000),
      });
      const body = await res.json();
      if (!res.ok)
        throw new Error(
          body.code === 'P0001'
            ? body.message
            : 'Checkout unavailable. Check migration 014.',
          { cause: 'safe' },
        );
      return body;
    };
    const cars = await rpc('connect_guest', {
      op: 'cars',
      args: { slug, start, end },
    });
    if (
      !cars.some(
        (c: { id: string; available: boolean }) => c.id === car && c.available,
      )
    )
      return reply({ error: 'Choose another time or car.' });
    const pins = points.map((p: Point) => ({
      lat: +p.lat.toFixed(6),
      lon: +p.lon.toFixed(6),
      label: p.label.trim().slice(0, 114),
    }));
    const coords = pins.map((p: Point) => p.lat + ',' + p.lon);
    const params = new URLSearchParams({
      mode: 'drive',
      units: 'metric',
      waypoints: coords.join('|'),
      apiKey: key,
    });
    const response = await fetch(
      'https://api.geoapify.com/v1/routing?' + params,
      { signal: AbortSignal.timeout(12000) },
    );
    if (!response.ok) throw Error();
    const { distance: meters, time: seconds } = (await response.json())
      .features[0].properties;
    if (
      !Number.isFinite(meters) ||
      meters < 50 ||
      !Number.isFinite(seconds) ||
      seconds <= 0
    )
      throw Error();
    const [pickup, destination] = pins.map(
      (p: Point, i: number) => p.label + ' (' + coords[i] + ')',
    );
    return reply(
      await rpc('connect_map_hold', {
        args: {
          slug,
          car,
          start,
          end,
          type,
          brand,
          terms,
          total,
          previewKm,
          channel,
          environment,
          agree,
          name,
          phone,
          points: pins,
          meters,
          seconds,
          pickup,
          destination,
        },
      }),
    );
  } catch (e) {
    return reply({
      error:
        e instanceof Error && e.cause === 'safe'
          ? e.message
          : 'Could not verify the driving route. Check your pins and retry.',
    });
  }
});
