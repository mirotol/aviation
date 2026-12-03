import { createStore } from './core/store';
import { bearingDeg, distanceNm, LatLon, normalize180 } from './fms/geo';
import { NavPoint } from '../providers/WebSocketContext';

/**
 * What the NAV receivers pick up: the VOR station on each radio's active frequency, from the
 * backend's navaid database (`/api/nav/navaids/nearby`), and the course deviation it gives.
 *
 * The database (OurAirports) has VORs but no localizers, so a localizer frequency never receives
 * anything: LOC1/LOC2 show on the HSI without a deviation bar until ILS data exists.
 *
 * Inferred (the Pilot's Guide doesn't describe reception):
 * - A station is received within radio line of sight, 1.23 × (√aircraft ft + √station ft) NM,
 *   using altitudes above sea level because the simulator has no terrain. Two stations on one
 *   frequency: the nearest wins.
 * - Radials are true bearings: the simulator has no magnetic variation, and its headings and
 *   courses are all true.
 * - Full-scale VOR deflection is 10° (two dots, 5° each): the guide says the CDI "uses the same
 *   angular deviation as a mechanical CDI" for VOR and LOC (2.1, "Course Deviation Indicator").
 */

/** Navaid types with a VOR the NAV receivers can use. TACAN-only stations are military UHF. */
const VOR_TYPES = new Set(['VOR', 'VOR-DME', 'VORTAC']);

/** Stations are fetched within this radius, and again after flying this far from the centre. */
export const FETCH_RADIUS_NM = 200;
export const REFETCH_DISTANCE_NM = 50;
/** Never received beyond this, whatever the altitude: the fetched area. */
const MAX_RANGE_NM = FETCH_RADIUS_NM - REFETCH_DISTANCE_NM;

export const VOR_FULL_SCALE_DEG = 10;
export const VOR_DEG_PER_DOT = VOR_FULL_SCALE_DEG / 2;

export const isVor = (p: NavPoint) => VOR_TYPES.has(p.type);

/** Radio line of sight, nautical miles. */
export function lineOfSightNm(aircraftFt: number, stationFt: number): number {
  return 1.23 * (Math.sqrt(Math.max(0, aircraftFt)) + Math.sqrt(Math.max(0, stationFt)));
}

/** The station received on a frequency, or null. */
export function receivedStation(
  stations: readonly NavPoint[],
  frequencyKhz: number,
  position: LatLon,
  altitudeFt: number
): NavPoint | null {
  let best: NavPoint | null = null;
  let bestDistance = Infinity;
  for (const station of stations) {
    if (station.frequencyKhz !== frequencyKhz || !isVor(station)) continue;
    const distance = distanceNm(station, position);
    const range = Math.min(MAX_RANGE_NM, lineOfSightNm(altitudeFt, station.elevation ?? 0));
    if (distance <= range && distance < bestDistance) {
      best = station;
      bestDistance = distance;
    }
  }
  return best;
}

/** What a VOR shows on the CDI for a selected course. */
export interface VorGuidance {
  /** The radial the aircraft is on (bearing from the station), degrees. */
  radial: number;
  distance: number;
  toFrom: 'TO' | 'FROM';
  /** Angle right (+) or left (-) of the selected course, degrees. */
  angleOff: number;
  /** Deviation in CDI dots, right of course (+), not limited to full scale. */
  dots: number;
  /** Distance right (+) or left (-) of the course line through the station, nautical miles. */
  crossTrack: number;
}

/**
 * The VOR's course deviation. FROM when the radial is within 90° of the course (flying the course
 * takes the aircraft away from the station), TO otherwise, as a mechanical OBS does.
 */
export function vorGuidance(station: LatLon, position: LatLon, course: number): VorGuidance {
  const radial = bearingDeg(station, position);
  const distance = distanceNm(station, position);
  const fromError = normalize180(radial - course);
  const toFrom = Math.abs(fromError) <= 90 ? 'FROM' : 'TO';
  // FROM: a radial clockwise of the course is right of it. TO: the bearing to the station
  // (radial + 180) clockwise of the course means the aircraft is left of it.
  const angleOff = toFrom === 'FROM' ? fromError : normalize180(course - (radial + 180));
  return {
    radial,
    distance,
    toFrom,
    angleOff,
    dots: angleOff / VOR_DEG_PER_DOT,
    crossTrack: distance * Math.sin((fromError * Math.PI) / 180),
  };
}

export interface NavReceiverState {
  /** VOR stations around the last fetch centre. */
  stations: readonly NavPoint[];
  /** The station received by NAV1 and NAV2, or null. */
  received: readonly [NavPoint | null, NavPoint | null];
}

export interface NavReceiverDeps {
  fetchNavaids(position: LatLon, radiusNm: number): Promise<NavPoint[]>;
}

export async function fetchNearbyNavaids(position: LatLon, radiusNm: number) {
  const response = await fetch(
    `/api/nav/navaids/nearby?lat=${position.latitude}&lon=${position.longitude}&radius=${radiusNm}`
  );
  if (!response.ok) throw new Error(`Navaid lookup failed: ${response.status}`);
  return (await response.json()) as NavPoint[];
}

export function createNavReceiver(deps: NavReceiverDeps) {
  const store = createStore<NavReceiverState>({ stations: [], received: [null, null] });
  let centre: LatLon | null = null;
  let fetching = false;
  /** Bumped by `reset`, so a lookup still on its way for the old position is dropped. */
  let generation = 0;
  let last: { position: LatLon; altitude: number; frequencies: readonly number[] } | null = null;

  const refresh = () => {
    if (!last) return;
    const { position, altitude, frequencies } = last;
    const { stations, received } = store.get();
    const next = [0, 1].map((i) =>
      receivedStation(stations, frequencies[i], position, altitude)
    ) as [NavPoint | null, NavPoint | null];
    // Keep the same array while nothing changes, so subscribers stay quiet at 20 Hz.
    if (next[0] !== received[0] || next[1] !== received[1]) store.set({ received: next });
  };

  const fetchAround = (position: LatLon) => {
    fetching = true;
    const started = generation;
    deps
      .fetchNavaids(position, FETCH_RADIUS_NM)
      .then((navaids) => {
        if (started !== generation) return;
        centre = position;
        store.set({ stations: navaids.filter(isVor) });
        refresh();
      })
      .catch(() => {
        // Try again on a later update; the receivers keep what they had.
      })
      .finally(() => {
        if (started === generation) fetching = false;
      });
  };

  /** Run on each telemetry update with the active frequencies of NAV1 and NAV2. */
  const update = (position: LatLon, altitudeFt: number, frequencies: readonly [number, number]) => {
    last = { position, altitude: altitudeFt, frequencies };
    if (!fetching && (!centre || distanceNm(centre, position) > REFETCH_DISTANCE_NM)) {
      fetchAround(position);
    }
    refresh();
  };

  /** A new provider or recording: the aircraft may be anywhere now. */
  const reset = () => {
    generation += 1;
    fetching = false;
    centre = null;
    last = null;
    store.set({ stations: [], received: [null, null] });
  };

  return { store, update, reset };
}

export type NavReceiver = ReturnType<typeof createNavReceiver>;
