import { normalize180 } from './fms/geo';
import { ApproachLeg, isLocalizerApproach, LoadedApproach } from './fms/approach';
import { NavIndex } from './navRadios';
import { isLocalizer, Localizer } from './navReceiver';
import { CdiSource, NavSignal } from './cdi';

/**
 * The automatic change of the CDI from GPS to LOC on a localizer or ILS approach (Pilot's Guide
 * 190-02177-00, 2.1 "Course Deviation Indicator", printed page 58). It happens when all of these
 * hold:
 * - a localizer or ILS approach is loaded into the active flight plan;
 * - the final approach fix is the active leg, less than 15 NM away, and the aircraft is moving
 *   toward it;
 * - a valid localizer frequency is tuned;
 * - the GPS CDI deviation is less than 1.2 times full-scale deflection.
 *
 * GPS steering continues after the switch until LOC is captured, up to the FAF (see
 * `autopilot.ts` and `navHeading` in cockpit.ts). Activating Vector-to-Final also switches.
 *
 * Inferred:
 * - "Moving toward" the FAF is a ground track within 90° of the bearing to it.
 * - The valid localizer is the approach's own frequency, active on a NAV radio that receives it;
 *   NAV1 first if both do.
 * - Full scale is the GPS CDI's current two dots, at its flight-phase scale (gpsApproach.ts): on a
 *   LOC/ILS approach that is the terminal 1.0 NM, since its final course is flown on LOC.
 * - It switches once per approach activation, so a pilot who selects GPS again keeps it.
 */
export const LOC_SWITCH_MAX_FAF_NM = 15;
export const LOC_SWITCH_DEVIATION_FACTOR = 1.2;
/** Full-scale deflection: two dots either side. */
export const CDI_FULL_SCALE_DOTS = 2;

export interface LocSwitchInput {
  source: CdiSource;
  approach: LoadedApproach | null;
  /** The approach leg being flown to, or null outside the approach. */
  activeLeg: ApproachLeg | null;
  /** Distance and bearing (degrees true) to the active waypoint. */
  distanceNm: number;
  bearing: number;
  /** Ground track, degrees true. */
  track: number;
  /** GPS CDI deviation in dots, or null without a GPS course. */
  gpsDots: number | null;
  nav: readonly [NavSignal, NavSignal];
}

/** The NAV radio receiving the approach's localizer, or null. NAV1 first. */
export function approachLocalizerRadio(
  approach: LoadedApproach | null,
  nav: readonly [NavSignal, NavSignal]
): { index: NavIndex; localizer: Localizer } | null {
  if (!approach || !isLocalizerApproach(approach.procedure)) return null;
  for (const index of [0, 1] as const) {
    const { frequency, station } = nav[index];
    if (frequency === approach.procedure.frequencyKhz && station && isLocalizer(station)) {
      return { index, localizer: station };
    }
  }
  return null;
}

/** The NAV radio the CDI switches to now, or null when the conditions above don't all hold. */
export function locSwitchRadio(input: LocSwitchInput): NavIndex | null {
  if (input.source !== 'GPS' || input.activeLeg?.role !== 'FAF') return null;
  if (!(input.distanceNm < LOC_SWITCH_MAX_FAF_NM)) return null;
  if (Math.abs(normalize180(input.track - input.bearing)) >= 90) return null;
  if (
    input.gpsDots === null ||
    Math.abs(input.gpsDots) >= LOC_SWITCH_DEVIATION_FACTOR * CDI_FULL_SCALE_DOTS
  ) {
    return null;
  }
  return approachLocalizerRadio(input.approach, input.nav)?.index ?? null;
}
