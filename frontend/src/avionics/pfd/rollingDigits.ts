/**
 * The rolling number gauges in the airspeed and altitude pointers (Pilot's Guide 190-02177-00,
 * 2.1: both tapes are a "moving tape rolling number gauge", Figures 2-3 and 2-9).
 *
 * Each column is a drum. The lowest one turns continuously with the value; the ones above it stay
 * put and roll over to the next digit only while the lowest drum passes its last step, like an
 * odometer. On the airspeed the lowest drum is the units (1 kt steps); on the altimeter it is the
 * tens, labelled 00, 20, 40, 60, 80 (20 ft steps).
 */

/**
 * The position of the drum showing the digit at `place` (1, 10, 100, ...) of `value`, in digits:
 * 4 shows a 4, 4.5 is halfway from 4 to 5. Callers take it modulo 10 for the digit on the drum.
 *
 * `step` is the resolution of the lowest drum: the drum at `place` rolls over during the last
 * `step` units before each multiple of `place`. For the lowest drum itself, pass `step = place`
 * to get a drum that turns continuously.
 */
export function drumPosition(value: number, place: number, step: number): number {
  const v = Math.abs(value);
  if (step >= place) return v / place;
  const whole = Math.floor(v / place);
  const intoPlace = v - whole * place;
  const carry = Math.min(Math.max(intoPlace - (place - step), 0), step) / step;
  return whole + carry;
}

/** The airspeed pointer's drums, hundreds to units, for an indicated airspeed in knots. */
export function airspeedDrums(knots: number): { hundreds: number; tens: number; units: number } {
  return {
    hundreds: drumPosition(knots, 100, 1),
    tens: drumPosition(knots, 10, 1),
    units: drumPosition(knots, 1, 1),
  };
}

/** The altitude pointer's tens drum turns in 20 ft steps. */
export const ALTITUDE_TENS_STEP = 20;

/**
 * The altitude pointer's drums: ten thousands to hundreds in whole digits, and the tens drum in
 * 20 ft steps (0 shows 00, 1 shows 20 ... 4 shows 80, 5 is 00 again).
 */
export function altitudeDrums(feet: number): {
  tenThousands: number;
  thousands: number;
  hundreds: number;
  tens: number;
} {
  return {
    tenThousands: drumPosition(feet, 10_000, ALTITUDE_TENS_STEP),
    thousands: drumPosition(feet, 1000, ALTITUDE_TENS_STEP),
    hundreds: drumPosition(feet, 100, ALTITUDE_TENS_STEP),
    tens: (Math.abs(feet) % 100) / ALTITUDE_TENS_STEP,
  };
}

/** A drum digit: the position modulo 10, 0–9. */
export const drumDigit = (position: number) => ((Math.floor(position) % 10) + 10) % 10;

/** A drum label for a digit column: blank for a leading zero, otherwise the digit. */
export const digitLabel =
  (leadingBlank: boolean) =>
  (index: number): string => {
    if (leadingBlank && index <= 0) return '';
    return String(((index % 10) + 10) % 10);
  };
