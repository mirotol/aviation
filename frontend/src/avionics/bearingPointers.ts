import { createStore } from './core/store';
import { bearingDeg, distanceNm, LatLon } from './fms/geo';
import { ActiveLegInfo } from './fms/flightPlan';
import { formatNavFrequency, isLocalizerFrequency } from './navRadios';
import { toCourse } from './cdi';
import { NavPoint } from '../providers/WebSocketContext';

/**
 * The two bearing pointers on the HSI and their Bearing Information Windows (Pilot's Guide
 * 190-02177-00, 2.1 "Bearing Pointers and Information Windows", Figure 2-18).
 *
 * Confirmed (Garmin):
 * - PFD Opt > Bearing 1 / Bearing 2 cycle each pointer off → NAV1 → NAV2 → GPS → (optional ADF)
 *   → off. The 172S carries no ADF unless one is installed as an option, so the cycle skips it.
 * - The pointers are cyan, single-line (BRG1) or double-line (BRG2), and separated from the CDI
 *   by a white ring.
 * - The window below the HSI shows the source, a pointer icon, the station or waypoint identifier
 *   and the GPS-derived great circle distance to it; Figure 2-18 also shows the bearing. Being
 *   GPS-derived, the distance needs no DME, so NAV sources show it too.
 * - A NAV source shows its frequency until a station is in range, then the station identifier.
 *   GPS shows the active waypoint's identifier.
 * - With a NAV radio not receiving a VOR, or GPS without an active waypoint, the pointer is
 *   removed and the window shows dashes. With an ILS frequency tuned, the pointer is removed.
 *
 * From the sim (Working Title NXi, `Shared/UI/Menus/PFDOptMenu.ts` and `BottomInfoPanel.tsx`):
 * Bearing 1 is PFD Opt slot 4 and Bearing 2 slot 6; window colours (distance and bearing magenta,
 * identifier white, source cyan); "ILS" in place of the identifier on a localizer frequency.
 *
 * Inferred: both pointers start off; distance has one decimal below 100 NM; the dashes take the
 * place of the bearing and distance (and of the identifier for GPS, which has no frequency).
 *
 * Bearings are true: the simulator has no magnetic variation, and its headings and courses are
 * all true (as in `navReceiver.ts`).
 */
export type BearingSource = 'NAV1' | 'NAV2' | 'GPS';
/** A pointer's source, or null while the pointer is off. */
export type BearingSetting = BearingSource | null;
/** BRG1 is 0, BRG2 is 1. */
export type BearingIndex = 0 | 1;

export interface BearingPointersState {
  sources: readonly [BearingSetting, BearingSetting];
}

const CYCLE: readonly BearingSetting[] = [null, 'NAV1', 'NAV2', 'GPS'];

/** The next source in the Bearing softkey cycle. */
export const nextBearingSource = (source: BearingSetting): BearingSetting =>
  CYCLE[(CYCLE.indexOf(source) + 1) % CYCLE.length];

export function createBearingPointers() {
  const store = createStore<BearingPointersState>({ sources: [null, null] });

  /** Bearing 1 / Bearing 2 softkey: the pointer's next source. */
  const cycle = (index: BearingIndex) =>
    store.set((s) => {
      const sources = [...s.sources] as [BearingSetting, BearingSetting];
      sources[index] = nextBearingSource(sources[index]);
      return { sources };
    });

  return { store, cycle };
}

export type BearingPointers = ReturnType<typeof createBearingPointers>;

/** A NAV radio as a bearing pointer needs it: its active frequency and the station received. */
export interface BearingNavSignal {
  frequency: number;
  station: NavPoint | null;
}

/** What one bearing pointer and its information window show. */
export interface BearingIndication {
  source: BearingSource;
  /** Bearing to the station or waypoint, degrees true; null removes the pointer. */
  bearing: number | null;
  /** GPS-derived great circle distance, nautical miles; null shows dashes. */
  distance: number | null;
  /** Station or waypoint identifier, the frequency while out of range, "ILS", or null (dashes). */
  ident: string | null;
}

/** What a pointer shows from its source, or null while it is off. */
export function bearingIndication(
  source: BearingSetting,
  position: LatLon | null,
  leg: ActiveLegInfo | null,
  nav: readonly [BearingNavSignal, BearingNavSignal]
): BearingIndication | null {
  if (source === null) return null;
  if (source === 'GPS') {
    return leg
      ? { source, bearing: leg.bearing, distance: leg.distance, ident: leg.to.ident }
      : { source, bearing: null, distance: null, ident: null };
  }
  const { frequency, station } = nav[source === 'NAV1' ? 0 : 1];
  if (isLocalizerFrequency(frequency)) {
    return { source, bearing: null, distance: null, ident: 'ILS' };
  }
  if (!station || !position) {
    return { source, bearing: null, distance: null, ident: formatNavFrequency(frequency) };
  }
  return {
    source,
    bearing: bearingDeg(position, station),
    distance: distanceNm(position, station),
    ident: station.ident,
  };
}

/** Window distance: one decimal below 100 NM, whole miles above, dashes without one. */
export const formatBearingDistance = (nm: number | null) =>
  nm === null ? '--.-' : nm < 99.95 ? nm.toFixed(1) : String(Math.round(nm));

/** Window bearing on the 001–360 scale, or dashes. */
export const formatBearing = (deg: number | null) =>
  deg === null ? '---' : String(toCourse(deg)).padStart(3, '0');
