import { NavPoint } from '../../providers/WebSocketContext';

/**
 * Instrument approach procedures from the backend's navigation database
 * (`/api/nav/airport/{code}/approaches`, hand-transcribed from the Finnish AIP; see
 * `data/approaches.NOTICE`), and an approach as the flight plan holds it once loaded.
 *
 * Pilot's Guide 190-02177-00, 5.8 "Procedures" and "Approaches": an approach is defined by the
 * procedure and a transition. Loading adds it to the end of the flight plan; only one approach can
 * be loaded at a time, and a new one replaces it.
 */

/** What a fix is to the approach. */
export type FixRole = 'IAF' | 'IF' | 'FAF' | 'MAP' | 'MAHP';
export type AltitudeRule = 'AT' | 'AT_OR_ABOVE' | 'AT_OR_BELOW';

/** A leg as the backend sends it: the fix it ends at. */
export interface ApproachLegData {
  fix: string;
  role: FixRole | null;
  latitude: number;
  longitude: number;
  altitudeFt: number | null;
  altitudeRule: AltitudeRule | null;
}

export interface ApproachTransition {
  /** The transition's name: its first fix. */
  name: string;
  legs: ApproachLegData[];
}

/**
 * The approach service levels an RNAV (GPS) approach can be flown to, as the HSI annunciates them
 * (Pilot's Guide 190-02177-00, 5.8 "Approaches", Table 5-11). L/VNAV and LPV need SBAS; LNAV+V
 * is LNAV with advisory vertical guidance.
 */
export type ServiceLevel = 'LPV' | 'L/VNAV' | 'LNAV+V' | 'LNAV';

/**
 * The final approach segment of an SBAS approach, from its FAS data block: the glide path crosses
 * the landing threshold point (LTP) at the threshold crossing height and rises at the glide path
 * angle; the final course runs from the LTP towards the flight path alignment point (FPAP).
 */
export interface FinalApproachPath {
  ltpLatitude: number;
  ltpLongitude: number;
  /** Threshold elevation, feet. */
  ltpElevationFt: number;
  fpapLatitude: number;
  fpapLongitude: number;
  glidepathAngleDeg: number;
  /** Threshold crossing height, feet. */
  tchFt: number;
  /** Lateral full-scale deflection at the threshold, metres. */
  courseWidthM: number;
}

/** An approach procedure as the backend sends it. */
export interface ApproachProcedure {
  airport: string;
  /** "ILS Z 21", "RNP 21". */
  name: string;
  runway: string;
  /** RNAV is an RNP APCH, flown on GPS. */
  type: 'ILS' | 'LOC' | 'RNAV';
  /** The localizer's identifier; null for RNAV. */
  localizerIdent: string | null;
  /** The approach's primary (localizer) frequency, kHz; null for RNAV. */
  frequencyKhz: number | null;
  /** For RNAV, the best service level the chart publishes minima for; null otherwise. */
  serviceLevel: ServiceLevel | null;
  /** For an RNAV approach with a glidepath, its final approach segment; null otherwise. */
  finalApproachPath: FinalApproachPath | null;
  transitions: ApproachTransition[];
  finalLegs: ApproachLegData[];
  missedLegs: ApproachLegData[];
}

/** The approaches of an airport; empty if it has none. */
export async function fetchApproaches(airport: string): Promise<ApproachProcedure[]> {
  const response = await fetch(`/api/nav/airport/${encodeURIComponent(airport)}/approaches`);
  if (!response.ok) throw new Error(`Approach lookup failed: ${response.status}`);
  return (await response.json()) as ApproachProcedure[];
}

/** A leg of a loaded approach. `fix` is the waypoint the flight plan navigates to. */
export interface ApproachLeg {
  fix: NavPoint;
  role: FixRole | null;
  altitudeFt: number | null;
  altitudeRule: AltitudeRule | null;
  /** Part of the missed approach, after the missed approach point. */
  missed: boolean;
}

/** An approach loaded into the flight plan: the procedure, its transition and its legs. */
export interface LoadedApproach {
  procedure: ApproachProcedure;
  /** The transition's name. */
  transition: string;
  legs: readonly ApproachLeg[];
}

/** The waypoint type of an approach fix (a terminal fix, not an airport or navaid). */
export const APPROACH_FIX_TYPE = 'approach_fix';

const toLeg = (data: ApproachLegData, missed: boolean): ApproachLeg => ({
  fix: {
    ident: data.fix,
    type: APPROACH_FIX_TYPE,
    latitude: data.latitude,
    longitude: data.longitude,
  },
  role: data.role,
  altitudeFt: data.altitudeFt,
  altitudeRule: data.altitudeRule,
  missed,
});

/**
 * The approach with a transition, as the flight plan holds it: the transition's legs, the final
 * approach and the missed approach. A fix ending one segment and starting the next is listed once.
 */
export function buildApproach(
  procedure: ApproachProcedure,
  transitionIndex: number
): LoadedApproach {
  const transition = procedure.transitions[transitionIndex] ?? null;
  const legs: ApproachLeg[] = [];
  const add = (data: ApproachLegData, missed: boolean) => {
    const last = legs[legs.length - 1];
    if (last && last.fix.ident === data.fix) return;
    legs.push(toLeg(data, missed));
  };
  transition?.legs.forEach((leg) => add(leg, false));
  procedure.finalLegs.forEach((leg) => add(leg, false));
  procedure.missedLegs.forEach((leg) => add(leg, true));
  return { procedure, transition: transition?.name ?? '', legs };
}

/**
 * The approach as the Approach Loading list names it: "GPS" to the right of a procedure GPS can
 * fly (5.8 "Approaches").
 */
export const approachListName = (procedure: ApproachProcedure) =>
  isGpsApproach(procedure) ? `${procedure.name} GPS` : procedure.name;

/** "EFRO-ILS Z 21": the approach header in the flight plan (Pilot's Guide Fig. 5-77). */
export const approachTitle = (approach: Pick<LoadedApproach, 'procedure'>) =>
  `${approach.procedure.airport}-${approach.procedure.name}`;

/** The suffix after a fix in the flight plan: "iaf", "faf", "map", "mahp" (Fig. 5-77). */
export function roleSuffix(role: FixRole | null): string {
  switch (role) {
    case 'IAF':
      return 'iaf';
    case 'FAF':
      return 'faf';
    case 'MAP':
      return 'map';
    case 'MAHP':
      return 'mahp';
    default:
      return '';
  }
}

/** "2500FT": the altitude at a fix, or "" without one. */
export const formatLegAltitude = (leg: Pick<ApproachLeg, 'altitudeFt'>) =>
  leg.altitudeFt !== null ? `${leg.altitudeFt}FT` : '';

/** Index of the leg with a role in the approach, or -1. */
export const legIndexOf = (approach: LoadedApproach, role: FixRole) =>
  approach.legs.findIndex((leg) => leg.role === role);

/** Index of the first missed approach leg, or -1 if the approach has none. */
export const missedIndexOf = (approach: LoadedApproach) =>
  approach.legs.findIndex((leg) => leg.missed);

/** Whether the approach is flown on a localizer (ILS or LOC): the GPS→LOC switch applies. */
export const isLocalizerApproach = (procedure: ApproachProcedure) =>
  procedure.type === 'ILS' || procedure.type === 'LOC';

/**
 * Whether GPS flies the whole approach, final course included: the approach list marks it "GPS"
 * (5.8 "Approaches").
 */
export const isGpsApproach = (procedure: ApproachProcedure) => procedure.type === 'RNAV';

/**
 * The glidepath of an RNAV approach, or null without one. Every service level here but LNAV has
 * vertical guidance (LPV and L/VNAV from SBAS, LNAV+V advisory); the Glidepath Indicator and GP
 * mode need it (2.1, 7.3 "Glidepath Mode").
 */
export function approachGlidepath(
  procedure: ApproachProcedure
): { path: FinalApproachPath; level: ServiceLevel } | null {
  const level = procedure.serviceLevel;
  if (!isGpsApproach(procedure) || !procedure.finalApproachPath || !level || level === 'LNAV') {
    return null;
  }
  return { path: procedure.finalApproachPath, level };
}
