import { createStore } from './core/store';
import { bearingDeg, distanceNm, LatLon, normalize180 } from './fms/geo';
import { isLocalizerFrequency } from './navRadios';
import { MarkerBeacon, MarkerSensitivity, receivedMarker } from './markerBeacons';
import { NavPoint } from '../providers/WebSocketContext';

/**
 * What the NAV receivers pick up on each radio's active frequency: a VOR from the backend's
 * navaid database (`/api/nav/navaids/nearby`, OurAirports), or a localizer and its glideslope
 * (`/api/nav/localizers/nearby`, FlightGear's GPL navaid data, cycle 2013.10), and the deviation
 * each gives.
 *
 * Inferred for VORs (the Pilot's Guide doesn't describe reception):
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
export const MAX_RANGE_NM = FETCH_RADIUS_NM - REFETCH_DISTANCE_NM;

export const VOR_FULL_SCALE_DEG = 10;
export const VOR_DEG_PER_DOT = VOR_FULL_SCALE_DEG / 2;

export const isVor = (p: NavPoint) => VOR_TYPES.has(p.type);

/** A glideslope antenna, as `/api/nav/localizers/nearby` sends it. */
export interface Glideslope {
  latitude: number;
  longitude: number;
  elevationFt: number;
  /** Glide path angle, degrees. */
  angleDeg: number;
}

/** An ILS DME antenna, paired with its localizer's frequency. */
export interface IlsDme {
  latitude: number;
  longitude: number;
  elevationFt: number;
  /** Subtracted from the slant range so the DME reads zero near the threshold, NM. */
  biasNm: number;
}

/** A localizer (ILS, LOC, LDA, SDF), as `/api/nav/localizers/nearby` sends it. */
export interface Localizer {
  airport: string;
  runway: string;
  ident: string;
  /** Facility type from the source data: ILS-cat-I, LOC, LDA … */
  name: string;
  frequencyKhz: number;
  /** The localizer antenna. */
  latitude: number;
  longitude: number;
  elevationFt: number;
  /** Front course, degrees true. */
  courseTrue: number;
  /** Full course width, degrees; full-scale deflection is half of it each way. */
  courseWidthDeg: number;
  glideslope: Glideslope | null;
  /** The ILS DME; absent or null without one. */
  dme?: IlsDme | null;
}

/** What a NAV radio receives: a VOR or a localizer. */
export type NavStation = NavPoint | Localizer;

export const isLocalizer = (s: NavStation): s is Localizer => 'courseTrue' in s;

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

// --- Localizers and glideslopes --------------------------------------------------------------
//
// Inferred: neither the Pilot's Guide nor the Working Title NXi describes reception or scaling, so
// these are the usual ICAO Annex 10 / FAA values.
// - A localizer is received in front of its course (on the approach side, the antenna being past
//   the far end of the runway): out to 25 NM within 10° of the centre line, 17 NM within 35°, and
//   within radio line of sight. The back course isn't received: the Cessna NXi has no BC mode.
// - Full-scale deflection (two dots) is half the course width, which is tailored to 700 ft at the
//   threshold (`courseWidthDeg`, computed when the data was extracted).
// - The deviation doesn't depend on the selected course: like a mechanical CDI (2.1, "Course
//   Deviation Indicator"), the localizer needle ignores the OBS. The pilot sets the CRS to the
//   localizer course.
// - A localizer gives no TO/FROM.
// - A glideslope is received within 10 NM of its antenna, within 8° of the localizer centre line.
//   Full scale is 0.7° above or below the glide path (two dots).

export const LOC_RANGE_NM = 25;
export const LOC_NARROW_SECTOR_DEG = 10;
export const LOC_WIDE_RANGE_NM = 17;
export const LOC_WIDE_SECTOR_DEG = 35;
export const GS_RANGE_NM = 10;
export const GS_SECTOR_DEG = 8;
export const GS_FULL_SCALE_DEG = 0.7;
export const GS_DEG_PER_DOT = GS_FULL_SCALE_DEG / 2;

/** Angle of a position off a localizer's front-course centre line, seen from a point on it. */
const offCentreLine = (from: LatLon, courseTrue: number, position: LatLon) =>
  Math.abs(normalize180(bearingDeg(from, position) - (courseTrue + 180)));

/** Whether a position is inside a localizer's coverage. */
export function inLocalizerCoverage(loc: Localizer, position: LatLon, altitudeFt: number) {
  const distance = distanceNm(loc, position);
  if (distance > lineOfSightNm(altitudeFt, loc.elevationFt)) return false;
  const off = offCentreLine(loc, loc.courseTrue, position);
  return (
    (off <= LOC_NARROW_SECTOR_DEG && distance <= LOC_RANGE_NM) ||
    (off <= LOC_WIDE_SECTOR_DEG && distance <= LOC_WIDE_RANGE_NM)
  );
}

/** The localizer received on a frequency, or null: the nearest one in coverage. */
export function receivedLocalizer(
  localizers: readonly Localizer[],
  frequencyKhz: number,
  position: LatLon,
  altitudeFt: number
): Localizer | null {
  let best: Localizer | null = null;
  let bestDistance = Infinity;
  for (const loc of localizers) {
    if (loc.frequencyKhz !== frequencyKhz) continue;
    const distance = distanceNm(loc, position);
    if (distance < bestDistance && inLocalizerCoverage(loc, position, altitudeFt)) {
      best = loc;
      bestDistance = distance;
    }
  }
  return best;
}

/** What a localizer shows on the CDI. */
export interface LocalizerGuidance {
  /** Angle right (+) or left (-) of the front course, degrees, seen from the antenna. */
  angleOff: number;
  /** Deviation in CDI dots, right of course (+), not limited to full scale. */
  dots: number;
  /** Distance right (+) or left (-) of the course line, nautical miles. */
  crossTrack: number;
}

export function localizerGuidance(loc: Localizer, position: LatLon): LocalizerGuidance {
  const bearingFromAntenna = bearingDeg(loc, position);
  // Inbound on the course the antenna is ahead, so the aircraft is on the reciprocal bearing
  // from it. A bearing anticlockwise of the reciprocal puts the aircraft right of the course.
  const angleOff = normalize180(loc.courseTrue + 180 - bearingFromAntenna);
  const halfWidth = loc.courseWidthDeg / 2;
  return {
    angleOff,
    dots: (angleOff / halfWidth) * 2,
    crossTrack: distanceNm(loc, position) * Math.sin((angleOff * Math.PI) / 180),
  };
}

const FT_PER_NM = 6076.12;

/** Where the aircraft is relative to a glide path, as seen from the glideslope antenna. */
export interface GlideslopeGeometry {
  /** Elevation angle of the aircraft minus the glide path angle, degrees: above the path +. */
  errorDeg: number;
  /** The glide path angle, degrees. */
  angleDeg: number;
  /** Horizontal distance from the glideslope antenna, feet. */
  distanceFt: number;
  /** Height above the glideslope antenna, feet. */
  heightFt: number;
}

/** The aircraft against the glide path, or null without a glideslope or outside its coverage. */
export function glideslopeGeometry(
  loc: Localizer,
  position: LatLon,
  altitudeFt: number
): GlideslopeGeometry | null {
  const gs = loc.glideslope;
  if (!gs) return null;
  const distance = distanceNm(gs, position);
  if (distance > GS_RANGE_NM) return null;
  // The sector is about the centre line, so it is measured from the localizer antenna: the
  // glideslope antenna stands a few hundred feet beside the runway, and from there an aircraft on
  // the centre line close in would look far off it. Past the antenna there is no glide path.
  if (offCentreLine(loc, loc.courseTrue, position) > GS_SECTOR_DEG) return null;
  if (offCentreLine(gs, loc.courseTrue, position) >= 90) return null;
  const distanceFt = distance * FT_PER_NM;
  const heightFt = altitudeFt - gs.elevationFt;
  const elevation = (Math.atan2(heightFt, distanceFt) * 180) / Math.PI;
  return { errorDeg: elevation - gs.angleDeg, angleDeg: gs.angleDeg, distanceFt, heightFt };
}

/**
 * Glideslope deviation in dots, positive when the glide path is above the aircraft (the diamond
 * moves up: fly up), not limited to full scale. Null without a glideslope or outside its coverage.
 */
export function glideslopeDots(
  loc: Localizer,
  position: LatLon,
  altitudeFt: number
): number | null {
  const geometry = glideslopeGeometry(loc, position, altitudeFt);
  return geometry && -geometry.errorDeg / GS_DEG_PER_DOT;
}

/** The station a NAV radio receives on its active frequency: a localizer or a VOR. */
export function receivedOn(
  stations: readonly NavPoint[],
  localizers: readonly Localizer[],
  frequencyKhz: number,
  position: LatLon,
  altitudeFt: number
): NavStation | null {
  return isLocalizerFrequency(frequencyKhz)
    ? receivedLocalizer(localizers, frequencyKhz, position, altitudeFt)
    : receivedStation(stations, frequencyKhz, position, altitudeFt);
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
  /** Localizers around the last fetch centre. */
  localizers: readonly Localizer[];
  /** The station received by NAV1 and NAV2, or null. */
  received: readonly [NavStation | null, NavStation | null];
  /** All navaids around the last fetch centre, NDBs and DMEs too (for `dme.ts`). */
  navaids: readonly NavPoint[];
  /** Marker beacons around the last fetch centre. */
  markers: readonly MarkerBeacon[];
  /** The marker beacon received now, or null (see `markerBeacons.ts`). */
  marker: MarkerBeacon | null;
}

export interface NavReceiverDeps {
  fetchNavaids(position: LatLon, radiusNm: number): Promise<NavPoint[]>;
  fetchLocalizers(position: LatLon, radiusNm: number): Promise<Localizer[]>;
  fetchMarkers?(position: LatLon, radiusNm: number): Promise<MarkerBeacon[]>;
  /** The marker receiver's sensitivity, from the audio panel's HI SENS key; low without one. */
  markerSensitivity?(): MarkerSensitivity;
}

export async function fetchNearbyNavaids(position: LatLon, radiusNm: number) {
  const response = await fetch(
    `/api/nav/navaids/nearby?lat=${position.latitude}&lon=${position.longitude}&radius=${radiusNm}`
  );
  if (!response.ok) throw new Error(`Navaid lookup failed: ${response.status}`);
  return (await response.json()) as NavPoint[];
}

export async function fetchNearbyLocalizers(position: LatLon, radiusNm: number) {
  const response = await fetch(
    `/api/nav/localizers/nearby?lat=${position.latitude}&lon=${position.longitude}&radius=${radiusNm}`
  );
  if (!response.ok) throw new Error(`Localizer lookup failed: ${response.status}`);
  return (await response.json()) as Localizer[];
}

export function createNavReceiver(deps: NavReceiverDeps) {
  const empty: NavReceiverState = {
    stations: [],
    localizers: [],
    received: [null, null],
    navaids: [],
    markers: [],
    marker: null,
  };
  const store = createStore<NavReceiverState>(empty);
  let centre: LatLon | null = null;
  let fetching = false;
  /** Bumped by `reset`, so a lookup still on its way for the old position is dropped. */
  let generation = 0;
  let last: { position: LatLon; altitude: number; frequencies: readonly number[] } | null = null;

  const refresh = () => {
    if (!last) return;
    const { position, altitude, frequencies } = last;
    const { stations, localizers, received, markers, marker } = store.get();
    const next = [0, 1].map((i) =>
      receivedOn(stations, localizers, frequencies[i], position, altitude)
    ) as [NavStation | null, NavStation | null];
    // Keep the same array while nothing changes, so subscribers stay quiet at 20 Hz.
    if (next[0] !== received[0] || next[1] !== received[1]) store.set({ received: next });
    const sensitivity = deps.markerSensitivity?.() ?? 'LO';
    const nextMarker = receivedMarker(markers, position, altitude, sensitivity);
    if (nextMarker !== marker) store.set({ marker: nextMarker });
  };

  const fetchAround = (position: LatLon) => {
    fetching = true;
    const started = generation;
    Promise.all([
      deps.fetchNavaids(position, FETCH_RADIUS_NM),
      // A failed localizer or marker lookup leaves the VORs working; LOC frequencies and markers
      // just receive nothing.
      deps.fetchLocalizers(position, FETCH_RADIUS_NM).catch((): Localizer[] => []),
      deps.fetchMarkers?.(position, FETCH_RADIUS_NM).catch((): MarkerBeacon[] => []) ?? [],
    ])
      .then(([navaids, localizers, markers]) => {
        if (started !== generation) return;
        centre = position;
        store.set({
          stations: navaids.filter(isVor),
          localizers,
          navaids,
          markers,
        });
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
    store.set(empty);
  };

  return { store, update, reset };
}

export type NavReceiver = ReturnType<typeof createNavReceiver>;
