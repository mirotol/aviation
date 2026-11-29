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
 * Heading to fly to join and track a course: the course itself when on it, turning up to 45°
 * towards the line when off it.
 */
export function interceptHeading(courseDeg: number, crossTrackNm: number): number {
  const intercept = Math.max(
    -MAX_INTERCEPT_DEG,
    Math.min(MAX_INTERCEPT_DEG, crossTrackNm * INTERCEPT_DEG_PER_NM)
  );
  return normalize360(courseDeg - intercept);
}
