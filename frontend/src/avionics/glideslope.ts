import { CdiSource, navIndexOf, NavSignal } from './cdi';
import { LatLon, normalize180 } from './fms/geo';
import { glideslopeDots, isLocalizer } from './navReceiver';
import { isLocalizerFrequency } from './navRadios';

/**
 * The Glideslope Indicator left of the altimeter (Pilot's Guide 190-02177-00, 2.1 "Vertical
 * Deviation", Figure 2-12).
 *
 * Confirmed (Garmin):
 * - It appears whenever an ILS frequency is tuned in the active NAV field and the selected course
 *   and the heading are within 107° of each other.
 * - A green diamond shows the deviation, like the needle of a conventional glideslope indicator.
 *   Figure 2-12 shows a "G" above a scale of two dots each way.
 * - With a localizer frequency tuned and no glideslope, "NO GS" replaces the diamond.
 *
 * Inferred:
 * - The "active NAV field" is that of the radio the CDI uses (the green one), so the indicator
 *   shows only with NAV1 or NAV2 as the CDI source.
 * - "No glideslope" covers a localizer without one, a localizer not received and a glideslope out
 *   of coverage alike. Reception and scaling are in `navReceiver.ts`.
 */

/** Course and heading must be within this of each other (2.1). */
export const GS_COURSE_HEADING_LIMIT_DEG = 107;

/** The diamond's deviation in dots (glide path above the aircraft +), or "NO GS". */
export type GlideslopeIndication = { kind: 'diamond'; dots: number } | { kind: 'noGs' };

export interface GlideslopeInputs {
  source: CdiSource;
  /** The selected course of NAV1 and NAV2, degrees. */
  navCourses: readonly [number, number];
  nav: readonly [NavSignal, NavSignal];
  position: LatLon | null;
  altitudeFt: number;
  headingDeg: number;
}

/** What the Glideslope Indicator shows, or null while it isn't shown. */
export function glideslopeIndication(inputs: GlideslopeInputs): GlideslopeIndication | null {
  const index = navIndexOf(inputs.source);
  if (index === null) return null;
  const { frequency, station } = inputs.nav[index];
  if (!isLocalizerFrequency(frequency)) return null;
  const offHeading = Math.abs(normalize180(inputs.navCourses[index] - inputs.headingDeg));
  if (offHeading > GS_COURSE_HEADING_LIMIT_DEG) return null;
  const dots =
    station && inputs.position && isLocalizer(station)
      ? glideslopeDots(station, inputs.position, inputs.altitudeFt)
      : null;
  return dots === null ? { kind: 'noGs' } : { kind: 'diamond', dots };
}
