import { createStore } from './core/store';
import { BezelEvent, isKnobPush, isKnobTurn } from './core/bezel';
import { courseCrossTrackNm, LatLon, normalize180, normalize360 } from './fms/geo';
import { ActiveLegInfo } from './fms/flightPlan';
import { isLocalizerFrequency, NavIndex } from './navRadios';
import { isLocalizer, localizerGuidance, NavStation, vorGuidance } from './navReceiver';

/**
 * The CDI: its navigation source, the pilot-selected course (CRS) and GPS OBS mode.
 *
 * The CDI softkey cycles the source GPS → NAV1 → NAV2 → GPS (Pilot's Guide 190-02177-00, 2.1
 * "Course Deviation Indicator" and 4.3 "NAV Radio Selection and Activation"). A NAV source is
 * labelled VOR1/VOR2 or LOC1/LOC2 by the frequency tuned, and moves the NAV tuning box to that
 * radio (wired in cockpit.ts).
 *
 * On the G1000 NXi the small CRS knob sets the course only for VOR/LOC or in GPS OBS mode ("when
 * the VOR1, VOR2, or OBS/SUSP mode is selected", Fig. 1-2). With GPS sequencing a flight plan,
 * the FMS owns the desired track, so the knob is ignored until the pilot presses the OBS softkey.
 * Each NAV radio keeps its own course, as a pair of mechanical OBS heads would (inferred: the
 * guide doesn't say whether the course is shared). OBS mode is a GPS mode, so the OBS softkey
 * does nothing with a NAV source (inferred).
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
export type CdiSource = 'GPS' | 'NAV1' | 'NAV2';

export interface CdiState {
  source: CdiSource;
  obsActive: boolean;
  /** GPS OBS course, degrees, 1–360 (north is 360, as the G1000 shows it). */
  selectedCourse: number;
  /** The selected course of NAV1 and NAV2, degrees, 1–360. */
  navCourses: readonly [number, number];
}

export interface CdiDeps {
  /** The active leg, or null without a flight plan. */
  activeLeg(): ActiveLegInfo | null;
  /** Bearing to the station a NAV radio receives, or null without one. */
  bearingToStation?(index: NavIndex): number | null;
}

const NEXT_SOURCE: Record<CdiSource, CdiSource> = { GPS: 'NAV1', NAV1: 'NAV2', NAV2: 'GPS' };

/** The NAV radio of a source, or null for GPS. */
export const navIndexOf = (source: CdiSource): NavIndex | null =>
  source === 'NAV1' ? 0 : source === 'NAV2' ? 1 : null;

/** One click of the CRS knob, wrapping 360 ↔ 001. */
export const stepCourse = (course: number, step: number) =>
  normalize360(Math.round(course) - 1 + step) + 1;

/** A bearing rounded to a whole degree on the 1–360 course scale. */
export const toCourse = (deg: number) => normalize360(Math.round(deg) - 1) + 1;

export function createCdi(deps: CdiDeps) {
  const store = createStore<CdiState>({
    source: 'GPS',
    obsActive: false,
    selectedCourse: 360,
    navCourses: [360, 360],
  });

  /** CDI softkey: the next navigation source. */
  const cycleSource = () => store.set((s) => ({ source: NEXT_SOURCE[s.source] }));

  const setNavCourse = (index: NavIndex, course: number) =>
    store.set((s) => {
      const navCourses = [...s.navCourses] as [number, number];
      navCourses[index] = course;
      return { navCourses };
    });

  /** OBS softkey: enters OBS mode on the current desired track, or returns to sequencing. */
  const toggleObs = () => {
    if (store.get().source !== 'GPS') return;
    if (store.get().obsActive) {
      store.set({ obsActive: false });
      return;
    }
    const leg = deps.activeLeg();
    // OBS is only available with an active leg.
    if (leg) store.set({ obsActive: true, selectedCourse: toCourse(leg.dtk) });
  };

  const cancelObs = () => store.set({ obsActive: false });

  /**
   * The automatic GPS→LOC switch (see `locSwitchRadio`): the CDI changes to the NAV radio and its
   * course to the localizer's. Inferred: the guide only says the CDI rescales (2.1). It warns with
   * CHECK CRS when the selected course is more than 10° off the published localizer course
   * (Appendix A), so the database course is known; setting it here keeps LOC steering, which
   * flies the selected course, on the localizer.
   */
  const switchToLocalizer = (index: NavIndex, courseTrue: number) => {
    const navCourses = [...store.get().navCourses] as [number, number];
    navCourses[index] = toCourse(courseTrue);
    store.set({ source: index === 0 ? 'NAV1' : 'NAV2', obsActive: false, navCourses });
  };

  /** Small ring of the CRS/BARO knob (course), and its push. */
  const handle = (e: BezelEvent): boolean => {
    const nav = navIndexOf(store.get().source);
    if (isKnobTurn(e, 'CRS_BARO', 'inner')) {
      const step = e.dir === 'inc' ? 1 : -1;
      if (nav !== null) {
        setNavCourse(nav, stepCourse(store.get().navCourses[nav], step));
      } else if (store.get().obsActive) {
        // Ignored outside OBS mode: the FMS controls the desired track.
        store.set((s) => ({ selectedCourse: stepCourse(s.selectedCourse, step) }));
      }
      return true;
    }
    if (isKnobPush(e, 'CRS_BARO')) {
      if (nav !== null) {
        // "Return the course pointer to the bearing of the … navigation station" (2.1, HSI).
        const bearing = deps.bearingToStation?.(nav);
        if (bearing != null) setNavCourse(nav, toCourse(bearing));
        return true;
      }
      const leg = deps.activeLeg();
      if (leg) store.set({ selectedCourse: toCourse(leg.bearing) });
      return true;
    }
    return false;
  };

  return { store, handle, toggleObs, cancelObs, cycleSource, switchToLocalizer };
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
  cdi: Pick<CdiState, 'obsActive' | 'selectedCourse'>,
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

/**
 * GPS full-scale deflection (two dots) en route, nautical miles. The scale narrows by flight phase
 * (gpsApproach.ts, Table 2-2); this is the default without one.
 */
export const GPS_ENROUTE_FULL_SCALE_NM = 2;

export type CdiLabel = 'GPS' | 'VOR1' | 'LOC1' | 'VOR2' | 'LOC2';

/** What the HSI's CDI shows, from whichever source is selected. */
export interface CdiIndication {
  source: CdiSource;
  /** Source label on the HSI: magenta GPS, green VOR/LOC. */
  label: CdiLabel;
  /** Course pointer, degrees true, or null without a GPS leg. */
  course: number | null;
  /** The readout beside the HSI: DTK for GPS sequencing, CRS for OBS, VOR and LOC. */
  courseLabel: 'DTK' | 'CRS';
  /**
   * Deviation in dots, right of course (+), not limited to full scale. Null when the deviation
   * isn't valid (no GPS leg, no station received), and then the CDI is not drawn (2.1).
   */
  dots: number | null;
  /** Null when no NAVAID is received: the TO/FROM arrow shows only with a signal. */
  toFrom: 'TO' | 'FROM' | null;
  /** Distance right (+) or left (-) of the course line, NM, for the steering; null if invalid. */
  crossTrack: number | null;
}

/** A NAV radio as the CDI needs it: the active frequency and the station received on it. */
export interface NavSignal {
  frequency: number;
  station: NavStation | null;
}

/**
 * The CDI for the selected source. A GPS deviation is in dots of the current GPS scale:
 * `gpsFullScaleNm` is two dots (see `gpsCdiScale` in gpsApproach.ts).
 */
export function cdiIndication(
  cdi: CdiState,
  leg: ActiveLegInfo | null,
  position: LatLon | null,
  nav: readonly [NavSignal, NavSignal],
  gpsFullScaleNm: number = GPS_ENROUTE_FULL_SCALE_NM
): CdiIndication {
  const index = navIndexOf(cdi.source);
  if (index === null) {
    const guidance = leg && position ? courseGuidance(leg, cdi, position) : null;
    return {
      source: 'GPS',
      label: 'GPS',
      course: guidance?.course ?? null,
      courseLabel: cdi.obsActive ? 'CRS' : 'DTK',
      dots: guidance ? (2 * guidance.crossTrack) / gpsFullScaleNm : null,
      toFrom: guidance?.toFrom ?? null,
      crossTrack: guidance?.crossTrack ?? null,
    };
  }
  const { frequency, station } = nav[index];
  const localizer = isLocalizerFrequency(frequency);
  const course = cdi.navCourses[index];
  const label = `${localizer ? 'LOC' : 'VOR'}${index + 1}` as CdiLabel;
  if (station && position && isLocalizer(station)) {
    // The localizer's deviation, whatever the selected course; no TO/FROM (navReceiver.ts).
    const loc = localizerGuidance(station, position);
    return {
      source: cdi.source,
      label,
      course,
      courseLabel: 'CRS',
      dots: loc.dots,
      toFrom: null,
      crossTrack: loc.crossTrack,
    };
  }
  const vor = station && position && !localizer ? vorGuidance(station, position, course) : null;
  return {
    source: cdi.source,
    label,
    course,
    courseLabel: 'CRS',
    dots: vor?.dots ?? null,
    toFrom: vor?.toFrom ?? null,
    crossTrack: vor?.crossTrack ?? null,
  };
}

/** The flight director's NAV mode for a CDI source (Table 7-3: GPS, VOR or LOC). */
export const navModeOf = (indication: CdiIndication): 'GPS' | 'VOR' | 'LOC' =>
  indication.label === 'GPS' ? 'GPS' : indication.label.startsWith('LOC') ? 'LOC' : 'VOR';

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
 * The heading VOR/LOC navigation mode flies: "roll steering commands from the Selected Course
 * and deviation" (7.3 "Navigation Modes"), joining and holding the course, corrected for drift.
 */
export function radioSteeringHeading(course: number, crossTrack: number, driftDeg: number): number {
  return headingForTrack(interceptTrack(course, crossTrack), driftDeg);
}

/**
 * The heading GPS mode flies, corrected for the drift: a track straight to the active waypoint,
 * or with `trackCourse` one that joins and holds the guidance course (the OBS course in OBS mode,
 * otherwise the leg's), as in OBS mode and on a GPS approach.
 */
export function gpsSteeringHeading(
  leg: ActiveLegInfo,
  guidance: CourseGuidance,
  trackCourse: boolean,
  driftDeg: number
): number {
  const track = trackCourse ? interceptTrack(guidance.course, guidance.crossTrack) : leg.bearing;
  return headingForTrack(track, driftDeg);
}
