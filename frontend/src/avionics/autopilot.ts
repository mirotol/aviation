import { createStore } from './core/store';
import { BezelEvent, isKey, isKnobPush, isKnobTurn } from './core/bezel';
import { normalize180, normalize360 } from './fms/geo';

/**
 * The autopilot (GFC 700 style, simplified): the pilot's selected heading and altitude, and the
 * lateral mode that decides what heading the aircraft is told to fly.
 *
 * - HDG: fly the selected heading (heading bug).
 * - NAV: fly toward the active flight plan waypoint ("GPS" on the PFD).
 *
 * The vertical mode always captures and holds the selected altitude.
 */
export type LateralMode = 'HDG' | 'NAV';

export interface AutopilotState {
  selectedHeading: number;
  selectedAltitude: number;
  selectedAirspeed: number;
  lateralMode: LateralMode;
}

/** What the aircraft is asked to fly (sent to the backend as /app/autopilot). */
export interface AutopilotTargets {
  heading: number;
  altitude: number;
  airspeed: number;
}

export const MAX_SELECTED_ALTITUDE = 20_000;

/** Matches the simulator's starting state, so connecting doesn't command a sudden change. */
export const INITIAL_AUTOPILOT: AutopilotState = {
  selectedHeading: 40,
  selectedAltitude: 3000,
  selectedAirspeed: 110,
  lateralMode: 'HDG',
};

export interface AutopilotDeps {
  /** Current aircraft heading, for HDG SYNC (push the HDG knob). */
  currentHeading(): number | null;
  /** Whether there is an active waypoint that NAV mode could fly to. */
  hasActiveWaypoint(): boolean;
}

export function createAutopilot(deps: AutopilotDeps) {
  const store = createStore<AutopilotState>({ ...INITIAL_AUTOPILOT });

  /** HDG and ALT knobs and the AFCS mode keys, on either display's bezel. */
  const handle = (e: BezelEvent): boolean => {
    const step = e.type === 'knobTurn' ? (e.dir === 'inc' ? 1 : -1) : 0;

    if (isKnobTurn(e, 'HDG')) {
      store.set((s) => ({ selectedHeading: normalize360(s.selectedHeading + step) }));
      return true;
    }
    if (isKnobPush(e, 'HDG')) {
      const heading = deps.currentHeading();
      if (heading !== null) store.set({ selectedHeading: Math.round(normalize360(heading)) % 360 });
      return true;
    }
    if (isKnobTurn(e, 'ALT')) {
      const delta = e.ring === 'outer' ? 1000 : 100;
      store.set((s) => ({
        selectedAltitude: Math.min(
          Math.max(s.selectedAltitude + step * delta, 0),
          MAX_SELECTED_ALTITUDE
        ),
      }));
      return true;
    }
    if (isKey(e, 'AFCS_HDG')) {
      store.set({ lateralMode: 'HDG' });
      return true;
    }
    if (isKey(e, 'AFCS_NAV')) {
      if (deps.hasActiveWaypoint()) store.set({ lateralMode: 'NAV' });
      return true;
    }
    return false;
  };

  /** Leaves NAV mode, holding the given heading (e.g. after the final waypoint). */
  const revertToHeading = (heading: number) =>
    store.set({ lateralMode: 'HDG', selectedHeading: Math.round(normalize360(heading)) % 360 });

  return { store, handle, revertToHeading };
}

export type Autopilot = ReturnType<typeof createAutopilot>;

/**
 * The targets the autopilot commands. In NAV mode the heading comes from the navigation source
 * (the bearing to the active waypoint, or a heading that tracks the OBS course); without an
 * active waypoint it falls back to the selected heading.
 */
export function commandedTargets(
  state: AutopilotState,
  navHeading: number | null
): AutopilotTargets {
  const heading =
    state.lateralMode === 'NAV' && navHeading !== null ? navHeading : state.selectedHeading;
  return { heading, altitude: state.selectedAltitude, airspeed: state.selectedAirspeed };
}

/** Whether two target sets differ enough to be worth sending again. */
export function targetsDiffer(a: AutopilotTargets, b: AutopilotTargets): boolean {
  return (
    Math.abs(normalize180(a.heading - b.heading)) >= 0.5 ||
    a.altitude !== b.altitude ||
    a.airspeed !== b.airspeed
  );
}
