/**
 * Hand-flying: the pilot's pitch and roll inputs from the keyboard or a gamepad.
 *
 * The inputs command attitude rates. Holding a key (or deflecting the stick) moves the pitch and
 * bank the aircraft holds, and letting go keeps the new attitude, like a trimmed aircraft. The
 * attitude itself lives in the autopilot (`manualPitch`, `manualBank`), which sends it as the
 * autopilot-off command; with the autopilot engaged the inputs do nothing.
 *
 * Keys follow the flight simulator convention of a control column: Up pushes (nose down), Down
 * pulls (nose up), Left and Right roll.
 */
export const PITCH_RATE_DEG_S = 3;
/** Matches the simulated aircraft's roll rate to a commanded bank, so the bank doesn't lag. */
export const BANK_RATE_DEG_S = 10;
/** Stick deflections smaller than this are treated as centred. */
export const GAMEPAD_DEADZONE = 0.15;
/** Longest gap integrated in one go, so a stalled update loop can't jump the attitude. */
const MAX_STEP_S = 0.2;

type Axis = 'pitch' | 'roll';

/** Positive pitch is nose up, positive roll is right wing down. */
export const FLIGHT_KEYS: Record<string, { axis: Axis; value: 1 | -1 }> = {
  ArrowUp: { axis: 'pitch', value: -1 },
  ArrowDown: { axis: 'pitch', value: 1 },
  ArrowLeft: { axis: 'roll', value: -1 },
  ArrowRight: { axis: 'roll', value: 1 },
};

export interface StickInput {
  pitch: number;
  roll: number;
}

/**
 * Pitch and roll from a standard-mapping gamepad's left stick: axis 0 is left/right and axis 1
 * up/down, with down (pulling the stick back) positive, which is nose up. Inside the deadzone the
 * stick reads zero; beyond it the input is rescaled to reach 1 at full deflection.
 */
export function gamepadStick(axes: readonly number[]): StickInput {
  const shape = (value: number | undefined) => {
    const v = value ?? 0;
    if (Math.abs(v) < GAMEPAD_DEADZONE) return 0;
    return (Math.sign(v) * (Math.abs(v) - GAMEPAD_DEADZONE)) / (1 - GAMEPAD_DEADZONE);
  };
  return { pitch: shape(axes[1]), roll: shape(axes[0]) };
}

export interface FlightControlsDeps {
  /** Moves the held attitude; returns false when it can't (the autopilot is engaged). */
  nudge: (pitchDeg: number, bankDeg: number) => boolean;
}

export function createFlightControls({ nudge }: FlightControlsDeps) {
  const held = new Set<string>();
  /** Keys pressed since the last update: a quick tap still counts for one update's worth. */
  const tapped = new Set<string>();
  let stick: StickInput = { pitch: 0, roll: 0 };
  let lastUpdate: number | null = null;

  /** Returns true when the key is a flight control key. */
  const keyDown = (key: string): boolean => {
    if (!FLIGHT_KEYS[key]) return false;
    held.add(key);
    tapped.add(key);
    return true;
  };

  const keyUp = (key: string): boolean => held.delete(key);

  /** Lets go of every key, for example when the window loses focus and misses the key-ups. */
  const releaseAll = () => {
    held.clear();
    tapped.clear();
  };

  const setStick = (input: StickInput) => {
    stick = input;
  };

  const input = (axis: Axis) => {
    let total = axis === 'pitch' ? stick.pitch : stick.roll;
    for (const key of new Set([...held, ...tapped])) {
      if (FLIGHT_KEYS[key].axis === axis) total += FLIGHT_KEYS[key].value;
    }
    return Math.min(Math.max(total, -1), 1);
  };

  /** Applies the inputs for the time since the last update (wall clock, milliseconds). */
  const update = (nowMs: number) => {
    const dt = lastUpdate === null ? 0 : Math.min((nowMs - lastUpdate) / 1000, MAX_STEP_S);
    lastUpdate = nowMs;
    if (dt <= 0) return;
    const pitch = input('pitch') * PITCH_RATE_DEG_S * dt;
    const roll = input('roll') * BANK_RATE_DEG_S * dt;
    tapped.clear();
    if (pitch !== 0 || roll !== 0) nudge(pitch, roll);
  };

  return { keyDown, keyUp, releaseAll, setStick, update };
}

export type FlightControls = ReturnType<typeof createFlightControls>;
