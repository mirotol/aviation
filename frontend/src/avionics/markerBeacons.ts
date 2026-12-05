import { distanceNm, LatLon } from './fms/geo';

/**
 * The marker beacon receiver and its annunciation left of the altimeter (Pilot's Guide
 * 190-02177-00, 2.3 "Marker Beacon Annunciations", Figure 2-31; 4.3 "Marker Beacon Receiver").
 * The markers come from `/api/nav/markers/nearby` (FlightGear's GPL navaid data, cycle 2013.10).
 *
 * Confirmed (Garmin):
 * - The receiver is always on and picks up any marker within reception range; the annunciations
 *   can't be turned off and don't depend on marker audio.
 * - Outer marker "O" in cyan, middle "M" in amber, inner "I" in white, to the left of the
 *   altimeter just below the selected altitude (Figure 2-31).
 *
 * From the sim (Working Title NXi, MarkerBeacon.tsx/.css): the box flashes, reversing its colours,
 * every 0.8 s for O, 0.35 s for M and 0.25 s for I.
 *
 * Inferred: the guide doesn't describe the beam. A marker is received inside a cone above it,
 * widest for the middle and inner markers: the half-angles give ICAO Annex 10's coverage on a 3°
 * glide path (outer about 600 m at 1,300 ft, middle 300 m at 200 ft, inner 150 m at 100 ft). That
 * is the audio panel's low sensitivity. High sensitivity (the HI SENS key, 4.3 "Marker Beacon
 * Receiver") gives "an earlier indication": the cone's radius doubles. With two markers in reach
 * the nearer one shows.
 */

export type MarkerType = 'OM' | 'MM' | 'IM';

/** A marker beacon, as `/api/nav/markers/nearby` sends it. */
export interface MarkerBeacon {
  type: MarkerType;
  airport: string;
  runway: string;
  latitude: number;
  longitude: number;
  elevationFt: number;
  /** The approach course it lies on, degrees true. */
  courseTrue: number;
}

/** The annunciation's letter for each marker. */
export const MARKER_LETTER: Record<MarkerType, 'O' | 'M' | 'I'> = { OM: 'O', MM: 'M', IM: 'I' };

/** The receiver's sensitivity, set by the audio panel's HI SENS key. */
export type MarkerSensitivity = 'HI' | 'LO';

/** Half-angle of each marker's reception cone at low sensitivity, degrees from the vertical. */
export const MARKER_HALF_ANGLE_DEG: Record<MarkerType, number> = { OM: 40, MM: 65, IM: 65 };

/** How much wider high sensitivity makes the reception cone (inferred). */
export const HI_SENS_RADIUS_FACTOR = 2;

const FT_PER_NM = 6076.12;

/** How far from the marker, horizontally, it is received at a height above it, NM. */
export function markerRadiusNm(
  type: MarkerType,
  heightFt: number,
  sensitivity: MarkerSensitivity = 'LO'
): number {
  if (heightFt <= 0) return 0;
  const factor = sensitivity === 'HI' ? HI_SENS_RADIUS_FACTOR : 1;
  return (factor * heightFt * Math.tan((MARKER_HALF_ANGLE_DEG[type] * Math.PI) / 180)) / FT_PER_NM;
}

/** The marker the receiver picks up, or null: the nearest one whose cone the aircraft is in. */
export function receivedMarker(
  markers: readonly MarkerBeacon[],
  position: LatLon,
  altitudeFt: number,
  sensitivity: MarkerSensitivity = 'LO'
): MarkerBeacon | null {
  let best: MarkerBeacon | null = null;
  let bestDistance = Infinity;
  for (const marker of markers) {
    const height = altitudeFt - marker.elevationFt;
    if (height <= 0) continue;
    const distance = distanceNm(marker, position);
    if (distance < bestDistance && distance <= markerRadiusNm(marker.type, height, sensitivity)) {
      best = marker;
      bestDistance = distance;
    }
  }
  return best;
}

export async function fetchNearbyMarkers(position: LatLon, radiusNm: number) {
  const response = await fetch(
    `/api/nav/markers/nearby?lat=${position.latitude}&lon=${position.longitude}&radius=${radiusNm}`
  );
  if (!response.ok) throw new Error(`Marker beacon lookup failed: ${response.status}`);
  return (await response.json()) as MarkerBeacon[];
}
