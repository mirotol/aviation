import { createStore } from './core/store';
import { BezelEvent, isKnobPush, isKnobTurn } from './core/bezel';
import { courseCrossTrackNm, LatLon, normalize180, normalize360 } from './fms/geo';
import { ActiveLegInfo } from './fms/flightPlan';

/**
 * The CDI's course: the pilot-selected course (CRS) and GPS OBS mode.
 *
 * GPS (the FMS) is the only navigation source: there are no NAV radios yet, so the CDI softkey
 * has nothing to cycle to. On the G1000 NXi the small CRS knob sets the course only for VOR/LOC
 * or in GPS OBS mode ("when the VOR1, VOR2, or OBS/SUSP mode is selected", Pilot's Guide
 * 190-02177-00). With GPS sequencing a flight plan, the FMS owns the desired track, so the knob
 * is ignored until the pilot presses the OBS softkey.
 *
 * In OBS mode:
 * - Waypoint sequencing is suspended; the active waypoint stays the reference after passing it.
 * - The CRS knob turns the course through the active waypoint, 1° per click, 360 ↔ 001.
 * - Pushing the CRS/BARO knob syncs the course to the bearing to the active waypoint (which
 *   re-centres the CDI).
 *
 * The push always belongs to the course, never to BARO: "Press the CRS Knob to synchronize the
 * Selected Course with the bearing to the next waypoint" (Pilot's Guide), and the Working Title
 * NXi's CourseKnobInputHandler syncs on every push while its baro knob has no push at all.
 * Outside OBS mode the synced course isn't shown, so the push has no visible effect. Standard
 * pressure is on PFD Opt > STD Baro.
 */
export interface CdiState {
  obsActive: boolean;
  /** Selected course, degrees, 1–360 (north is 360, as the G1000 shows it). */
  selectedCourse: number;
}

export interface CdiDeps {
  /** The active leg, or null without a flight plan. */
  activeLeg(): ActiveLegInfo | null;
}

/** One click of the CRS knob, wrapping 360 ↔ 001. */
export const stepCourse = (course: number, step: number) =>
  normalize360(Math.round(course) - 1 + step) + 1;

/** A bearing rounded to a whole degree on the 1–360 course scale. */
export const toCourse = (deg: number) => normalize360(Math.round(deg) - 1) + 1;

export function createCdi(deps: CdiDeps) {
  const store = createStore<CdiState>({ obsActive: false, selectedCourse: 360 });

  /** OBS softkey: enters OBS mode on the current desired track, or returns to sequencing. */
  const toggleObs = () => {
    if (store.get().obsActive) {
      store.set({ obsActive: false });
      return;
    }
    const leg = deps.activeLeg();
    // OBS is only available with an active leg.
    if (leg) store.set({ obsActive: true, selectedCourse: toCourse(leg.dtk) });
  };

  const cancelObs = () => store.set({ obsActive: false });

  /** Small ring of the CRS/BARO knob (course), and its push. */
  const handle = (e: BezelEvent): boolean => {
    if (isKnobTurn(e, 'CRS_BARO', 'inner')) {
      // Ignored outside OBS mode: the FMS controls the desired track.
      if (store.get().obsActive) {
        const step = e.dir === 'inc' ? 1 : -1;
        store.set((s) => ({ selectedCourse: stepCourse(s.selectedCourse, step) }));
      }
      return true;
    }
    if (isKnobPush(e, 'CRS_BARO')) {
      const leg = deps.activeLeg();
      if (leg) store.set({ selectedCourse: toCourse(leg.bearing) });
      return true;
    }
    return false;
  };

  return { store, handle, toggleObs, cancelObs };
}

export type Cdi = ReturnType<typeof createCdi>;

/** What the HSI's course pointer and deviation bar show. */
export interface CourseGuidance {
  /** Course pointer, degrees true. */
  course: number;
  /** Distance right (+) or left (-) of the course line, nautical miles. */
  crossTrack: number;
  /** Whether the course leads to the active waypoint (TO) or away from it (FROM). */
  toFrom: 'TO' | 'FROM';
}

/**
 * Course guidance for the active leg: the FMS leg normally, or in OBS mode the selected course
 * through the active waypoint.
 */
export function courseGuidance(
  leg: ActiveLegInfo,
  cdi: CdiState,
  position: LatLon
): CourseGuidance {
  if (!cdi.obsActive) return { course: leg.dtk, crossTrack: leg.crossTrack, toFrom: 'TO' };
  const course = cdi.selectedCourse;
  return {
    course,
    crossTrack: courseCrossTrackNm(leg.to, course, position),
    toFrom: Math.abs(normalize180(leg.bearing - course)) <= 90 ? 'TO' : 'FROM',
  };
}

/** Intercept angle per nautical mile off course, and the largest intercept angle. */
const INTERCEPT_DEG_PER_NM = 60;
const MAX_INTERCEPT_DEG = 45;

/**
 * Ground track to fly to join and track a course: the course itself when on it, turning up to
 * 45° towards the line when off it. In still air it is also the heading to fly; with wind,
 * `headingForTrack` adds the drift.
 */
export function interceptTrack(courseDeg: number, crossTrackNm: number): number {
  const intercept = Math.max(
    -MAX_INTERCEPT_DEG,
    Math.min(MAX_INTERCEPT_DEG, crossTrackNm * INTERCEPT_DEG_PER_NM)
  );
  return normalize360(courseDeg - intercept);
}

// --- Wind drift ------------------------------------------------------------------------------
//
// GPS Navigation Mode "acquires and tracks" the course (Pilot's Guide 190-02177-00, Section 7,
// Navigation Modes): it captures the leg at about 45° and then holds the line over the ground,
// so in a crosswind it must fly a heading into the wind. The Working Title NXi does the same:
// LNavComputer turns the cross-track error into a course to steer that is a ground track, and
// APGpsSteerDirector flies it against `ground_track_true`. Here the GPS steering produces a
// desired track, and the measured drift (heading minus track, as the GPS sees it) turns that
// into the heading the aircraft is told to fly. The true wind is never read.

/** Largest drift correction, degrees: more than any wind a 172 can fly in. */
export const MAX_DRIFT_DEG = 30;
/** Below this ground speed (taxiing, or a stall in a gale) the track says nothing about drift. */
export const MIN_DRIFT_GROUND_SPEED_KT = 30;
/** The drift estimate only learns with the wings within this bank of level. */
export const DRIFT_WINGS_LEVEL_DEG = 5;
/** Time constant of the drift low-pass filter, seconds. */
export const DRIFT_TIME_CONSTANT_S = 3;

/** Drift angle, degrees: heading minus ground track, right drift negative. 0 when too slow. */
export function measuredDrift(headingDeg: number, trackDeg: number, groundSpeedKt: number) {
  if (!(groundSpeedKt >= MIN_DRIFT_GROUND_SPEED_KT)) return 0;
  const drift = normalize180(headingDeg - trackDeg);
  return Math.max(-MAX_DRIFT_DEG, Math.min(MAX_DRIFT_DEG, drift));
}

/** Heading that makes good a ground track, given the drift angle. */
export const headingForTrack = (trackDeg: number, driftDeg: number) =>
  normalize360(trackDeg + driftDeg);

/** What the drift filter needs from one telemetry sample. */
export interface DriftSample {
  heading: number;
  track: number;
  groundSpeed: number;
  roll: number;
  /** Epoch milliseconds. */
  timestamp: number;
}

/**
 * A low-passed drift angle. It learns only while the wings are roughly level, so the lag of the
 * track behind the heading in a turn doesn't swing the correction about; through a turn it holds
 * the last estimate. Starts (and resets) at no drift, which is exactly today's still-air steering.
 */
export function createDriftFilter() {
  let drift = 0;
  let lastTimestamp: number | null = null;

  const update = (s: DriftSample) => {
    // Clamped so a pause, a seek in a recording or a reconnect can't make it jump.
    const dtS =
      lastTimestamp === null ? 0 : Math.max(0, Math.min(1, (s.timestamp - lastTimestamp) / 1000));
    lastTimestamp = s.timestamp;
    if (Math.abs(s.roll) > DRIFT_WINGS_LEVEL_DEG) return drift;
    const alpha = 1 - Math.exp(-dtS / DRIFT_TIME_CONSTANT_S);
    drift += (measuredDrift(s.heading, s.track, s.groundSpeed) - drift) * alpha;
    return drift;
  };

  const reset = () => {
    drift = 0;
    lastTimestamp = null;
  };

  return { update, reset, get: () => drift };
}

export type DriftFilter = ReturnType<typeof createDriftFilter>;

/**
 * The heading GPS mode flies: a track straight to the active waypoint, or in OBS mode a track
 * that joins and holds the selected course through it, corrected for the drift.
 */
export function gpsSteeringHeading(
  leg: ActiveLegInfo,
  guidance: CourseGuidance,
  obsActive: boolean,
  driftDeg: number
): number {
  const track = obsActive ? interceptTrack(guidance.course, guidance.crossTrack) : leg.bearing;
  return headingForTrack(track, driftDeg);
}
