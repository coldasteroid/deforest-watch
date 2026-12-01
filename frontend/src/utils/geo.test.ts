// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { GeoJsonPolygon } from '../api/types';
import { polygonAreaKm2 } from './geo';

const square = (lon: number, lat: number, size: number): GeoJsonPolygon => ({
  type: 'Polygon',
  coordinates: [[
    [lon, lat],
    [lon + size, lat],
    [lon + size, lat + size],
    [lon, lat + size],
    [lon, lat],
  ]],
});

describe('polygonAreaKm2', () => {
  it('measures a known square near the study region', () => {
    // 0.1 degree square at 22.84 N: 0.1 deg of latitude is ~11.06 km, and a
    // degree of longitude is foreshortened by cos(22.84) to ~10.25 km, so the
    // true area is ~113 km². A planar shoelace over degrees would miss this.
    const area = polygonAreaKm2(square(82.81, 22.84, 0.1));
    expect(area).toBeGreaterThan(110);
    expect(area).toBeLessThan(118);
  });

  it('shrinks the same shape as it moves toward the pole', () => {
    const tropical = polygonAreaKm2(square(0, 10, 0.1))!;
    const temperate = polygonAreaKm2(square(0, 60, 0.1))!;
    expect(temperate).toBeLessThan(tropical / 1.5);
  });

  it('returns null for a geometry that is not a closed ring', () => {
    expect(polygonAreaKm2(undefined)).toBeNull();
    expect(polygonAreaKm2({ type: 'Polygon', coordinates: [[[0, 0], [1, 1]]] })).toBeNull();
  });
});
