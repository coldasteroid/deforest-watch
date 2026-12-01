import type { GeoJsonPolygon } from '../api/types';

const EARTH_RADIUS_M = 6_378_137;
const toRad = (degrees: number) => (degrees * Math.PI) / 180;

/**
 * Geodesic area of a WGS84 polygon ring, in square kilometres.
 *
 * The regions editor needs a live readout while a polygon is being drawn, and
 * that figure cannot come from the server because the region does not exist
 * yet. A planar shoelace over lon/lat would overstate the area badly at this
 * latitude, so this is the spherical-excess formula Leaflet and Turf both use.
 * It is a display figure: the authoritative `area_km2` still comes from
 * PostGIS once the region is saved.
 */
export const polygonAreaKm2 = (polygon?: GeoJsonPolygon): number | null => {
  const ring = polygon?.coordinates?.[0];
  if (!ring || ring.length < 4) return null;

  let total = 0;
  for (let index = 0; index < ring.length - 1; index += 1) {
    const [lon1, lat1] = ring[index];
    const [lon2, lat2] = ring[index + 1];
    total += toRad(lon2 - lon1) * (2 + Math.sin(toRad(lat1)) + Math.sin(toRad(lat2)));
  }
  const areaM2 = Math.abs((total * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2);
  return areaM2 / 1_000_000;
};

export const fmtAreaKm2 = (value?: number | null) =>
  value == null ? '—' : `${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })} km²`;
