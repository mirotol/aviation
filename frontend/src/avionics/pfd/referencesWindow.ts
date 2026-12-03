import { createStore } from '../core/store';
import { BezelEvent, isKey } from '../core/bezel';
import { MINIMUMS_STEP_FT, References, timerReading, TIMER_MAX_SECONDS } from './references';

/**
 * The Timer/References Window's cursor (Pilot's Guide 190-02177-00, 2.1 "Airspeed Indicator",
 * Figure 2-6; 2.2 "Generic Timer"; 2.3 "Minimum Descent Altitude/Decision Height Alerting"). The
 * values it edits are in `references.ts`.
 *
 * Confirmed by the guide:
 * - The Tmr/Ref softkey opens the window; CLR or the Tmr/Ref softkey closes it.
 * - The large FMS knob moves the cursor between fields: the timer (HH:MM:SS), Up/Dn, the
 *   Start?/Stop?/Reset? field, each Vspeed and its On/Off, then MINS and the minimums altitude.
 * - Timer: enter the time with the FMS knob, ENT → Up/Dn; small knob selects Up or Dn, ENT →
 *   Start?; ENT starts, stops and resets the timer.
 * - Vspeed: small knob changes it 1 kt at a time; ENT or the large knob → its On/Off field, where
 *   the small knob turns it On clockwise and Off counter-clockwise.
 * - MINS: small knob selects BARO (OFF by default); ENT or the large knob → the altitude, set
 *   with the small knob.
 * - MENU opens the page menu: All References On, All References Off, Restore Defaults; the FMS
 *   knob highlights one and ENT selects it.
 *
 * From the sim (Working Title NXi, TimerRef/TimerInput):
 * - The window opens with the cursor on the timer. The first small-knob click on it starts
 *   editing at the hours; the small knob then changes the highlighted digit and the large knob
 *   moves between digits (hours, tens and ones of minutes, tens and ones of seconds). CLR cancels.
 * - The minimums altitude changes 10 ft per click; it can't be selected while MINS is Off.
 *
 * Inferred:
 * - Up/Dn changes in place with the small knob (the guide shows a two-line pop-up list).
 * - The large knob stops at the first and last fields. ENT on a Vspeed's On/Off or on the timer
 *   (not editing) moves to the next field; ENT on the minimums altitude does nothing.
 * - In the page menu CLR or MENU closes the menu.
 */
export type ReferencesField =
  | { kind: 'timer' }
  | { kind: 'updown' }
  | { kind: 'action' }
  | { kind: 'vspeed'; index: number }
  | { kind: 'vspeedOn'; index: number }
  | { kind: 'minsMode' }
  | { kind: 'minsValue' };

/** The page menu's options (Figure 2-6). */
export const REFERENCES_MENU = ['All References On', 'All References Off', 'Restore Defaults'];

/** Timer digits being edited: hours (0–99), minutes tens, ones, seconds tens, ones. */
export type TimerDigits = [number, number, number, number, number];
const DIGIT_MAX: TimerDigits = [99, 5, 9, 5, 9];

export const toDigits = (seconds: number): TimerDigits => {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return [h, Math.floor(m / 10), m % 10, Math.floor(s / 10), s % 10];
};

export const fromDigits = ([h, m10, m1, s10, s1]: TimerDigits) =>
  Math.min(TIMER_MAX_SECONDS, h * 3600 + (m10 * 10 + m1) * 60 + s10 * 10 + s1);

export interface ReferencesWindowState {
  /** Index into `fields()`. */
  cursor: number;
  /** Timer entry in progress: the digits and the one highlighted. */
  timerEntry: { digits: TimerDigits; index: number } | null;
  /** The page menu's highlighted option, or null with the menu closed. */
  menu: number | null;
}

export interface ReferencesWindowDeps {
  references: References;
  now(): number;
  close(): void;
}

export function createReferencesWindow(deps: ReferencesWindowDeps) {
  const { references } = deps;
  const store = createStore<ReferencesWindowState>({ cursor: 0, timerEntry: null, menu: null });

  /** The fields in large-knob order; the minimums altitude only with MINS on. */
  const fields = (): ReferencesField[] => {
    const { vspeeds, minimums } = references.store.get();
    return [
      { kind: 'timer' },
      { kind: 'updown' },
      { kind: 'action' },
      ...vspeeds.flatMap((_, index): ReferencesField[] => [
        { kind: 'vspeed', index },
        { kind: 'vspeedOn', index },
      ]),
      { kind: 'minsMode' },
      ...(minimums.mode === 'OFF' ? [] : [{ kind: 'minsValue' } as const]),
    ];
  };

  const field = (s = store.get()): ReferencesField => {
    const all = fields();
    return all[Math.min(s.cursor, all.length - 1)];
  };

  const moveCursor = (step: number) => {
    const count = fields().length;
    store.set((s) => ({ cursor: Math.max(0, Math.min(count - 1, s.cursor + step)) }));
  };

  const commitTimerEntry = () => {
    const entry = store.get().timerEntry;
    if (entry) references.setTimerSeconds(fromDigits(entry.digits), deps.now());
    store.set({ timerEntry: null });
  };

  const onSmallKnob = (step: number) => {
    const s = store.get();
    const f = field(s);
    const refs = references.store.get();
    switch (f.kind) {
      case 'timer': {
        if (!s.timerEntry) {
          const seconds = timerReading(refs.timer, deps.now()).seconds;
          store.set({ timerEntry: { digits: toDigits(seconds), index: 0 } });
          return;
        }
        const { digits, index } = s.timerEntry;
        const max = DIGIT_MAX[index];
        const next = [...digits] as TimerDigits;
        next[index] = (digits[index] + step + max + 1) % (max + 1);
        store.set({ timerEntry: { digits: next, index } });
        return;
      }
      case 'updown':
        references.setTimerDirection(step > 0 ? 'DN' : 'UP', deps.now());
        return;
      case 'vspeed': {
        const v = refs.vspeeds[f.index];
        references.setVSpeed(v.id, v.speed + step);
        return;
      }
      case 'vspeedOn':
        references.setVSpeedOn(refs.vspeeds[f.index].id, step > 0);
        return;
      case 'minsMode':
        references.setMinimumsMode(step > 0 ? 'BARO' : 'OFF');
        return;
      case 'minsValue':
        references.setMinimumsFeet(refs.minimums.feet + step * MINIMUMS_STEP_FT);
        return;
      case 'action':
        return;
    }
  };

  const onLargeKnob = (step: number) => {
    const { timerEntry } = store.get();
    if (timerEntry) {
      const index = Math.max(0, Math.min(DIGIT_MAX.length - 1, timerEntry.index + step));
      store.set({ timerEntry: { ...timerEntry, index } });
      return;
    }
    moveCursor(step);
  };

  const onEnter = () => {
    const f = field();
    switch (f.kind) {
      case 'timer':
        commitTimerEntry();
        moveCursor(1);
        return;
      case 'action':
        references.timerActionPressed(deps.now());
        return;
      case 'minsValue':
        return;
      default:
        moveCursor(1);
    }
  };

  const runMenu = (option: number) => {
    if (option === 0) references.setAllVSpeedsOn(true);
    else if (option === 1) references.setAllVSpeedsOn(false);
    else references.restoreVSpeedDefaults();
  };

  const handleMenu = (e: BezelEvent, menuIndex: number): boolean => {
    if (e.type === 'knobTurn' && e.knob === 'FMS') {
      const step = e.dir === 'inc' ? 1 : -1;
      const index = Math.max(0, Math.min(REFERENCES_MENU.length - 1, menuIndex + step));
      store.set({ menu: index });
      return true;
    }
    if (isKey(e, 'ENT')) {
      runMenu(menuIndex);
      store.set({ menu: null });
      return true;
    }
    if (isKey(e, 'CLR') || isKey(e, 'MENU')) {
      store.set({ menu: null });
      return true;
    }
    // The menu keeps the FMS knob's push to itself too.
    return e.type === 'knobPush' && e.knob === 'FMS';
  };

  const handle = (e: BezelEvent): boolean => {
    const s = store.get();
    if (s.menu !== null) return handleMenu(e, s.menu);

    if (e.type === 'knobTurn' && e.knob === 'FMS') {
      const step = e.dir === 'inc' ? 1 : -1;
      if (e.ring === 'inner') onSmallKnob(step);
      else onLargeKnob(step);
      return true;
    }
    if (isKey(e, 'ENT')) {
      onEnter();
      return true;
    }
    if (isKey(e, 'CLR')) {
      if (s.timerEntry) store.set({ timerEntry: null });
      else deps.close();
      return true;
    }
    if (isKey(e, 'MENU')) {
      store.set({ timerEntry: null, menu: 0 });
      return true;
    }
    return false;
  };

  return { store, fields, field, handle };
}

export type ReferencesWindow = ReturnType<typeof createReferencesWindow>;
