/**
 * The wheel brakes (toe brakes), held on with a key like the Microsoft Flight Simulator default
 * ("." held), or B. They belong to the aircraft: the cockpit sends /app/controls `{brakes}` when
 * the key goes down and up, and the simulated aircraft brakes only while it is on the ground.
 */
export const BRAKE_KEYS: ReadonlySet<string> = new Set(['.', 'b', 'B']);

export interface BrakesDeps {
  /** Sends a command; false when there is no connection. */
  send: (destination: string, body: unknown) => boolean;
}

export function createBrakes({ send }: BrakesDeps) {
  let held = false;

  const apply = (on: boolean) => {
    if (held === on) return;
    held = on;
    send('/app/controls', { brakes: on });
  };

  /** Returns true when the key is a brake key. Key repeat sends nothing more. */
  const keyDown = (key: string): boolean => {
    if (!BRAKE_KEYS.has(key)) return false;
    apply(true);
    return true;
  };

  const keyUp = (key: string): boolean => {
    if (!BRAKE_KEYS.has(key)) return false;
    apply(false);
    return true;
  };

  /** Lets go, for example when the window loses focus and misses the key-up. */
  const releaseAll = () => apply(false);

  /** A new aircraft starts with the brakes off: forget the held state without sending. */
  const reset = () => {
    held = false;
  };

  return { keyDown, keyUp, releaseAll, reset, isHeld: () => held };
}

export type Brakes = ReturnType<typeof createBrakes>;
