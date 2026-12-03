import { createStore } from './core/store';
import { bearingDeg, distanceNm, LatLon } from './fms/geo';
import { toCourse } from './cdi';
import { NavPoint } from '../providers/WebSocketContext';

/**
 * Airport and navaid data from the backend's navigation database (OurAirports), and how the
 * Waypoint (WPT) and Nearest (NRST) pages show it.
 */

/** Runway surface categories of the Airport Information Page (Pilot's Guide 5.3, "Airports"). */
export type RunwaySurfaceType =
  | 'HARD'
  | 'TURF'
  | 'SEALED'
  | 'GRAVEL'
  | 'DIRT'
  | 'SOFT'
  | 'UNKNOWN'
  | 'WATER';

/** A runway as `/api/nav/airport/{code}` sends it. */
export interface Runway {
  lengthFt?: number | null;
  widthFt?: number | null;
  /** OurAirports' surface code ("ASPH-G"); `surfaceType` is its category. */
  surface?: string | null;
  surfaceType: RunwaySurfaceType;
  lighted?: boolean | null;
  closed?: boolean | null;
  leIdent?: string | null;
  heIdent?: string | null;
}

export interface AirportDetails {
  airport: NavPoint;
  runways: Runway[];
  associatedNavaids: NavPoint[];
}

/** The runway surface and length criteria of the System Setup Page's Nearest Airport box. */
export type NearestSurface = 'ANY' | 'HARD_ONLY' | 'HARD_SOFT' | 'WATER';

export interface NearestAirportQuery {
  limit?: number;
  radiusNm?: number;
  surface?: NearestSurface;
  minRunwayFt?: number;
}

/**
 * The nearest airports, closest first. The backend's defaults are the Pilot's Guide's: up to 25
 * within 200 NM, with a hard runway of at least 3000 ft (5.3, "Nearest Airports").
 */
export async function fetchNearestAirports(
  position: LatLon,
  query: NearestAirportQuery = {}
): Promise<AirportDetails[]> {
  const params = new URLSearchParams({
    lat: String(position.latitude),
    lon: String(position.longitude),
  });
  if (query.limit !== undefined) params.set('limit', String(query.limit));
  if (query.radiusNm !== undefined) params.set('radius', String(query.radiusNm));
  if (query.surface !== undefined) params.set('surface', query.surface);
  if (query.minRunwayFt !== undefined) params.set('minRunwayFt', String(query.minRunwayFt));
  const response = await fetch(`/api/nav/airports/nearest?${params}`);
  if (!response.ok) throw new Error(`Nearest airport lookup failed: ${response.status}`);
  return (await response.json()) as AirportDetails[];
}

/** One airport with its runways, or null if the database doesn't have it. */
export async function fetchAirportDetails(code: string): Promise<AirportDetails | null> {
  const response = await fetch(`/api/nav/airport/${encodeURIComponent(code)}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Airport lookup failed: ${response.status}`);
  return (await response.json()) as AirportDetails;
}

/** Nearest lists hold up to 25 items within 200 NM (Pilot's Guide 5.3, Nearest pages). */
export const NEAREST_COUNT = 25;
export const NEAREST_RANGE_NM = 200;

/** A list item with its bearing (degrees true) and distance (NM) from the aircraft. */
export interface Ranged<T> {
  item: T;
  bearing: number;
  distance: number;
}

/** The items nearest `position`, closest first, at most `count` within `rangeNm`. */
export function nearestList<T>(
  items: readonly T[],
  locate: (item: T) => LatLon,
  position: LatLon,
  count = NEAREST_COUNT,
  rangeNm = NEAREST_RANGE_NM
): Ranged<T>[] {
  return items
    .map((item) => ({
      item,
      bearing: bearingDeg(position, locate(item)),
      distance: distanceNm(position, locate(item)),
    }))
    .filter((r) => r.distance <= rangeNm)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, count);
}

/**
 * A nearest list that keeps `selected` at its end after it drops out of the nearest 25, so a
 * cursor on it doesn't jump (Pilot's Guide 5.3: the selected airport stays until unselected).
 */
export function nearestKeeping<T>(
  items: readonly T[],
  locate: (item: T) => LatLon,
  position: LatLon,
  key: (item: T) => string,
  selected: T | null
): Ranged<T>[] {
  const shown = nearestList(items, locate, position);
  if (selected && !shown.some((r) => key(r.item) === key(selected))) {
    shown.push(...nearestList([selected], locate, position, 1, Infinity));
  }
  return shown;
}

/** A navaid or airport's key in a list: its database id, else its identifier. */
export const pointKey = (p: NavPoint) => (p.id !== undefined ? String(p.id) : p.ident);

/** The selection within a list after one FMS knob click or ENT, staying within the list. */
export const stepIndex = (index: number, step: number, count: number) =>
  Math.max(0, Math.min(count - 1, index + step));

/**
 * Keeps a selected item's place in a list: the same item, or the first one if it has gone.
 * Returns -1 for an empty list.
 */
export function indexOfKey<T>(list: readonly Ranged<T>[], key: (t: T) => string, k: string | null) {
  if (list.length === 0) return -1;
  const found = k === null ? -1 : list.findIndex((r) => key(r.item) === k);
  return found >= 0 ? found : 0;
}

// --- Fetching the nearest airports as the aircraft moves ---------------------------------------

/** The nearest airports are fetched again after flying this far. */
export const AIRPORTS_REFETCH_NM = 2;

export interface NearestAirportsDataDeps {
  fetch(position: LatLon): Promise<AirportDetails[]>;
}

/**
 * The airports the Nearest Airports Page lists, fetched around the aircraft and again every few
 * miles. The page sorts them by the live position.
 */
export function createNearestAirportsData(deps: NearestAirportsDataDeps) {
  const store = createStore<{ airports: readonly AirportDetails[] }>({ airports: [] });
  let centre: LatLon | null = null;
  let fetching = false;
  let generation = 0;

  const update = (position: LatLon) => {
    if (fetching || (centre && distanceNm(centre, position) < AIRPORTS_REFETCH_NM)) return;
    fetching = true;
    const started = generation;
    deps
      .fetch(position)
      .then((airports) => {
        if (started !== generation) return;
        centre = position;
        store.set({ airports });
      })
      .catch(() => {
        // Try again on a later update; the list keeps what it had.
      })
      .finally(() => {
        if (started === generation) fetching = false;
      });
  };

  /** A new provider or recording: the aircraft may be anywhere now. */
  const reset = () => {
    generation += 1;
    fetching = false;
    centre = null;
    store.set({ airports: [] });
  };

  return { store, update, reset };
}

export type NearestAirportsData = ReturnType<typeof createNearestAirportsData>;

// --- Display formats ---------------------------------------------------------------------------

/** "058°": a bearing as the nearest lists show it, 1–360. */
export const formatBearing = (deg: number) => `${String(toCourse(deg)).padStart(3, '0')}°`;

/** "12.0": distance in NM with one decimal. */
export const formatDistance = (nm: number) => nm.toFixed(1);

const formatDegMin = (value: number, degDigits: number) => {
  const abs = Math.abs(value);
  let deg = Math.floor(abs);
  let min = Number(((abs - deg) * 60).toFixed(2));
  if (min >= 60) {
    deg += 1;
    min = 0;
  }
  return `${String(deg).padStart(degDigits, '0')}°${min.toFixed(2).padStart(5, '0')}'`;
};

/** "N 39°07.22'" (Pilot's Guide figures 4-11, 5-26). */
export const formatLatitude = (lat: number) => `${lat < 0 ? 'S' : 'N'} ${formatDegMin(lat, 2)}`;

/** "W095°41.22'". */
export const formatLongitude = (lon: number) => `${lon < 0 ? 'W' : 'E'}${formatDegMin(lon, 3)}`;

/** Countries whose ISO region code is the familiar state or province abbreviation. */
const STATE_COUNTRIES = new Set(['US', 'CA', 'AU']);

/**
 * The city line of an airport ("Atchison KS" in Fig. 5-30): the municipality, with the state
 * where the region code is one. Inferred: the database has no Garmin city names.
 */
export function cityLabel(p: NavPoint): string {
  const city = p.municipality?.trim() ?? '';
  const [country, state] = (p.region ?? '').split('-');
  const suffix = state && STATE_COUNTRIES.has(country) ? state : '';
  return [city, suffix].filter(Boolean).join(' ');
}

/** "16-34": a runway's designation, both ends. */
export function runwayDesignation(r: Runway): string {
  return [r.leIdent, r.heIdent].filter(Boolean).join('-') || '---';
}

const SURFACE_LABELS: Record<RunwaySurfaceType, string> = {
  HARD: 'Hard',
  TURF: 'Turf',
  SEALED: 'Sealed',
  GRAVEL: 'Gravel',
  DIRT: 'Dirt',
  SOFT: 'Soft',
  UNKNOWN: 'Unknown',
  WATER: 'Water',
};

/** "Hard Surface" (Fig. 5-26); the other surface names are the guide's list (5.3). */
export const surfaceLabel = (r: Runway) => `${SURFACE_LABELS[r.surfaceType] ?? 'Unknown'} Surface`;

/**
 * Runway lighting. The guide's types are No Lights, Part Time, Full Time, Unknown and PCL Freq
 * (5.3); the database only says whether a runway is lit, so a lit one shows "Lights" as in
 * Fig. 5-26 (inferred).
 */
export function lightingLabel(r: Runway): string {
  if (r.lighted === true) return 'Lights';
  if (r.lighted === false) return 'No Lights';
  return 'Unknown';
}

/** "5000FT x 75FT". */
export function runwaySize(r: Runway): string {
  const ft = (v?: number | null) => (v ? `${v}FT` : '____FT');
  return `${ft(r.lengthFt)} x ${ft(r.widthFt)}`;
}

/** Open runways, as the Runways box lists them. */
export const openRunways = (details: AirportDetails | null) =>
  details?.runways.filter((r) => !r.closed) ?? [];

/** The length of an airport's longest open runway in feet, or null if none has a length. */
export function longestRunwayFt(details: AirportDetails | null): number | null {
  const lengths = openRunways(details)
    .map((r) => r.lengthFt ?? 0)
    .filter((ft) => ft > 0);
  return lengths.length ? Math.max(...lengths) : null;
}

/**
 * VOR class in the Information box: High Altitude, Low Altitude or Terminal (5.3, "VORs").
 * OurAirports' usage types map HI and BOTH (the high class serves low altitudes too) to High
 * Altitude: inferred.
 */
export function vorClass(p: NavPoint): string {
  switch (p.usageType) {
    case 'HI':
    case 'BOTH':
      return 'High Altitude';
    case 'LO':
      return 'Low Altitude';
    case 'TERMINAL':
      return 'Terminal';
    default:
      return 'VOR';
  }
}

/** "13°E": magnetic variation, or "" when the database doesn't have it. */
export function formatMagVar(deg?: number | null): string {
  if (deg === undefined || deg === null) return '';
  const rounded = Math.round(Math.abs(deg));
  if (rounded === 0) return '0°';
  return `${rounded}°${deg < 0 ? 'W' : 'E'}`;
}

/**
 * The rows of a list a box shows: `visible` rows around the selection, so the cursor stays in
 * view as it scrolls (5 airports, 12 VORs: Pilot's Guide 5.3).
 */
export function visibleWindow(count: number, selected: number, visible: number) {
  const start = Math.max(0, Math.min(selected - Math.floor(visible / 2), count - visible));
  return { start, end: Math.min(count, start + visible) };
}
