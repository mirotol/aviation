/** Great-circle navigation helpers. Angles in degrees, distances in nautical miles. */

export interface LatLon {
  latitude: number;
  longitude: number;
}

const EARTH_RADIUS_NM = 3440.065;
const toRad = (deg: number) => (deg * Math.PI) / 180;
const toDeg = (rad: number) => (rad * 180) / Math.PI;

export const normalize360 = (deg: number) => ((deg % 360) + 360) % 360;

/** Signed angle in (-180, 180]. */
export const normalize180 = (deg: number) => {
  const d = normalize360(deg);
  return d > 180 ? d - 360 : d;
};

export function distanceNm(a: LatLon, b: LatLon): number {
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_NM * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/** Initial great-circle bearing from `a` to `b`, degrees true 0–360. */
export function bearingDeg(a: LatLon, b: LatLon): number {
  const φ1 = toRad(a.latitude);
  const φ2 = toRad(b.latitude);
  const Δλ = toRad(b.longitude - a.longitude);
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return normalize360(toDeg(Math.atan2(y, x)));
}

/** The point `distance` nautical miles from `from` along the great circle on `bearing` (true). */
export function destinationPoint(from: LatLon, bearing: number, distance: number): LatLon {
  const δ = distance / EARTH_RADIUS_NM;
  const θ = toRad(bearing);
  const φ1 = toRad(from.latitude);
  const λ1 = toRad(from.longitude);
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ));
  const λ2 =
    λ1 +
    Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2));
  return { latitude: toDeg(φ2), longitude: normalize180(toDeg(λ2)) };
}

/**
 * Signed cross-track distance of `position` from the great circle `from` → `to`, in nautical
 * miles. Positive when the aircraft is right of the course line.
 */
export function crossTrackNm(from: LatLon, to: LatLon, position: LatLon): number {
  return courseCrossTrackNm(from, bearingDeg(from, to), position);
}

/**
 * Signed cross-track distance of `position` from the great circle through `fix` on the given
 * course (degrees true), in nautical miles. Positive when the aircraft is right of the course
 * line, looking along the course. Used for an OBS course through the active waypoint.
 */
export function courseCrossTrackNm(fix: LatLon, courseDeg: number, position: LatLon): number {
  const angularDistance = distanceNm(fix, position) / EARTH_RADIUS_NM;
  const bearingDiff = toRad(bearingDeg(fix, position) - courseDeg);
  return Math.asin(Math.sin(angularDistance) * Math.sin(bearingDiff)) * EARTH_RADIUS_NM;
}
