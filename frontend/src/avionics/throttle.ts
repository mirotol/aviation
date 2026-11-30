import { createStore, Store } from './core/store';
import { FlightSnapshot } from '../providers/WebSocketContext';

/**
 * The power lever. It belongs to the aircraft: the backend keeps the throttle position and reports
 * it in every snapshot (`engine.throttle`), and the cockpit sends changes as /app/controls.
 *
 * While a change is on its way, `pending` holds the new position, so the lever and repeated key
 * presses don't jump back to the old value for a frame.
 */
export const THROTTLE_STEP = 0.05;

/**
 * Keyboard controls, the Microsoft Flight Simulator defaults (F1 idle, F2 decrease, F3 increase,
 * F4 full), plus - and = for keyboards whose function keys need the Fn key.
 */
export const THROTTLE_KEYS: Record<string, 'idle' | 'decrease' | 'increase' | 'full'> = {
  F1: 'idle',
  F2: 'decrease',
  F3: 'increase',
  F4: 'full',
  '-': 'decrease',
  '=': 'increase',
  '+': 'increase',
};

export interface ThrottleState {
  pending: number | null;
}

export interface ThrottleDeps {
  telemetry: Store<{ snapshot: FlightSnapshot | null }>;
  /** Sends a command; false when there is no connection. */
  send: (destination: string, body: unknown) => boolean;
}

const clamp01 = (value: number) => Math.min(Math.max(value, 0), 1);

/** Lever positions are kept to whole percent, so steps don't accumulate rounding errors. */
const roundPercent = (value: number) => Math.round(clamp01(value) * 100) / 100;

export function createThrottle({ telemetry, send }: ThrottleDeps) {
  const store = createStore<ThrottleState>({ pending: null });

  /** The aircraft's reported throttle, or null without engine data (recorded flights). */
  const reported = () => telemetry.get().snapshot?.engine?.throttle ?? null;

  /** Where the lever is: the position being sent, or the aircraft's. */
  const position = () => store.get().pending ?? reported();

  /** Moves the lever. Does nothing without an aircraft that has a throttle. */
  const set = (value: number) => {
    if (reported() === null) return;
    const next = roundPercent(value);
    if (send('/app/controls', { throttle: next })) store.set({ pending: next });
  };

  const step = (direction: 1 | -1) => {
    const current = position();
    if (current !== null) set(current + direction * THROTTLE_STEP);
  };

  /** Handles a keyboard key; returns true when it was a throttle key. */
  const handleKey = (key: string): boolean => {
    const action = THROTTLE_KEYS[key];
    if (!action) return false;
    if (action === 'idle') set(0);
    else if (action === 'full') set(1);
    else step(action === 'increase' ? 1 : -1);
    return true;
  };

  // The change has arrived once the aircraft reports it (or the aircraft is gone).
  telemetry.subscribe(() => {
    const { pending } = store.get();
    if (pending === null) return;
    const actual = reported();
    if (actual === null || Math.abs(actual - pending) < 1e-6) store.set({ pending: null });
  });

  return { store, position, set, step, handleKey };
}

export type Throttle = ReturnType<typeof createThrottle>;
