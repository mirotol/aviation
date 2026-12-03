import { createStore } from '../core/store';
import { VSPEED_DEFAULTS, VSpeedId } from '../aircraft';

/**
 * What the PFD's Timer/References Window sets: the generic timer, the Vspeed reference bugs and
 * the barometric minimums, with the minimums alerting. They live on while the window is closed;
 * the window's cursor is in `referencesWindow.ts`.
 *
 * Pilot's Guide 190-02177-00 references: 2.1 "Airspeed Indicator" (Figure 2-5, Table 2-1,
 * Figure 2-6), 2.2 "Generic Timer", 2.3 "Minimum Descent Altitude/Decision Height Alerting"
 * (Figures 2-34, 2-35). "From the sim" means the Working Title G1000 NXi
 * (PFD/Components/UI/TimerRef, Shared/VSpeed).
 */

// --- Generic timer -----------------------------------------------------------------------------

export type TimerDirection = 'UP' | 'DN';

/** The timer's action field: Start?, Stop? or Reset? (2.2, steps 7–10). */
export type TimerAction = 'START' | 'STOP' | 'RESET';

export interface TimerState {
  direction: TimerDirection;
  /** The value at `startedAt` while running, else the value shown, in seconds. */
  seconds: number;
  /** Epoch ms the timer last started from `seconds`; null while stopped. */
  startedAt: number | null;
  /** True once stopped with a value to reset: the action field reads Reset?. */
  canReset: boolean;
}

/** HH:MM:SS, with hours up to 99 as in the Working Title NXi's timer field (from the sim). */
export const TIMER_MAX_SECONDS = 99 * 3600 + 59 * 60 + 59;

/**
 * The timer's reading at `now`. Counting down past zero, it counts up from zero (2.2, step 8:
 * confirmed), and its direction then reads Up (from the sim).
 */
export function timerReading(
  t: TimerState,
  now: number
): { seconds: number; direction: TimerDirection } {
  if (t.startedAt === null) return { seconds: t.seconds, direction: t.direction };
  const elapsed = Math.max(0, Math.floor((now - t.startedAt) / 1000));
  if (t.direction === 'UP')
    return { seconds: Math.min(TIMER_MAX_SECONDS, t.seconds + elapsed), direction: 'UP' };
  const left = t.seconds - elapsed;
  return left > 0 ? { seconds: left, direction: 'DN' } : { seconds: -left, direction: 'UP' };
}

export const timerAction = (t: TimerState): TimerAction =>
  t.startedAt !== null ? 'STOP' : t.canReset ? 'RESET' : 'START';

/** "00:05:30". */
export function formatTimer(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

// --- Vspeed references -------------------------------------------------------------------------

export interface VSpeedReference {
  id: VSpeedId;
  /** The References Window's row name: GLIDE, Vr, Vx, Vy. */
  label: string;
  /** The tape bug's letter: G, R, X, Y (Table 2-1). */
  bug: string;
  speed: number;
  defaultSpeed: number;
  on: boolean;
}

/** The Vspeed field's range, as in the Working Title NXi (from the sim). */
export const VSPEED_MIN_KT = 0;
export const VSPEED_MAX_KT = 999;

/** The 172S references, all on (the Working Title NXi's default: from the sim). */
export const defaultVSpeeds = (): VSpeedReference[] =>
  VSPEED_DEFAULTS.map((v) => ({ ...v, defaultSpeed: v.speed, on: true }));

/** A changed speed shows an asterisk (2.1, step 3: confirmed). */
export const isEdited = (v: VSpeedReference) => v.speed !== v.defaultSpeed;

/** Below this indicated airspeed the enabled bugs are listed at the bottom of the tape. */
export const VSPEED_LIST_BELOW_KT = 20;

/**
 * What the airspeed tape shows of the references (2.1, Figure 2-5: confirmed): at 20 kt and above,
 * a bug at each enabled speed; below 20 kt, the enabled speeds as a list, highest first.
 */
export function vspeedTape(
  vspeeds: readonly VSpeedReference[],
  indicatedKt: number
): { bugs: VSpeedReference[]; list: VSpeedReference[] } {
  const on = vspeeds.filter((v) => v.on);
  if (indicatedKt < VSPEED_LIST_BELOW_KT) {
    return { bugs: [], list: [...on].sort((a, b) => b.speed - a.speed) };
  }
  return { bugs: on, list: [] };
}

// --- Minimums ----------------------------------------------------------------------------------

/**
 * MINS field options. The guide's are Off, BARO and TEMP COMP (2.3, step 3). TEMP COMP needs a
 * loaded approach's destination temperature, and there are no approaches in the database, so it
 * isn't offered. RA (radar altimeter minimums) is only for aircraft with one; the 172S has none.
 */
export type MinimumsMode = 'OFF' | 'BARO';

/** 0 to 16,000 ft (2.3, step 4: confirmed), in 10 ft steps (from the sim). */
export const MINIMUMS_MAX_FT = 16000;
export const MINIMUMS_STEP_FT = 10;

/** The minimums box and bug: hidden, or their colour (Figure 2-34). */
export type MinimumsIndication = 'hidden' | 'cyan' | 'white' | 'amber';

/** The minimums alerter's memory between telemetry samples. */
export interface MinimumsAlerter {
  /** Alerting armed: airborne and at least 150 ft above the minimums since the last reset. */
  armed: boolean;
  /** The aircraft has reached the minimums while armed. */
  reached: boolean;
  /** Climbed back 50 ft above after reaching them: alerting is off until the next reset. */
  disabled: boolean;
}

export const RESET_ALERTER: MinimumsAlerter = { armed: false, reached: false, disabled: false };

/** The box and bug appear within this height above the minimums (2.3: confirmed). */
export const MINIMUMS_SHOW_WITHIN_FT = 2500;
/** Alerting arms this far above (2.3: confirmed). */
export const MINIMUMS_ARM_ABOVE_FT = 150;
/** The bug and text turn white within this height above (2.3: confirmed). */
export const MINIMUMS_WHITE_WITHIN_FT = 100;
/** After reaching the minimums, climbing this far above disables alerting (2.3: confirmed). */
export const MINIMUMS_DISABLE_ABOVE_FT = 50;

/**
 * The alerter after one altitude sample (2.3, "Minimum Descent Altitude/Decision Height Alerting"):
 * inhibited on the ground and until 150 ft above the minimums; disabled after climbing 50 ft
 * back above them once reached.
 */
export function stepAlerter(
  a: MinimumsAlerter,
  altitudeFt: number,
  minimumsFt: number,
  onGround: boolean
): MinimumsAlerter {
  if (a.disabled) return a;
  if (onGround) return RESET_ALERTER;
  const above = altitudeFt - minimumsFt;
  if (!a.armed) return above >= MINIMUMS_ARM_ABOVE_FT ? { ...a, armed: true } : a;
  if (!a.reached) return above <= 0 ? { ...a, reached: true } : a;
  return above >= MINIMUMS_DISABLE_ABOVE_FT ? { armed: false, reached: false, disabled: true } : a;
}

/**
 * The box and bug (Figure 2-34): shown from 2500 ft above the minimums down; cyan, white within
 * 100 ft, amber at or below them. Inferred: they stay cyan while alerting is inhibited or
 * disabled, and below the minimums they stay shown.
 */
export function minimumsIndication(
  mode: MinimumsMode,
  minimumsFt: number,
  altitudeFt: number,
  alerter: MinimumsAlerter
): MinimumsIndication {
  if (mode === 'OFF') return 'hidden';
  const above = altitudeFt - minimumsFt;
  if (above > MINIMUMS_SHOW_WITHIN_FT) return 'hidden';
  if (!alerter.armed) return 'cyan';
  if (above <= 0) return 'amber';
  return above <= MINIMUMS_WHITE_WITHIN_FT ? 'white' : 'cyan';
}

/**
 * Inferred: the aircraft is on the ground below this indicated airspeed. The snapshot has no
 * weight-on-wheels signal, and the 172S stalls well above it.
 */
export const ON_GROUND_BELOW_KT = 30;

// --- The references store ----------------------------------------------------------------------

export interface ReferencesState {
  timer: TimerState;
  vspeeds: VSpeedReference[];
  minimums: { mode: MinimumsMode; feet: number };
  alerter: MinimumsAlerter;
  /** The minimums box and bug, from the last altitude sample. */
  indication: MinimumsIndication;
}

export function createReferences() {
  const store = createStore<ReferencesState>({
    timer: { direction: 'UP', seconds: 0, startedAt: null, canReset: false },
    vspeeds: defaultVSpeeds(),
    // OFF by default (2.3, step 3: confirmed).
    minimums: { mode: 'OFF', feet: 0 },
    alerter: RESET_ALERTER,
    indication: 'hidden',
  });

  let lastAltitude: number | null = null;

  const setTimer = (patch: Partial<TimerState>) =>
    store.set((s) => ({ timer: { ...s.timer, ...patch } }));

  /** The timer field after an edit; a running timer carries on from the new value. */
  const setTimerSeconds = (seconds: number, now: number) => {
    const clamped = Math.max(0, Math.min(TIMER_MAX_SECONDS, Math.round(seconds)));
    const { timer } = store.get();
    setTimer({ seconds: clamped, startedAt: timer.startedAt === null ? null : now });
  };

  const setTimerDirection = (direction: TimerDirection, now: number) => {
    const { timer } = store.get();
    if (timer.startedAt === null) {
      setTimer({ direction });
    } else {
      // Keep the reading, then count the new way from it.
      setTimer({ direction, seconds: timerReading(timer, now).seconds, startedAt: now });
    }
  };

  /** ENT on the action field: Start? → Stop? → Reset? → Start? (2.2, steps 8–10: confirmed). */
  const timerActionPressed = (now: number) => {
    const { timer } = store.get();
    switch (timerAction(timer)) {
      case 'START':
        setTimer({ startedAt: now });
        break;
      case 'STOP': {
        const reading = timerReading(timer, now);
        setTimer({ ...reading, startedAt: null, canReset: true });
        break;
      }
      case 'RESET':
        // "The digits are reset" (step 10).
        setTimer({ seconds: 0, startedAt: null, canReset: false });
        break;
    }
  };

  const updateVSpeed = (id: VSpeedId, patch: Partial<Pick<VSpeedReference, 'speed' | 'on'>>) =>
    store.set((s) => ({ vspeeds: s.vspeeds.map((v) => (v.id === id ? { ...v, ...patch } : v)) }));

  const setVSpeed = (id: VSpeedId, speed: number) =>
    updateVSpeed(id, { speed: Math.max(VSPEED_MIN_KT, Math.min(VSPEED_MAX_KT, speed)) });

  const setVSpeedOn = (id: VSpeedId, on: boolean) => updateVSpeed(id, { on });

  /** Page menu: All References On / Off (2.1: confirmed). */
  const setAllVSpeedsOn = (on: boolean) =>
    store.set((s) => ({ vspeeds: s.vspeeds.map((v) => ({ ...v, on })) }));

  /**
   * Page menu: Restore Defaults (2.1: confirmed). It restores the speeds; whether each bug is on
   * is left as it is, as in the Working Title NXi (from the sim).
   */
  const restoreVSpeedDefaults = () =>
    store.set((s) => ({ vspeeds: s.vspeeds.map((v) => ({ ...v, speed: v.defaultSpeed })) }));

  /** A new minimums setting re-arms the alerting (inferred: no approaches to activate). */
  const setMinimums = (patch: Partial<ReferencesState['minimums']>) => {
    store.set((s) => ({ minimums: { ...s.minimums, ...patch }, alerter: RESET_ALERTER }));
    if (lastAltitude !== null) refreshIndication(lastAltitude);
  };

  const setMinimumsMode = (mode: MinimumsMode) => setMinimums({ mode });

  const setMinimumsFeet = (feet: number) =>
    setMinimums({
      feet: Math.max(
        0,
        Math.min(MINIMUMS_MAX_FT, Math.round(feet / MINIMUMS_STEP_FT) * MINIMUMS_STEP_FT)
      ),
    });

  const refreshIndication = (altitudeFt: number) => {
    const { minimums, alerter } = store.get();
    store.set({
      indication: minimumsIndication(minimums.mode, minimums.feet, altitudeFt, alerter),
    });
  };

  /** One air data sample: indicated altitude (ft) and indicated airspeed (kt). */
  const update = (altitudeFt: number, indicatedKt: number) => {
    lastAltitude = altitudeFt;
    const { minimums, alerter } = store.get();
    if (minimums.mode !== 'OFF') {
      store.set({
        alerter: stepAlerter(alerter, altitudeFt, minimums.feet, indicatedKt < ON_GROUND_BELOW_KT),
      });
    }
    refreshIndication(altitudeFt);
  };

  return {
    store,
    setTimerSeconds,
    setTimerDirection,
    timerActionPressed,
    setVSpeed,
    setVSpeedOn,
    setAllVSpeedsOn,
    restoreVSpeedDefaults,
    setMinimumsMode,
    setMinimumsFeet,
    update,
  };
}

export type References = ReturnType<typeof createReferences>;
