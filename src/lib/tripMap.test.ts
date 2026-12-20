import { describe, it, expect } from 'vitest';
import { validMap, parseRoad, directions, duration } from './tripMap';
import { calculateChargeableDistance } from './fare';
const a = { label: 'Pickup', lat: 26.7, lon: 82.1 },
  b = { label: 'Drop', lat: 26.9, lon: 81.1 };
const properties = { distance: 125300, time: 5400 };
describe('Trip map', () => {
  it('reads metres and reverses GeoJSON coordinates for Leaflet', () => {
    const result = parseRoad({
      features: [
        {
          geometry: {
            type: 'MultiLineString',
            coordinates: [
              [
                [82.1, 26.7],
                [81.1, 26.9],
              ],
            ],
          },
          properties,
        },
      ],
    });
    expect(result.path[0][0]).toEqual([26.7, 82.1]);
    expect(duration(result.seconds)).toBe('1 h 30 min');
    expect(
      calculateChargeableDistance({
        journeyType: 'two_way',
        distanceInputMode: 'one_way',
        enteredKm: result.meters / 1000,
        repositioningKm: 3,
      }).totalChargeableKm,
    ).toBe(253.6);
  });
  it('handles line strings, rejects broken data', () => {
    const geometry = {
      type: 'LineString',
      coordinates: [
        [82, 26],
        [81, 26],
      ],
    };
    expect(
      parseRoad({ features: [{ geometry, properties }] }).path,
    ).toHaveLength(1);
    expect(() =>
      parseRoad({
        features: [{ geometry, properties: { distance: 0, time: 0 } }],
      }),
    ).toThrow();
    expect(() => parseRoad({ features: [] })).toThrow();
    expect(
      validMap({ meters: 1, seconds: 2, points: [a, { ...b, lat: 91 }] }),
    ).toBeFalsy();
    expect(validMap(undefined)).toBeFalsy();
  });
  it('links only selected coordinates in stop order', () => {
    const url = new URL(
      directions([a, { label: 'Secret', lat: 27, lon: 82 }, b]),
    );
    expect(url.searchParams.get('waypoints')).toBe('27.000000,82.000000');
    expect(url.href).not.toContain('Secret');
  });
});
