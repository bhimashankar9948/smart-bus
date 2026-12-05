import { LatLng } from '../types';

const R_KM = 6371;
const toRad = (d: number) => (d * Math.PI) / 180;
const toDeg = (r: number) => (r * 180) / Math.PI;

export function haversineKm(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R_KM * Math.asin(Math.min(1, Math.sqrt(s)));
}

export function bearingDeg(a: LatLng, b: LatLng): number {
  const y = Math.sin(toRad(b.lng - a.lng)) * Math.cos(toRad(b.lat));
  const x =
    Math.cos(toRad(a.lat)) * Math.sin(toRad(b.lat)) -
    Math.sin(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.cos(toRad(b.lng - a.lng));
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export interface Path {
  points: LatLng[];
  /** cumulative distance in km at each point; cumKm[0] === 0 */
  cumKm: number[];
  totalKm: number;
}

export function buildPath(points: LatLng[]): Path {
  const cumKm: number[] = [0];
  for (let i = 1; i < points.length; i++) {
    cumKm.push(cumKm[i - 1] + haversineKm(points[i - 1], points[i]));
  }
  return { points, cumKm, totalKm: cumKm[cumKm.length - 1] ?? 0 };
}

/** Position and heading at a distance (km) along the path. Distance is clamped to the path. */
export function pointAt(path: Path, distKm: number): { lat: number; lng: number; headingDeg: number; segment: number } {
  const pts = path.points;
  if (pts.length === 0) return { lat: 0, lng: 0, headingDeg: 0, segment: 0 };
  if (pts.length === 1) return { ...pts[0], headingDeg: 0, segment: 0 };
  const d = Math.max(0, Math.min(path.totalKm, distKm));
  let seg = 0;
  while (seg < pts.length - 2 && path.cumKm[seg + 1] < d) seg++;
  const segLen = path.cumKm[seg + 1] - path.cumKm[seg];
  const t = segLen > 0 ? (d - path.cumKm[seg]) / segLen : 0;
  const a = pts[seg];
  const b = pts[seg + 1];
  return {
    lat: a.lat + (b.lat - a.lat) * t,
    lng: a.lng + (b.lng - a.lng) * t,
    headingDeg: bearingDeg(a, b),
    segment: seg,
  };
}
