export type Place = { lat: number; lon: number; label: string };
export type TripMap = { points: Place[]; meters: number; seconds: number };
export const mapKey = String(
  import.meta.env.VITE_GEOAPIFY_API_KEY || '',
).trim();
export function validPoint(p: Place) {
  return (
    p &&
    Number.isFinite(p.lat) &&
    Number.isFinite(p.lon) &&
    Math.abs(p.lat) <= 90 &&
    Math.abs(p.lon) <= 180 &&
    typeof p.label === 'string' &&
    !!p.label.trim()
  );
}
export function validMap(m?: TripMap): m is TripMap {
  return (
    !!m &&
    Array.isArray(m.points) &&
    m.points.length >= 2 &&
    m.points.every(validPoint) &&
    Number.isFinite(m.meters) &&
    m.meters > 0 &&
    Number.isFinite(m.seconds) &&
    m.seconds >= 0
  );
}
export const coord = (p: Place) => p.lat.toFixed(6) + ',' + p.lon.toFixed(6);
export const duration = (s: number) => {
  const n = Math.ceil(s / 60);
  return (n >= 60 ? Math.floor(n / 60) + ' h ' : '') + (n % 60) + ' min';
};
export function directions(points: Place[]) {
  const query = new URLSearchParams({
    api: '1',
    origin: coord(points[0]),
    destination: coord(points[points.length - 1]),
    travelmode: 'driving',
  });
  if (points.length > 2)
    query.set('waypoints', points.slice(1, -1).map(coord).join('|'));
  return 'https://www.google.com/maps/dir/?' + query;
}
async function request(
  path: string,
  params: Record<string, string>,
  signal: AbortSignal,
) {
  const url = new URL('https://api.geoapify.com/v1/' + path);
  url.search = new URLSearchParams({ ...params, apiKey: mapKey }).toString();
  const r = await fetch(url, { signal, referrerPolicy: 'strict-origin' });
  if (!r.ok) throw Error(String(r.status));
  return r.json();
}
export async function lookup(
  params: Record<string, string>,
  signal: AbortSignal,
): Promise<Place[]> {
  const data = await request(
    'geocode/' + ('text' in params ? 'search' : 'reverse'),
    { format: 'json', limit: '5', ...params },
    signal,
  );
  return data.results
    .map((r: { lat: number; lon: number; formatted: string }) => ({
      lat: r.lat,
      lon: r.lon,
      label: r.formatted,
    }))
    .filter(validPoint);
}
export function parseRoad(data: any) {
  const f = data.features[0],
    g = f.geometry;
  const path: [number, number][][] = (
    g.type === 'LineString' ? [g.coordinates] : g.coordinates
  ).map((leg: number[][]) => leg.map(([x, y]) => [y, x]));
  const { distance: meters, time: seconds } = f.properties;
  if (
    !Number.isFinite(meters) ||
    meters <= 0 ||
    !Number.isFinite(seconds) ||
    seconds < 0 ||
    !path.length ||
    path.some(
      (l) =>
        l.length < 2 ||
        l.some(([y, x]) => !validPoint({ lat: y, lon: x, label: 'road' })),
    )
  )
    throw Error('route');
  return { meters, seconds, path };
}
export async function road(points: Place[], signal: AbortSignal) {
  return parseRoad(
    await request(
      'routing',
      {
        mode: 'drive',
        waypoints: points.map(coord).join('|'),
        units: 'metric',
      },
      signal,
    ),
  );
}
