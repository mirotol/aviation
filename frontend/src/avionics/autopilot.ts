import { createStore } from './core/store';
import { BezelEvent, isKey, isKnobPush, isKnobTurn, KeyId } from './core/bezel';
import { normalize180, normalize360 } from './fms/geo';

/**
 * The GFC 700 automatic flight control system: the flight director's lateral and vertical
 * modes, the autopilot that flies them, and the pilot's selected heading and altitude.
 *
 * Behaviour follows the G1000 NXi Pilot's Guide (190-02177-00), Section 7:
 * - FD and mode keys turn the flight director on in the modes of Table 7-1 (default ROL/PIT).
 * - Mode keys are press-on, press-off; deselecting the active mode reverts to the default mode
 *   for that axis ("Flight Director Modes").
 * - AP engages the autopilot, and the flight director in ROL/PIT if it was off (7.1 "Basic
 *   Autopilot Operation", 7.4 "Engagement"). The FD key is disabled while the AP is engaged.
 *   Pressing AP again disengages it with a 5-second flashing yellow AP (7.4 "Disengagement").
 * - Vertical modes and references, NOSE UP/DN increments: Table 7-2, which lists them for PIT,
 *   VS and FLC only, so they do nothing in ALT. ALTS arms with PIT, VS and FLC.
 * - Lateral modes: Table 7-3; ROL holds the bank per Table 7-4. NAV arms when the CDI is more
 *   than one dot off and captures within one dot ("Navigation Modes"). It flies the CDI's
 *   source and is annunciated GPS, VOR or LOC. Switching the source with the CDI softkey rolls
 *   the wings level in ROL, and so does tuning a different VOR in VOR mode, which re-arms VOR.
 * - Automatic transitions flash the new mode for 10 seconds.
 *
 * Where the guide is silent, this follows the Working Title G1000 NXi (microsoft/
 * msfs-avionics-mirror, see docs/NXI_REFERENCES.md):
 * - ALTS becomes active within |VS| / 6 ft of the selected altitude, and ALT takes over within
 *   20 ft (APAltCapDirector, APAltDirector).
 * - GS captures once LOC is active and the aircraft is within 0.1° of the glide path, and stays
 *   active while LOC is active and the glideslope valid (APGSDirector). It tracks the path by
 *   closing the angle error at 0.1°/s at full scale (0.7°), less in proportion nearer the path.
 *
 * Approach Mode (APR key, 7.3 "Approach Modes" and "Glideslope Mode", Table 7-5):
 * - With LOC the selected source and a localizer received, APR arms LOC Approach Mode beyond one
 *   dot and captures it within one dot, like NAV. Glideslope Mode is armed with it (white GS).
 * - LOC captures are inhibited with the heading more than 105° off the localizer course.
 * - Inferred: GS is armed only for a localizer with a glideslope (Working Title's canArm), and a
 *   lost glideslope, or LOC no longer active, reverts GS to PIT, flashing.
 * - With GPS the selected source, a LOC/ILS approach loaded and its localizer tuned, APR arms LOC
 *   and GS while GPS goes on steering ("Selecting LOC Approach Mode", second procedure). They
 *   capture only once the CDI has switched to LOC ("Once LOC is the navigation source, the
 *   localizer and glideslope can be captured", Glideslope Mode); see locSwitch.ts.
 * - GPS Navigation Mode reverts to ROL when the FAF is crossed after the automatic GPS→LOC
 *   switch, and Approach Mode when Vector-to-Final is activated (`revertToRollHold`, called from
 *   cockpit.ts).
 * - GPS Approach Mode ("Selecting GPS Approach Mode"): with GPS the selected source and a GPS
 *   approach loaded in the active flight plan (the active waypoint on the plan, not an off-route
 *   direct-to), APR arms GPS beyond one dot and captures it within one dot, like NAV; it is
 *   annunciated GPS, as GPS Navigation Mode is. Glidepath Mode is armed with it (white GP) when the
 *   approach has vertical guidance (LPV, L/VNAV, LNAV+V).
 * - GP captures once the active waypoint is the FAF or later, the vertical deviation is valid, the
 *   CDI is within full scale and sequencing isn't suspended (7.3 "Glidepath Mode"), with the
 *   aircraft between 15 ft above and 100 ft below the glidepath (Working Title's APGPDirector).
 *   It flies the path angle, flattening towards level flight as the path rises above the
 *   aircraft and steepening as it falls below, so it never climbs to meet it (see
 *   `glidepathVerticalSpeed`). It ends, reverting to PIT, when GPS is no longer the active lateral
 *   mode or the deviation is invalid (missed approach, past the threshold).
 * - Like GS, GP doesn't arm ALTS: an LNAV approach flown in GP doesn't level off at the MDA
 *   (7.3, warning).
 * - Otherwise APR does nothing more on GPS (no approach loaded) or on a VOR (VOR Approach Mode
 *   isn't modelled); like the Working Title NXi it still turns the flight director on.
 *
 * Go Around (GA switch, 7.2 "Go Around (GA) Modes", Table 7-1, Table 7-5, 7.4 "Disengagement"):
 * - In the air the GA switch turns the flight director on in GA for both axes: wings level and a
 *   constant 7° nose-up pitch. It disengages the autopilot as a manual disengagement does (the
 *   flashing yellow AP), arms ALTS, and the autopilot may be engaged again afterwards to fly GA.
 * - NOSE UP/DN revert to Pitch and Roll Hold, synchronised to the present attitude (the guide's
 *   "attempts to modify the aircraft attitude"); inferred: without flashing, the pilot asked.
 * - Inferred: GA ends Approach Mode (armed and active GS/GP with it) and cancels armed lateral
 *   modes. Each axis leaves GA when the pilot selects another mode for it; pressing GA again
 *   re-selects GA.
 * - With an approach loaded, the GA switch also activates the missed approach (cockpit.ts).
 *
 * Takeoff (the GA switch on the ground, Table 7-1: "Takeoff (on ground)", annunciated TO in both
 * the lateral and the vertical field). The Pilot's Guide says no more about it, so the rest follows
 * Go Around and the Working Title NXi (see docs/NXI_REFERENCES.md):
 * - The flight director commands wings level and a constant 10° nose-up pitch for the rotation and
 *   the climb-out (Working Title's GarminAPConfig: the TO director's pitch defaults to 10°, GA's to
 *   7.5°; Garmin's Table 7-5 gives GA 7° for the 172S but no TO figure). From the sim.
 * - ALTS arms with TO as with GA (Working Title's manageAltitudeCapture), so the climb-out levels
 *   off at the selected altitude.
 * - Inferred, as for GA: the switch disengages an engaged autopilot; NOSE UP/DN revert to Pitch and
 *   Roll Hold; each axis leaves TO when another mode is selected for it; the autopilot may be
 *   engaged afterwards and then flies TO. Working Title doesn't block engaging it in TO, and the
 *   guide doesn't either, so engaging it on the ground is allowed (the GFC 700 isn't approved for
 *   takeoff: fly the roll by hand and engage it in the climb). TO doesn't end at lift-off.
 *
 * VNV, CWS, BC and the yaw damper are not modelled (no VNV profiles; the Cessna NXi has no BC
 * key; the 172S has no yaw damper).
 */
export type NavMode = 'GPS' | 'VOR' | 'LOC';
export type LateralMode = 'ROL' | 'HDG' | NavMode | 'GA' | 'TO';

export const isNavMode = (mode: LateralMode | null): mode is NavMode =>
  mode === 'GPS' || mode === 'VOR' || mode === 'LOC';

/** The CDI as Navigation Mode sees it: its source and the deviation in dots, right +. */
export interface NavDeviation {
  mode: NavMode;
  dots: number;
  /** With a localizer received: its course (degrees true) and whether it has a glideslope. */
  localizer?: { course: number; hasGlideslope: boolean };
}

/** The aircraft against the glide path (see `glideslopeGeometry` in navReceiver.ts). */
export interface GlideslopeDeviation {
  /** Above the path +, degrees. */
  errorDeg: number;
  angleDeg: number;
  distanceFt: number;
  heightFt: number;
}

/**
 * The aircraft against the glidepath of a GPS approach (see `glidepathGeometry` in
 * gpsApproach.ts), as GP mode needs it.
 */
export interface GlidepathDeviation {
  /** Height of the glidepath above the aircraft, feet: + below the path. */
  deviationFt: number;
  /** The glidepath angle, degrees. */
  angleDeg: number;
  /**
   * Whether GP may capture now: the active waypoint is the FAF or later, the CDI is within full
   * scale and sequencing isn't suspended (7.3 "Glidepath Mode").
   */
  capturable: boolean;
}

export type VerticalMode = 'PIT' | 'VS' | 'FLC' | 'ALTS' | 'ALT' | 'GS' | 'GP' | 'GA' | 'TO';

export interface AutopilotState {
  selectedHeading: number;
  /** The ALT bug, as the altimeter reads (indicated altitude). */
  selectedAltitude: number;

  apEngaged: boolean;
  fdActive: boolean;
  lateralMode: LateralMode;
  /** NAV armed (white): NAV was pressed with the CDI more than a dot off course. */
  lateralArmed: NavMode | null;
  /** Approach Mode: the armed or active LOC, or GPS on a GPS approach, came from the APR key. */
  approach: boolean;
  verticalMode: VerticalMode;
  /** Glideslope Mode armed (white GS), with LOC Approach Mode. */
  glideslopeArmed: boolean;
  /** Glidepath Mode armed (white GP), with GPS Approach Mode. */
  glidepathArmed: boolean;

  /** ROL: bank held, degrees right positive. */
  rollReference: number;
  /** PIT: pitch held, degrees nose up. */
  pitchReference: number;
  /** ALT (and ALTS): altitude held, indicated feet. */
  altitudeReference: number;
  /** VS: feet per minute. */
  verticalSpeedReference: number;
  /** FLC: indicated knots. */
  airspeedReference: number;

  /**
   * With the autopilot off, the attitude the pilot holds: the pitch (null until known; it starts
   * at the aircraft's pitch) and the bank (wings level when the autopilot comes off). The flight
   * controls (arrow keys, gamepad) move them.
   */
  manualPitch: number | null;
  manualBank: number;
  /** Times (ms) until which the AP disconnect and automatic mode transitions flash; 0 = no. */
  apDisconnectUntil: number;
  lateralFlashUntil: number;
  verticalFlashUntil: number;
}

/** What the aircraft is doing, as the flight director sees it. */
export interface AircraftState {
  /** Indicated altitude, feet. */
  altitude: number;
  verticalSpeed: number;
  /** Indicated airspeed, knots. */
  airspeed: number;
  trueAirspeed: number;
  pitch: number;
  roll: number;
  heading: number;
  /** On its wheels: the GA switch selects Takeoff instead of Go Around. Airborne when absent. */
  onGround?: boolean;
}

export const MAX_SELECTED_ALTITUDE = 20_000;

// Flight director limits and reference steps (Pilot's Guide Tables 7-2 to 7-4)
export const PITCH_LIMITS = { min: -15, max: 20 } as const;
export const PITCH_STEP_DEG = 0.5;
export const VS_LIMITS = { min: -2000, max: 1500 } as const;
export const VS_STEP_FPM = 100;
/**
 * The guide gives FLC reference ranges only for the Cessna 350/400; for the 172S the range runs
 * from 60 KIAS to Vne (inferred).
 */
export const FLC_LIMITS = { min: 60, max: 163 } as const;
export const FLC_STEP_KT = 1;
export const MAX_ROLL_DEG = 22;
/** Go Around's constant pitch, degrees nose up (Table 7-5, Reference Range). */
export const GA_PITCH_DEG = 7;
/** Takeoff's constant pitch, degrees nose up (Working Title's TO director default; see above). */
export const TO_PITCH_DEG = 10;
/** Below this bank, ROL rolls the wings level (Table 7-4). */
export const ROL_WINGS_LEVEL_BELOW_DEG = 6;
/** ALTS hands over to ALT within this many feet of the selected altitude (Working Title). */
export const ALT_CAPTURE_FT = 20;
/** NAV arms beyond, and captures within, one CDI dot ("Navigation Modes"). */
export const NAV_CAPTURE_DOTS = 1;
/** LOC doesn't capture with the heading further than this from the localizer course (7.3). */
export const LOC_CAPTURE_MAX_HEADING_DEG = 105;
/** GS captures within this angle of the glide path (Working Title's APGSDirector). */
export const GS_CAPTURE_DEG = 0.1;
/**
 * GP captures with the glidepath between this far below (deviation +) and above (-) the aircraft,
 * feet (Working Title's APGPDirector).
 */
export const GP_CAPTURE_BELOW_FT = 100;
export const GP_CAPTURE_ABOVE_FT = -15;
/** GS closes the angle error at this rate at full scale, less in proportion nearer the path. */
const GS_CLOSURE_DEG_S = 0.1;
const GS_FULL_SCALE_DEG = 0.7;
export const TRANSITION_FLASH_MS = 10_000;
export const AP_DISCONNECT_FLASH_MS = 5_000;
/**
 * ALTS becomes active this many feet from the selected altitude per fpm of vertical speed
 * (Working Title's APAltCapDirector: |error| <= |VS| / 6).
 */
const ALTS_CAPTURE_FT_PER_FPM = 1 / 6;

/** Matches the simulator's starting state, so connecting doesn't command a sudden change. */
export const INITIAL_AUTOPILOT: AutopilotState = {
  selectedHeading: 40,
  selectedAltitude: 3000,
  apEngaged: false,
  fdActive: false,
  lateralMode: 'ROL',
  lateralArmed: null,
  approach: false,
  verticalMode: 'PIT',
  glideslopeArmed: false,
  glidepathArmed: false,
  rollReference: 0,
  pitchReference: 0,
  altitudeReference: 3000,
  verticalSpeedReference: 0,
  airspeedReference: 110,
  manualPitch: null,
  manualBank: 0,
  apDisconnectUntil: 0,
  lateralFlashUntil: 0,
  verticalFlashUntil: 0,
};

export interface AutopilotDeps {
  /** The aircraft's current state, or null without telemetry. */
  aircraft(): AircraftState | null;
  /**
   * The selected navigation source's deviation, or null without a valid one (no GPS course, no
   * VOR received): "The selected navigation receiver must have a valid VOR or LOC signal or
   * active GPS course for the flight director to enter Navigation Mode."
   */
  navDeviation(): NavDeviation | null;
  /** The selected localizer's glideslope, or null without a valid one. */
  glideslope?(): GlideslopeDeviation | null;
  /**
   * The localizer of the LOC/ILS approach in the active flight plan, when it is tuned and
   * received; null otherwise. With GPS the source, APR arms LOC and GS for it.
   */
  approachLocalizer?(): { course: number; hasGlideslope: boolean } | null;
  /**
   * The GPS approach in the active flight plan, when the active waypoint is on the plan; null
   * otherwise. With GPS the source, APR arms GPS Approach Mode for it, and GP if it has a
   * glidepath.
   */
  gpsApproach?(): { hasGlidepath: boolean } | null;
  /** The aircraft against the GPS approach's glidepath, or null while it isn't valid. */
  glidepath?(): GlidepathDeviation | null;
  /** Clock for the flashing annunciations; defaults to Date.now. */
  now?(): number;
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/** Table 7-4: wings level under 6°, otherwise hold the bank up to 22°. */
export function rollHoldReference(roll: number): number {
  if (Math.abs(roll) < ROL_WINGS_LEVEL_BELOW_DEG) return 0;
  return clamp(roll, -MAX_ROLL_DEG, MAX_ROLL_DEG);
}

export const pitchHoldReference = (pitch: number) =>
  clamp(Math.round(pitch / PITCH_STEP_DEG) * PITCH_STEP_DEG, PITCH_LIMITS.min, PITCH_LIMITS.max);

export const verticalSpeedReference = (vs: number) =>
  clamp(Math.round(vs / VS_STEP_FPM) * VS_STEP_FPM, VS_LIMITS.min, VS_LIMITS.max);

export const airspeedReference = (ias: number) =>
  clamp(Math.round(ias), FLC_LIMITS.min, FLC_LIMITS.max);

export const altitudeReference = (altitude: number) => Math.round(altitude / 10) * 10;

/** Whether ALTS (selected altitude capture) is armed: with PIT, VS, FLC, GA or TO active. */
export const altsArmed = (s: AutopilotState) =>
  s.fdActive &&
  (s.verticalMode === 'PIT' ||
    s.verticalMode === 'VS' ||
    s.verticalMode === 'FLC' ||
    s.verticalMode === 'GA' ||
    s.verticalMode === 'TO');

/** Go Around or Takeoff: wings level at a constant pitch, both axes. */
const isGaOrTo = (mode: LateralMode | VerticalMode) => mode === 'GA' || mode === 'TO';

const VERTICAL_KEYS: Partial<Record<KeyId, 'ALT' | 'VS' | 'FLC'>> = {
  AFCS_ALT: 'ALT',
  VS: 'VS',
  FLC: 'FLC',
};

export function createAutopilot(deps: AutopilotDeps) {
  const store = createStore<AutopilotState>({ ...INITIAL_AUTOPILOT });
  const now = () => (deps.now ? deps.now() : Date.now());

  /** ROL and PIT synchronised to the present attitude. */
  const defaultLateral = (a: AircraftState | null): Partial<AutopilotState> => ({
    lateralMode: 'ROL',
    rollReference: rollHoldReference(a?.roll ?? 0),
  });
  const defaultVertical = (a: AircraftState | null): Partial<AutopilotState> => ({
    verticalMode: 'PIT',
    pitchReference: pitchHoldReference(a?.pitch ?? 0),
  });

  /** Turns the flight director on in ROL/PIT, if it is off (Table 7-1). */
  const ensureFlightDirector = () => {
    if (store.get().fdActive) return;
    const a = deps.aircraft();
    store.set({
      fdActive: true,
      lateralArmed: null,
      ...noApproach,
      lateralFlashUntil: 0,
      verticalFlashUntil: 0,
      ...defaultLateral(a),
      ...defaultVertical(a),
    });
  };

  /** A manual disengagement (AP key, GA switch): the AP flashes yellow for 5 s (7.4). */
  const disengage = (): Partial<AutopilotState> => ({
    apEngaged: false,
    apDisconnectUntil: now() + AP_DISCONNECT_FLASH_MS,
    manualPitch: deps.aircraft()?.pitch ?? null,
    manualBank: 0,
  });

  const pressAp = () => {
    const s = store.get();
    if (s.apEngaged) {
      store.set(disengage());
      return;
    }
    ensureFlightDirector();
    store.set({ apEngaged: true, apDisconnectUntil: 0 });
  };

  /**
   * Go Around or Takeoff on the flight director: wings level at a constant pitch, ALTS armed, the
   * autopilot disengaged (7.2 "Go Around (GA) Modes").
   */
  const selectGaOrTo = (mode: 'GA' | 'TO', pitch: number) => {
    const s = store.get();
    store.set({
      ...(s.apEngaged ? disengage() : {}),
      fdActive: true,
      lateralMode: mode,
      lateralArmed: null,
      rollReference: 0,
      verticalMode: mode,
      pitchReference: pitch,
      ...noApproach,
      lateralFlashUntil: 0,
      verticalFlashUntil: 0,
    });
  };

  /** The GA switch in the air: Go Around, wings level at 7° nose up. */
  const goAround = () => selectGaOrTo('GA', GA_PITCH_DEG);

  /** The GA switch on the ground: Takeoff, wings level at 10° nose up (Table 7-1). */
  const takeoff = () => selectGaOrTo('TO', TO_PITCH_DEG);

  /**
   * The GA switch (Table 7-1): Takeoff on the ground, Go Around in the air. Returns the mode it
   * selected, so the cockpit activates the missed approach only for a go-around.
   */
  const pressGaSwitch = (): 'TO' | 'GA' => {
    if (deps.aircraft()?.onGround) {
      takeoff();
      return 'TO';
    }
    goAround();
    return 'GA';
  };

  /**
   * A new aircraft (the simulator restarted, for example on a runway): everything back to the
   * power-up state.
   */
  const reset = () => store.set({ ...INITIAL_AUTOPILOT });

  /**
   * A new aircraft from the backend (a new connection or provider): the held attitude starts again
   * from the aircraft's own, wings level, rather than carrying over a stale one.
   */
  const resetManualAttitude = () => store.set({ manualPitch: null, manualBank: 0 });

  const pressFd = () => {
    const s = store.get();
    if (s.apEngaged) return; // disabled while the autopilot is engaged
    if (s.fdActive) store.set({ fdActive: false, lateralArmed: null, ...noApproach });
    else ensureFlightDirector();
  };

  const pressHdg = () => {
    const s = store.get();
    if (s.fdActive && s.lateralMode === 'HDG') {
      store.set(defaultLateral(deps.aircraft()));
      return;
    }
    ensureFlightDirector();
    // An armed NAV mode stays armed: HDG is how the pilot sets up the intercept. An active LOC
    // or GPS approach ends, and an active GS or GP with it.
    const endsApproach = s.approach && approachLateralActive(s);
    store.set({
      lateralMode: 'HDG',
      ...(endsApproach ? { ...noApproach, ...verticalApproachEnded(s) } : {}),
    });
  };

  const pressNav = () => {
    const s = store.get();
    // An approach's LOC is deselected as a whole (Working Title deactivates LOC and GS).
    if (s.fdActive && s.approach) {
      cancelApproach();
      return;
    }
    const selected = s.fdActive && (isNavMode(s.lateralMode) || s.lateralArmed !== null);
    if (selected) {
      // Deselect: an active NAV mode reverts to ROL; an armed one is cancelled.
      store.set(
        isNavMode(s.lateralMode)
          ? { ...defaultLateral(deps.aircraft()), lateralArmed: null }
          : { lateralArmed: null }
      );
      return;
    }
    const deviation = deps.navDeviation();
    // Needs a valid course from the selected source; otherwise the key does nothing (Table 7-1,
    // note **, and the Navigation Modes note).
    if (deviation === null) return;
    ensureFlightDirector();
    if (capturable(deviation, deps.aircraft())) {
      store.set({ lateralMode: deviation.mode, lateralArmed: null });
    } else {
      store.set({ lateralArmed: deviation.mode });
    }
  };

  /** GS or GP ends: active it reverts to PIT, armed it is cancelled. */
  const verticalApproachEnded = (s: AutopilotState): Partial<AutopilotState> =>
    s.verticalMode === 'GS' || s.verticalMode === 'GP'
      ? { ...defaultVertical(deps.aircraft()), ...noApproach }
      : { glideslopeArmed: false, glidepathArmed: false };

  /** APR or NAV deselects the approach: LOC and GS, or GPS and GP, armed or active. */
  const cancelApproach = () => {
    const s = store.get();
    store.set({
      ...noApproach,
      ...verticalApproachEnded(s),
      ...(approachLateralActive(s) ? defaultLateral(deps.aircraft()) : {}),
      lateralArmed: null,
    });
  };

  /**
   * APR key: arms or captures LOC Approach Mode with Glideslope Mode armed, or GPS Approach Mode
   * with Glidepath Mode armed (7.3), or deselects the approach. With nothing to fly (GPS without
   * an approach, or a VOR) it only turns the flight director on.
   */
  const pressApr = () => {
    const s = store.get();
    if (s.fdActive && s.approach) {
      cancelApproach();
      return;
    }
    ensureFlightDirector();
    const deviation = deps.navDeviation();
    const gpsApproach = deviation?.mode === 'GPS' ? deps.gpsApproach?.() : null;
    if (deviation && gpsApproach) {
      const glidepathArmed = gpsApproach.hasGlidepath;
      if (store.get().lateralMode === 'GPS' || capturable(deviation, deps.aircraft())) {
        store.set({ lateralMode: 'GPS', lateralArmed: null, approach: true, glidepathArmed });
      } else {
        store.set({ lateralArmed: 'GPS', approach: true, glidepathArmed });
      }
      return;
    }
    const approachLocalizer = deviation?.mode === 'GPS' ? deps.approachLocalizer?.() : null;
    if (approachLocalizer) {
      // GPS steers on; LOC and GS wait for the CDI to switch to LOC.
      store.set({
        lateralArmed: 'LOC',
        approach: true,
        glideslopeArmed: approachLocalizer.hasGlideslope,
      });
      return;
    }
    if (deviation?.mode !== 'LOC') return;
    const glideslopeArmed = deviation.localizer?.hasGlideslope ?? false;
    if (store.get().lateralMode === 'LOC' || capturable(deviation, deps.aircraft())) {
      store.set({ lateralMode: 'LOC', lateralArmed: null, approach: true, glideslopeArmed });
    } else {
      store.set({ lateralArmed: 'LOC', approach: true, glideslopeArmed });
    }
  };

  /** Rolls the wings level in ROL, flashing, from an active NAV mode (7.3 "Navigation Modes"). */
  const revertToRoll = (lateralArmed: NavMode | null) =>
    store.set({
      lateralMode: 'ROL',
      rollReference: 0,
      lateralArmed,
      lateralFlashUntil: now() + TRANSITION_FLASH_MS,
    });

  /** The CDI softkey switched the navigation source. */
  const navSourceChanged = () => {
    const s = store.get();
    if (!s.fdActive) return;
    // An armed mode belonged to the old source (inferred: the guide lists only the active case).
    if (isNavMode(s.lateralMode)) revertToRoll(null);
    else if (s.lateralArmed) store.set({ lateralArmed: null });
    // "Approach Mode is active and Navigation source is manually switched": GS or GP goes with it.
    if (s.approach) store.set({ ...noApproach, ...verticalApproachEnded(s) });
  };

  /**
   * An active NAV mode rolls the wings level in ROL, flashing; armed modes stay armed. For the
   * FAF crossed in GPS mode after the GPS→LOC switch, and Vector-to-Final in Approach Mode (7.3).
   */
  const revertToRollHold = () => {
    const s = store.get();
    if (s.fdActive && isNavMode(s.lateralMode)) revertToRoll(s.lateralArmed);
  };

  /** A different VOR was tuned on the selected NAV radio: VOR mode reverts to armed. */
  const navStationChanged = () => {
    const s = store.get();
    if (s.fdActive && s.lateralMode === 'VOR') revertToRoll('VOR');
  };

  const pressVerticalMode = (mode: 'ALT' | 'VS' | 'FLC') => {
    const s = store.get();
    const a = deps.aircraft();
    if (s.fdActive && s.verticalMode === mode) {
      store.set({ ...defaultVertical(a), verticalFlashUntil: 0 });
      return;
    }
    ensureFlightDirector();
    if (mode === 'ALT') {
      store.set({
        verticalMode: 'ALT',
        altitudeReference: altitudeReference(a?.altitude ?? s.selectedAltitude),
      });
    } else if (mode === 'VS') {
      store.set({
        verticalMode: 'VS',
        verticalSpeedReference: verticalSpeedReference(a?.verticalSpeed ?? 0),
      });
    } else {
      const reference = airspeedReference(a?.airspeed ?? s.airspeedReference);
      store.set({ verticalMode: 'FLC', airspeedReference: reference });
    }
    store.set({ verticalFlashUntil: 0 });
  };

  /** NOSE UP (+1) / NOSE DN (-1): changes the active vertical mode's reference (Table 7-2). */
  const pressNose = (dir: 1 | -1) => {
    const s = store.get();
    if (!s.fdActive) return;
    if (isGaOrTo(s.verticalMode) || isGaOrTo(s.lateralMode)) {
      // Changing the attitude in Go Around reverts to Pitch and Roll Hold (7.2); Takeoff alike.
      const a = deps.aircraft();
      store.set({
        ...defaultVertical(a),
        ...(isGaOrTo(s.lateralMode) ? defaultLateral(a) : {}),
        verticalFlashUntil: 0,
      });
      return;
    }
    switch (s.verticalMode) {
      case 'PIT':
        store.set({
          pitchReference: clamp(
            s.pitchReference + dir * PITCH_STEP_DEG,
            PITCH_LIMITS.min,
            PITCH_LIMITS.max
          ),
        });
        break;
      case 'VS':
        store.set({
          verticalSpeedReference: clamp(
            s.verticalSpeedReference + dir * VS_STEP_FPM,
            VS_LIMITS.min,
            VS_LIMITS.max
          ),
        });
        break;
      case 'FLC': {
        // Nose up trades speed for climb: the airspeed reference goes down.
        const reference = clamp(
          s.airspeedReference - dir * FLC_STEP_KT,
          FLC_LIMITS.min,
          FLC_LIMITS.max
        );
        store.set({ airspeedReference: reference });
        break;
      }
      // Table 7-2 lists NOSE UP/DN for PIT, VS and FLC only, and Working Title's ALT mode takes
      // no input: they do nothing in ALT, ALTS, GS and GP.
      case 'ALT':
      case 'ALTS':
      case 'GS':
      case 'GP':
        break;
    }
  };

  /** HDG and ALT knobs and the AFCS mode keys, on either display's bezel. */
  const handle = (e: BezelEvent): boolean => {
    const step = e.type === 'knobTurn' ? (e.dir === 'inc' ? 1 : -1) : 0;

    if (isKnobTurn(e, 'HDG')) {
      store.set((s) => ({ selectedHeading: normalize360(s.selectedHeading + step) }));
      return true;
    }
    if (isKnobPush(e, 'HDG')) {
      const heading = deps.aircraft()?.heading;
      if (heading !== undefined) {
        store.set({ selectedHeading: Math.round(normalize360(heading)) % 360 });
      }
      return true;
    }
    if (isKnobTurn(e, 'ALT')) {
      const delta = e.ring === 'outer' ? 1000 : 100;
      store.set((s) => ({
        selectedAltitude: clamp(s.selectedAltitude + step * delta, 0, MAX_SELECTED_ALTITUDE),
      }));
      // Changing the selected altitude during ALTS reverts to PIT with ALTS re-armed.
      const s = store.get();
      if (s.fdActive && s.verticalMode === 'ALTS') {
        store.set({ ...defaultVertical(deps.aircraft()), verticalFlashUntil: 0 });
      }
      return true;
    }
    if (e.type !== 'key') return false;

    if (isKey(e, 'AP')) pressAp();
    else if (isKey(e, 'FD')) pressFd();
    else if (isKey(e, 'AFCS_HDG')) pressHdg();
    else if (isKey(e, 'AFCS_NAV')) pressNav();
    else if (isKey(e, 'APR')) pressApr();
    else if (isKey(e, 'NOSE_UP')) pressNose(1);
    else if (isKey(e, 'NOSE_DN')) pressNose(-1);
    else {
      const vertical = VERTICAL_KEYS[e.key];
      if (!vertical) return false; // VNV: no vertical profiles to fly
      pressVerticalMode(vertical);
    }
    return true;
  };

  /**
   * Automatic mode transitions, run on each telemetry update: GPS capture or loss, ALTS and ALT
   * capture, and the end of flashing annunciations.
   */
  const update = () => {
    const s = store.get();
    const a = deps.aircraft();
    const t = now();
    const patch: Partial<AutopilotState> = {};

    if (s.apDisconnectUntil && t >= s.apDisconnectUntil) patch.apDisconnectUntil = 0;
    if (s.lateralFlashUntil && t >= s.lateralFlashUntil) patch.lateralFlashUntil = 0;
    if (s.verticalFlashUntil && t >= s.verticalFlashUntil) patch.verticalFlashUntil = 0;
    if (!s.apEngaged && s.manualPitch === null && a) patch.manualPitch = a.pitch;

    if (s.fdActive) {
      const deviation = deps.navDeviation();
      if (deviation === null) {
        // Loss of the course or signal: an active NAV mode reverts to ROL, wings rolled level.
        // An armed VOR waits for the station, as after tuning a different VOR.
        if (isNavMode(s.lateralMode)) {
          Object.assign(patch, {
            lateralMode: 'ROL',
            rollReference: 0,
            lateralArmed: s.lateralMode === 'VOR' ? 'VOR' : null,
          });
          patch.lateralFlashUntil = t + TRANSITION_FLASH_MS;
        } else if (s.lateralArmed && s.lateralArmed !== 'VOR') {
          Object.assign(patch, { lateralArmed: null });
        }
      } else if (s.lateralArmed === deviation.mode && capturable(deviation, a)) {
        // An armed mode captures only on its own source: LOC armed on GPS waits for the switch.
        Object.assign(patch, { lateralMode: deviation.mode, lateralArmed: null });
        patch.lateralFlashUntil = t + TRANSITION_FLASH_MS;
      }

      // The approach lasts while its LOC, or GPS, is armed or active; GS needs LOC active and GP
      // needs GPS active.
      const lateralMode = patch.lateralMode ?? s.lateralMode;
      const lateralArmed = patch.lateralArmed !== undefined ? patch.lateralArmed : s.lateralArmed;
      const glideslope = deps.glideslope?.() ?? null;
      const glidepath = deps.glidepath?.() ?? null;
      let glideslopeCaptured = false;
      const approachMode = (m: LateralMode | null) => m === 'LOC' || m === 'GPS';
      if (s.approach && !approachMode(lateralMode) && !approachMode(lateralArmed)) {
        Object.assign(patch, noApproach);
      }
      if (s.verticalMode === 'GP' && (lateralMode !== 'GPS' || glidepath === null)) {
        Object.assign(patch, defaultVertical(a));
        patch.verticalFlashUntil = t + TRANSITION_FLASH_MS;
      } else if (
        s.glidepathArmed &&
        patch.approach !== false &&
        lateralMode === 'GPS' &&
        glidepath?.capturable &&
        glidepath.deviationFt >= GP_CAPTURE_ABOVE_FT &&
        glidepath.deviationFt <= GP_CAPTURE_BELOW_FT
      ) {
        Object.assign(patch, { verticalMode: 'GP', glidepathArmed: false });
        patch.verticalFlashUntil = t + TRANSITION_FLASH_MS;
        glideslopeCaptured = true;
      } else if (s.verticalMode === 'GS' && (lateralMode !== 'LOC' || glideslope === null)) {
        Object.assign(patch, defaultVertical(a));
        patch.verticalFlashUntil = t + TRANSITION_FLASH_MS;
      } else if (
        s.glideslopeArmed &&
        patch.approach !== false &&
        lateralMode === 'LOC' &&
        glideslope !== null &&
        Math.abs(glideslope.errorDeg) <= GS_CAPTURE_DEG
      ) {
        Object.assign(patch, { verticalMode: 'GS', glideslopeArmed: false });
        patch.verticalFlashUntil = t + TRANSITION_FLASH_MS;
        glideslopeCaptured = true;
      }

      if (a && !glideslopeCaptured && patch.verticalMode === undefined) {
        const error = s.selectedAltitude - a.altitude;
        if (altsArmed(s) && altsCaptureDue(error, a.verticalSpeed)) {
          Object.assign(patch, { verticalMode: 'ALTS', altitudeReference: s.selectedAltitude });
          patch.verticalFlashUntil = t + TRANSITION_FLASH_MS;
        } else if (s.verticalMode === 'ALTS' && Math.abs(error) < ALT_CAPTURE_FT) {
          Object.assign(patch, { verticalMode: 'ALT', altitudeReference: s.selectedAltitude });
          patch.verticalFlashUntil = t + TRANSITION_FLASH_MS;
        }
      }
    }

    if (Object.keys(patch).length) store.set(patch);
  };

  /**
   * Hand-flying: moves the attitude the pilot holds by the given degrees. Ignored while the
   * autopilot is engaged (its servos hold the aircraft; CWS isn't modelled). Returns whether it
   * applied.
   */
  const nudgeManualAttitude = (pitchDeg: number, bankDeg: number): boolean => {
    const s = store.get();
    if (s.apEngaged) return false;
    const pitch = s.manualPitch ?? deps.aircraft()?.pitch ?? 0;
    store.set({
      manualPitch: clamp(pitch + pitchDeg, MANUAL_LIMITS.minPitch, MANUAL_LIMITS.maxPitch),
      manualBank: clamp(s.manualBank + bankDeg, -MANUAL_LIMITS.maxBank, MANUAL_LIMITS.maxBank),
    });
    return true;
  };

  return {
    store,
    handle,
    update,
    nudgeManualAttitude,
    goAround,
    takeoff,
    pressGaSwitch,
    reset,
    resetManualAttitude,
    navSourceChanged,
    navStationChanged,
    revertToRollHold,
  };
}

const noApproach: Partial<AutopilotState> = {
  approach: false,
  glideslopeArmed: false,
  glidepathArmed: false,
};

/**
 * Whether the approach's own lateral mode is active: LOC, or GPS on a GPS approach. On a LOC/ILS
 * approach flown from GPS, GPS steers with LOC armed, and that GPS isn't the approach's.
 */
const approachLateralActive = (s: AutopilotState) =>
  s.lateralMode === 'LOC' || (s.lateralMode === 'GPS' && s.lateralArmed !== 'LOC');

/**
 * Whether NAV or APR captures now rather than arming: within one dot, and for a localizer with
 * the heading within 105° of its course (7.3 "Approach Modes").
 */
function capturable(deviation: NavDeviation, aircraft: AircraftState | null): boolean {
  if (Math.abs(deviation.dots) >= NAV_CAPTURE_DOTS) return false;
  if (!deviation.localizer || !aircraft) return true;
  const off = Math.abs(normalize180(aircraft.heading - deviation.localizer.course));
  return off <= LOC_CAPTURE_MAX_HEADING_DEG;
}

/**
 * The vertical speed that joins and tracks the glide path (Working Title's APGSDirector): close
 * the angle error at 0.1°/s at full scale, in proportion less nearer the path, and on the path
 * descend at ground speed × tan(angle). Feet per minute, within the VS limits, to 10 fpm.
 */
export function glideslopeVerticalSpeed(g: GlideslopeDeviation, groundSpeedKt: number): number {
  const distance = Math.max(g.distanceFt, 1);
  const closure =
    (Math.min(Math.abs(g.errorDeg) / GS_FULL_SCALE_DEG, 1) * GS_CLOSURE_DEG_S * Math.PI) / 180;
  const angleRate = -Math.sign(g.errorDeg) * closure; // radians per second
  const groundSpeedFtS = (groundSpeedKt * FT_PER_NM) / 3600;
  const hypotenuseSq = distance * distance + g.heightFt * g.heightFt;
  const fpm = ((angleRate * hypotenuseSq - g.heightFt * groundSpeedFtS) / distance) * 60;
  return Math.round(clamp(fpm, VS_LIMITS.min, VS_LIMITS.max) / 10) * 10;
}

const FT_PER_NM = 6076.12;

/**
 * The vertical speed GP mode flies: the glidepath angle at the ground speed, scaled by how far the
 * path is from the aircraft (Working Title's APGPDirector scales the path angle the same way).
 * With the path 100 ft or more above the aircraft it holds level flight until the path comes down
 * to it; below the path it descends more steeply, at most twice the path angle. Inferred: the
 * 100 ft scale, matching the capture window. Feet per minute, within the VS limits, to 10 fpm.
 */
export function glidepathVerticalSpeed(g: GlidepathDeviation, groundSpeedKt: number): number {
  const factor = clamp(1 - g.deviationFt / GP_CAPTURE_BELOW_FT, 0, 2);
  const angle = (g.angleDeg * factor * Math.PI) / 180;
  const fpm = -((groundSpeedKt * FT_PER_NM) / 60) * Math.tan(angle);
  return Math.round(clamp(fpm, VS_LIMITS.min, VS_LIMITS.max) / 10) * 10 || 0; // no -0
}

/** How far the pilot can pitch and bank the hand-flown aircraft, degrees. */
export const MANUAL_LIMITS = { minPitch: -15, maxPitch: 20, maxBank: 60 } as const;

export type Autopilot = ReturnType<typeof createAutopilot>;

/**
 * Whether the selected altitude is close enough to start capturing it: within |VS| / 6 ft while
 * moving toward it (Working Title's APAltCapDirector), or within the 20 ft ALT capture band.
 */
export function altsCaptureDue(errorFt: number, verticalSpeed: number): boolean {
  if (Math.abs(errorFt) < ALT_CAPTURE_FT) return true;
  const towards = Math.sign(errorFt) === Math.sign(verticalSpeed);
  return towards && Math.abs(errorFt) <= Math.abs(verticalSpeed) * ALTS_CAPTURE_FT_PER_FPM;
}

// --- What the aircraft is told to fly ------------------------------------------------------

export type VerticalCommand = 'ALTITUDE' | 'VERTICAL_SPEED' | 'PITCH' | 'FLIGHT_LEVEL_CHANGE';

/**
 * What the aircraft is asked to fly (sent to the backend as /app/autopilot). The heading is
 * flown unless `bank` is set; `vertical` says which of altitude, vertical speed, pitch or
 * airspeed (FLC, toward the altitude) the pitch axis holds.
 */
export interface AutopilotTargets {
  heading: number;
  /** Indicated altitude here; the cockpit converts it to pressure altitude before sending. */
  altitude: number;
  /** Indicated knots; only FLC flies it. The throttle sets the speed in every other mode. */
  airspeed: number;
  bank: number | null;
  vertical: VerticalCommand;
  verticalSpeed: number | null;
  pitch: number | null;
}

/**
 * The commands for the aircraft. With the autopilot engaged, they come from the flight
 * director's active modes; in a NAV mode the heading comes from the navigation source: a heading
 * that makes good the ground track to the active waypoint, or along the OBS or VOR course,
 * corrected for wind drift (`gpsSteeringHeading`, `radioSteeringHeading` in cdi.ts). In GS and GP
 * the vertical speed that follows the glide path or glidepath (`glideslopeVerticalSpeed`,
 * `glidepathVerticalSpeed`), passed in as `approachVs`. With the autopilot off, the
 * aircraft holds the pilot's attitude: wings level and the pitch it had when the autopilot came
 * off, until the flight controls move them.
 */
export function commandedTargets(
  state: AutopilotState,
  navHeading: number | null,
  aircraft: AircraftState | null,
  approachVs: number | null = null
): AutopilotTargets {
  const base: AutopilotTargets = {
    heading: state.selectedHeading,
    altitude: state.selectedAltitude,
    airspeed: state.airspeedReference,
    bank: null,
    vertical: 'ALTITUDE',
    verticalSpeed: null,
    pitch: null,
  };

  if (!state.apEngaged) {
    return {
      ...base,
      heading: aircraft?.heading ?? state.selectedHeading,
      bank: state.manualBank,
      vertical: 'PITCH',
      pitch: state.manualPitch ?? aircraft?.pitch ?? 0,
    };
  }

  const lateral: Partial<AutopilotTargets> =
    state.lateralMode === 'ROL' || isGaOrTo(state.lateralMode)
      ? { bank: state.rollReference }
      : isNavMode(state.lateralMode) && navHeading !== null
        ? { heading: navHeading }
        : {};

  const vertical: Partial<AutopilotTargets> = (() => {
    switch (state.verticalMode) {
      case 'PIT':
      case 'GA':
      case 'TO':
        return { vertical: 'PITCH', pitch: state.pitchReference };
      case 'VS':
        return { vertical: 'VERTICAL_SPEED', verticalSpeed: state.verticalSpeedReference };
      case 'FLC':
        return { vertical: 'FLIGHT_LEVEL_CHANGE', airspeed: state.airspeedReference };
      case 'ALTS':
        return { vertical: 'ALTITUDE', altitude: state.selectedAltitude };
      case 'ALT':
        return { vertical: 'ALTITUDE', altitude: state.altitudeReference };
      case 'GS':
      case 'GP':
        return approachVs === null
          ? { vertical: 'PITCH', pitch: aircraft?.pitch ?? 0 }
          : { vertical: 'VERTICAL_SPEED', verticalSpeed: approachVs };
    }
  })();

  return { ...base, ...lateral, ...vertical };
}

/** Whether two target sets differ enough to be worth sending again. */
export function targetsDiffer(a: AutopilotTargets, b: AutopilotTargets): boolean {
  return (
    Math.abs(normalize180(a.heading - b.heading)) >= 0.5 ||
    a.altitude !== b.altitude ||
    a.airspeed !== b.airspeed ||
    a.bank !== b.bank ||
    a.vertical !== b.vertical ||
    a.verticalSpeed !== b.verticalSpeed ||
    a.pitch !== b.pitch
  );
}

// --- What the PFD shows ---------------------------------------------------------------------

/** The AFCS Status Box (Pilot's Guide Fig. 7-2): armed modes white, active green. */
export interface AfcsAnnunciation {
  lateralArmed: string | null;
  lateralActive: string | null;
  lateralFlashing: boolean;
  /** Green AP while engaged; yellow, flashing, for 5 s after a manual disconnect. */
  autopilot: 'engaged' | 'disconnected' | null;
  verticalActive: string | null;
  verticalReference: string | null;
  verticalFlashing: boolean;
  /** The altitude capture mode armed: ALTS, or ALT during ALTS. */
  verticalArmed: string | null;
  /** The approach's vertical mode armed: GS or GP (Working Title's second armed field). */
  verticalApproachArmed: string | null;
}

export function afcsAnnunciation(s: AutopilotState): AfcsAnnunciation {
  const autopilot = s.apEngaged ? 'engaged' : s.apDisconnectUntil ? 'disconnected' : null;
  if (!s.fdActive) {
    return {
      lateralArmed: null,
      lateralActive: null,
      lateralFlashing: false,
      autopilot,
      verticalActive: null,
      verticalReference: null,
      verticalFlashing: false,
      verticalArmed: null,
      verticalApproachArmed: null,
    };
  }
  return {
    lateralArmed: s.lateralArmed,
    lateralActive: s.lateralMode,
    lateralFlashing: s.lateralFlashUntil > 0,
    autopilot,
    verticalActive: s.verticalMode,
    verticalReference: verticalReferenceText(s),
    verticalFlashing: s.verticalFlashUntil > 0,
    verticalArmed: altsArmed(s) ? 'ALTS' : s.verticalMode === 'ALTS' ? 'ALT' : null,
    verticalApproachArmed: s.glideslopeArmed ? 'GS' : s.glidepathArmed ? 'GP' : null,
  };
}

function verticalReferenceText(s: AutopilotState): string | null {
  switch (s.verticalMode) {
    case 'VS': {
      const vs = s.verticalSpeedReference;
      return `${vs > 0 ? '↑' : vs < 0 ? '↓' : ''}${Math.abs(vs)}FPM`;
    }
    case 'FLC':
      return `${s.airspeedReference}KT`;
    case 'ALT':
      return `${s.altitudeReference}FT`;
    case 'ALTS':
      return `${s.selectedAltitude}FT`;
    case 'PIT':
    case 'GS':
    case 'GP':
    case 'GA':
    case 'TO':
      return null;
  }
}

/** FLC's Airspeed Reference, shown above the airspeed tape with a bug, or null. */
export const airspeedReferenceBug = (s: AutopilotState) =>
  s.fdActive && s.verticalMode === 'FLC' ? s.airspeedReference : null;

/** VS mode's Vertical Speed Reference, shown above the VSI with a bug, or null. */
export const verticalSpeedReferenceBug = (s: AutopilotState) =>
  s.fdActive && s.verticalMode === 'VS' ? s.verticalSpeedReference : null;

/** Command Bar attitude, degrees: where the flight director wants the nose and the wings. */
export interface FlightDirectorCommand {
  pitch: number;
  roll: number;
}

/** Bank commanded per degree of heading error, as the aircraft's turn law. */
const FD_BANK_PER_DEG = 1.5;
/** Feet per minute per knot of true airspeed (1 kt = 101.27 fpm). */
const FPM_PER_KT = 101.27;
/** FLC: degrees of pitch per knot of airspeed error. */
const FD_PITCH_PER_KT = 0.5;

/**
 * The Command Bars' pitch and roll: the attitude that gets the aircraft onto the active modes'
 * references, within the flight director's limits (+20°/-15° pitch, 22° roll, 7.2). Null with
 * the flight director off.
 */
export function flightDirectorCommand(
  s: AutopilotState,
  a: AircraftState,
  navHeading: number | null,
  approachVs: number | null = null
): FlightDirectorCommand | null {
  if (!s.fdActive) return null;

  const headingTarget =
    isNavMode(s.lateralMode) && navHeading !== null ? navHeading : s.selectedHeading;
  const roll =
    s.lateralMode === 'ROL' || isGaOrTo(s.lateralMode)
      ? s.rollReference
      : clamp(
          normalize180(headingTarget - a.heading) * FD_BANK_PER_DEG,
          -MAX_ROLL_DEG,
          MAX_ROLL_DEG
        );

  // Pitch change for a vertical speed change: the flight path angle difference.
  const pitchFor = (vs: number) => {
    const fpm = Math.max(a.trueAirspeed, 1) * FPM_PER_KT;
    const ratio = (v: number) => clamp(v / fpm, -1, 1);
    return a.pitch + ((Math.asin(ratio(vs)) - Math.asin(ratio(a.verticalSpeed))) * 180) / Math.PI;
  };
  const pitch = (() => {
    switch (s.verticalMode) {
      case 'PIT':
      case 'GA':
      case 'TO':
        return s.pitchReference;
      case 'VS':
        return pitchFor(s.verticalSpeedReference);
      case 'FLC':
        return a.pitch + (a.airspeed - s.airspeedReference) * FD_PITCH_PER_KT;
      case 'ALTS':
      case 'ALT': {
        const target = s.verticalMode === 'ALT' ? s.altitudeReference : s.selectedAltitude;
        return pitchFor(clamp((target - a.altitude) * 3, -800, 700));
      }
      case 'GS':
      case 'GP':
        return approachVs === null ? a.pitch : pitchFor(approachVs);
    }
  })();

  return { pitch: clamp(pitch, PITCH_LIMITS.min, PITCH_LIMITS.max), roll };
}
