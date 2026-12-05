import {
  approachGlidepath,
  FinalApproachPath,
  isGpsApproach,
  legIndexOf,
  ServiceLevel,
} from './fms/approach';
import { activeApproachLeg, approachStartIndex, FlightPlanState, routeOf } from './fms/flightPlan';
import { bearingDeg, distanceNm, LatLon, normalize180 } from './fms/geo';
import { GlidepathDeviation } from './autopilot';

/**
 * GPS approach guidance: the flight phase and the automatic GPS CDI scale, and the glidepath of
 * an RNAV (GPS) approach for the Glidepath Indicator and GP mode.
 *
 * Flight phase and CDI scale (Pilot's Guide 190-02177-00, 2.1 "GPS CDI Scaling", Table 2-2,
 * Figures 2-23 and 2-25). Confirmed:
 * - En route the full-scale deflection is 2.0 NM (ENR). Within 31 NM of the destination it
 *   narrows to 1.0 NM over 1 NM (TERM), and within 30 NM of the departure airport it is 1.0 NM,
 *   widening to 2.0 NM over 1 NM beyond.
 * - The approach scale comes in within 2 NM of the FAF once the approach is active: with the FAF
 *   the active waypoint, the ground track and the bearing to the FAF must both be within 45° of
 *   the final approach course. It is annunciated with the approach service level (LPV, L/VNAV,
 *   LNAV+V, LNAV; Table 5-11).
 * - For LPV and L/VNAV the scale goes from 1.0 NM down to the course width at the threshold,
 *   angular from the database (Figure 2-25). A missed approach is 0.3 NM (MAPR).
 * - Annunciations are magenta, to the right of the course pointer on the HSI (Table 5-11).
 *
 * From the sim (Working Title NXi, NavdataComputer): the scale falls linearly from 1.0 NM 2 NM
 * before the FAF to 0.3 NM at it.
 *
 * Inferred:
 * - After the FAF, LPV and L/VNAV use the angular scale capped at 0.3 NM. The angle is the course
 *   width at the threshold seen from the GARP, 305 m beyond the FPAP (the ICAO FAS convention).
 *   LNAV and LNAV+V hold 0.3 NM (their own narrowing to 350 ft, Figure 2-24, isn't modelled).
 * - Before the FAF, the linear fall ends at the scale the final approach starts with, so the CDI
 *   doesn't jump at the FAF.
 * - The destination is the approach's missed approach point (the runway threshold here) when an
 *   approach is loaded, and otherwise the last waypoint if it is an airport; the departure airport
 *   is the first waypoint if it is an airport. The phase is worked out afresh from where the
 *   aircraft is; departure procedures (DPRT), oceanic flight (OCN), the "System CDI" setting on
 *   the Aux - System Setup 1 Page and amber cautionary annunciations aren't modelled.
 * - A LOC/ILS approach's final course is flown on the localizer, so it never gets an approach
 *   phase: GPS stays TERM up to the switch to LOC.
 */
export type FlightPhase = 'ENR' | 'TERM' | 'MAPR' | ServiceLevel;

export interface GpsCdiScale {
  /** The HSI's flight phase annunciation. */
  phase: FlightPhase;
  /** Full-scale deflection (two dots), nautical miles. */
  fullScaleNm: number;
}

export const ENROUTE_SCALE_NM = 2;
export const TERMINAL_SCALE_NM = 1;
export const APPROACH_SCALE_NM = 0.3;
/** The missed approach scale (Table 2-2). */
export const MISSED_APPROACH_SCALE_NM = 0.3;
/** Terminal area radius around the destination, and around the departure airport. */
export const DESTINATION_TERMINAL_NM = 31;
export const DEPARTURE_TERMINAL_NM = 30;
/** The scale changes between terminal and en route over this distance. */
const SCALE_TRANSITION_NM = 1;
/** The approach scale comes in within this distance of the FAF. */
export const FAF_TRANSITION_NM = 2;
/** With the FAF active, track and bearing must be within this of the final course. */
export const FAF_ALIGNMENT_DEG = 45;
/** The GARP lies this far beyond the FPAP, along the final course (ICAO FAS data). */
const GARP_BEYOND_FPAP_M = 305;
const M_PER_NM = 1852;
const FT_PER_NM = 6076.12;

const lerp = (from: number, to: number, t: number) => from + (to - from) * t;
const clamp01 = (t: number) => Math.min(Math.max(t, 0), 1);
const isAirport = (wp: { type: string } | undefined) => !!wp && wp.type.includes('airport');

/** The final approach course, degrees true: from the threshold towards the FPAP. */
export const finalCourse = (path: FinalApproachPath) =>
  bearingDeg(ltpOf(path), { latitude: path.fpapLatitude, longitude: path.fpapLongitude });

const ltpOf = (path: FinalApproachPath): LatLon => ({
  latitude: path.ltpLatitude,
  longitude: path.ltpLongitude,
});

/**
 * Distance before the threshold along the final approach course, nautical miles: + on the
 * approach side, - past it.
 */
export function distanceBeforeThresholdNm(path: FinalApproachPath, position: LatLon): number {
  const ltp = ltpOf(path);
  const d = distanceNm(ltp, position);
  if (d === 0) return 0;
  const off = normalize180(bearingDeg(ltp, position) - (finalCourse(path) + 180));
  return d * Math.cos((off * Math.PI) / 180);
}

/**
 * The angular full-scale deflection of an LPV or L/VNAV final at the aircraft, nautical miles:
 * the course width at the threshold, splaying out from the GARP.
 */
export function angularScaleNm(path: FinalApproachPath, position: LatLon): number {
  const fpap = { latitude: path.fpapLatitude, longitude: path.fpapLongitude };
  const ltpToGarpNm = distanceNm(ltpOf(path), fpap) + GARP_BEYOND_FPAP_M / M_PER_NM;
  const halfAngleTan = path.courseWidthM / M_PER_NM / ltpToGarpNm;
  const toGarpNm = distanceBeforeThresholdNm(path, position) + ltpToGarpNm;
  return Math.max(toGarpNm, 0) * halfAngleTan;
}

/** The full-scale deflection on the final approach (after the FAF) of a GPS approach. */
function finalScaleNm(level: ServiceLevel, path: FinalApproachPath | null, position: LatLon) {
  if (path && (level === 'LPV' || level === 'L/VNAV')) {
    return Math.min(APPROACH_SCALE_NM, angularScaleNm(path, position));
  }
  return APPROACH_SCALE_NM;
}

/** Terminal scale near the destination or departure airport, else en route. */
function terminalOrEnroute(plan: FlightPlanState, position: LatLon): GpsCdiScale {
  const route = routeOf(plan);
  const destination = plan.approach
    ? plan.approach.legs.find((leg) => leg.role === 'MAP')?.fix
    : isAirport(route[route.length - 1])
      ? route[route.length - 1]
      : undefined;
  const departure = !plan.approach || route.length > plan.approach.legs.length ? route[0] : null;
  let scale = ENROUTE_SCALE_NM;
  if (destination) {
    const t = clamp01(DESTINATION_TERMINAL_NM - distanceNm(position, destination));
    scale = Math.min(scale, lerp(ENROUTE_SCALE_NM, TERMINAL_SCALE_NM, t / SCALE_TRANSITION_NM));
  }
  if (departure && isAirport(departure)) {
    const t = clamp01(distanceNm(position, departure) - DEPARTURE_TERMINAL_NM);
    scale = Math.min(scale, lerp(TERMINAL_SCALE_NM, ENROUTE_SCALE_NM, t / SCALE_TRANSITION_NM));
  }
  return { phase: scale < ENROUTE_SCALE_NM ? 'TERM' : 'ENR', fullScaleNm: scale };
}

/** The flight phase and the GPS CDI's full-scale deflection now. */
export function gpsCdiScale(
  plan: FlightPlanState,
  position: LatLon,
  groundTrackDeg: number
): GpsCdiScale {
  const leg = activeApproachLeg(plan);
  const approach = plan.approach;
  if (!leg || !approach) return terminalOrEnroute(plan, position);
  if (leg.missed) return { phase: 'MAPR', fullScaleNm: MISSED_APPROACH_SCALE_NM };

  const procedure = approach.procedure;
  const level = procedure.serviceLevel;
  const fafIndex = legIndexOf(approach, 'FAF');
  if (!isGpsApproach(procedure) || !level || fafIndex < 0) return terminalOrEnroute(plan, position);

  const legIndex = plan.activeIndex - approachStartIndex(plan);
  const path = procedure.finalApproachPath;
  if (legIndex > fafIndex) {
    return { phase: level, fullScaleNm: finalScaleNm(level, path, position) };
  }
  if (legIndex < fafIndex) return { phase: 'TERM', fullScaleNm: TERMINAL_SCALE_NM };

  // Flying to the FAF: the approach scale comes in within 2 NM, if lined up with the final.
  const faf = leg.fix;
  const toFaf = distanceNm(position, faf);
  const course = path ? finalCourse(path) : bearingDeg(faf, approach.legs[fafIndex + 1].fix);
  const aligned =
    Math.abs(normalize180(groundTrackDeg - course)) <= FAF_ALIGNMENT_DEG &&
    Math.abs(normalize180(bearingDeg(position, faf) - course)) <= FAF_ALIGNMENT_DEG;
  if (!aligned || toFaf >= FAF_TRANSITION_NM) {
    return { phase: 'TERM', fullScaleNm: TERMINAL_SCALE_NM };
  }
  const atFaf = finalScaleNm(level, path, faf);
  const t = (FAF_TRANSITION_NM - toFaf) / FAF_TRANSITION_NM;
  return { phase: level, fullScaleNm: lerp(TERMINAL_SCALE_NM, atFaf, t) };
}

// --- The glidepath ---------------------------------------------------------------------------
//
// The Glidepath Indicator (2.1 "Vertical Deviation", Figure 2-13), confirmed:
// - It shows for GPS approach service levels with vertical guidance (LPV, L/VNAV, LNAV+V here),
//   with GPS the selected navigation source, in the Glideslope Indicator's place: a grey "G" over
//   the same scale.
// - A solid magenta diamond once the FAF is the active waypoint. Before that, while inbound to the
//   fix ahead of the FAF, a hollow grey diamond previews it.
// - Full scale (two dots) is angular, at most ±492 ft and at least ±49 ft for LPV, ±148 ft for the
//   others. "NO GP" replaces the diamond if the approach downgrades past the FAF.
//
// From the sim (Working Title NavdataComputer): the angular full scale is 0.8°.
//
// Inferred:
// - The glidepath passes the threshold crossing height over the LTP at the glidepath angle (the
//   FAS data block's definition), measured along the final course; distances are to where it meets
//   the runway (the GPIP). It is valid on the approach side of the GPIP only.
// - Like the Glideslope Indicator it uses the aircraft's altitude, not the altimeter's.
// - "NO GP" shows once the deviation is invalid after the FAF (past the GPIP); downgrades aren't
//   modelled. The indicator goes when the missed approach is active.

/** Angular full-scale deflection of the glidepath (Working Title). */
export const GP_FULL_SCALE_DEG = 0.8;
export const GP_MAX_FULL_SCALE_FT = 492;
export const GP_MIN_FULL_SCALE_FT: Record<ServiceLevel, number> = {
  LPV: 49,
  'L/VNAV': 148,
  'LNAV+V': 148,
  LNAV: 148,
};

export interface GlidepathGeometry {
  /** Height of the glidepath above the aircraft, feet: + below the path. */
  deviationFt: number;
  /** Full-scale deflection here, feet. */
  fullScaleFt: number;
  /** Distance to where the glidepath meets the runway, feet. */
  distanceFt: number;
}

/** The aircraft against an approach's glidepath, or null past where it meets the runway. */
export function glidepathGeometry(
  path: FinalApproachPath,
  level: ServiceLevel,
  position: LatLon,
  altitudeFt: number
): GlidepathGeometry | null {
  const tan = Math.tan((path.glidepathAngleDeg * Math.PI) / 180);
  const distanceFt = distanceBeforeThresholdNm(path, position) * FT_PER_NM + path.tchFt / tan;
  if (!(distanceFt > 0)) return null;
  const pathHeightFt = distanceFt * tan;
  const fullScaleFt = Math.min(
    Math.max(
      distanceFt * Math.tan((GP_FULL_SCALE_DEG * Math.PI) / 180),
      GP_MIN_FULL_SCALE_FT[level]
    ),
    GP_MAX_FULL_SCALE_FT
  );
  return {
    deviationFt: pathHeightFt - (altitudeFt - path.ltpElevationFt),
    fullScaleFt,
    distanceFt,
  };
}

/** The diamond's deviation in dots (glidepath above the aircraft +), hollow grey as a preview. */
export type GlidepathIndication =
  | { kind: 'diamond'; dots: number; preview: boolean }
  | { kind: 'noGp' };

export interface GlidepathInputs {
  plan: FlightPlanState;
  /** Whether GPS is the CDI's source. */
  gpsSource: boolean;
  position: LatLon | null;
  altitudeFt: number;
}

/** Where the active waypoint is against the FAF of a GPS approach with a glidepath. */
function glidepathStage(plan: FlightPlanState) {
  const approach = plan.approach;
  const glidepath = approach ? approachGlidepath(approach.procedure) : null;
  const leg = activeApproachLeg(plan);
  if (!approach || !glidepath || !leg || leg.missed) return null;
  const fafIndex = legIndexOf(approach, 'FAF');
  const legIndex = plan.activeIndex - approachStartIndex(plan);
  if (fafIndex < 0 || legIndex < fafIndex - 1) return null;
  return { ...glidepath, pastPreview: legIndex >= fafIndex };
}

/** What the Glidepath Indicator shows, or null while it isn't shown. */
export function glidepathIndication(inputs: GlidepathInputs): GlidepathIndication | null {
  if (!inputs.gpsSource || !inputs.position) return null;
  const stage = glidepathStage(inputs.plan);
  if (!stage) return null;
  const g = glidepathGeometry(stage.path, stage.level, inputs.position, inputs.altitudeFt);
  if (!g) return stage.pastPreview ? { kind: 'noGp' } : null;
  return {
    kind: 'diamond',
    dots: (2 * g.deviationFt) / g.fullScaleFt,
    preview: !stage.pastPreview,
  };
}

/**
 * The glidepath as GP mode sees it, or null while it isn't valid: GPS the source, a GPS approach
 * with a glidepath active and the deviation valid. GP may capture only with the FAF or a later
 * waypoint active, the CDI within full scale (`cdiDots`) and sequencing not suspended (7.3).
 */
export function glidepathDeviation(
  inputs: GlidepathInputs & { cdiDots: number | null; suspended: boolean }
): GlidepathDeviation | null {
  if (!inputs.gpsSource || !inputs.position) return null;
  const stage = glidepathStage(inputs.plan);
  if (!stage) return null;
  const g = glidepathGeometry(stage.path, stage.level, inputs.position, inputs.altitudeFt);
  if (!g) return null;
  const withinFullScale = inputs.cdiDots !== null && Math.abs(inputs.cdiDots) < 2;
  return {
    deviationFt: g.deviationFt,
    angleDeg: stage.path.glidepathAngleDeg,
    capturable: stage.pastPreview && withinFullScale && !inputs.suspended,
  };
}

/**
 * The GPS approach APR flies, or null: a GPS approach loaded in the active flight plan with the
 * active waypoint on the plan (7.3 "Selecting GPS Approach Mode").
 */
export function loadedGpsApproach(plan: FlightPlanState): { hasGlidepath: boolean } | null {
  const approach = plan.approach;
  if (!approach || !isGpsApproach(approach.procedure)) return null;
  if (plan.directTo && !plan.directTo.onRoute) return null;
  return { hasGlidepath: approachGlidepath(approach.procedure) !== null };
}
