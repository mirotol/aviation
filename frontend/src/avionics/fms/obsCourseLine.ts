import { destinationPoint, LatLon, normalize360 } from './geo';

/**
 * The GPS OBS course line on the moving maps (MFD Navigation Map, PFD Inset and HSI maps).
 *
 * "While OBS Mode is enabled, a course line is drawn through the Active-to waypoint on the moving
 * map" (Pilot's Guide 190-02177-00, 2.1 "OBS Mode", p. 61). Figure 2-26 shows how: the active
 * leg runs into the waypoint in magenta along the selected course, and an "Extended Course Line"
 * carries on past the waypoint in white, off the edge of the map (confirmed). With OBS off only
 * the magenta leg is drawn.
 *
 * Where Garmin is silent this follows the Working Title G1000 NXi
 * (`garminsdk/components/map/flightplan/MapFlightPathLegRenderers.ts`, `FlightPathObsLegRenderer`):
 * both parts are solid great-circle lines 500 NM long, and the magnetic course is turned into a
 * true one with the variation at the waypoint (from the sim).
 *
 * Only GPS OBS draws a line: the guide describes no map course line for a VOR or localizer CDI
 * source, and OBS mode is a GPS mode. The line follows the FMS's OBS state, not the CDI source,
 * because sequencing stays suspended while a NAV source is selected (inferred).
 */
export interface ObsCourseLine {
  /** Magenta: from 500 NM before the waypoint into it, along the selected course. */
  inbound: LatLon[];
  /** White: from the waypoint 500 NM on along the selected course. */
  outbound: LatLon[];
}

/** Length of each part of the line, nautical miles (Working Title: 500 NM each way). */
export const OBS_LINE_LENGTH_NM = 500;
/** Points per part. A great circle curves on the Mercator map, so it is drawn in pieces. */
const SEGMENTS = 20;

/**
 * The OBS course line through `waypoint`, or null when OBS mode is off or there is no active
 * waypoint.
 *
 * @param course the selected OBS course, degrees magnetic (1–360)
 * @param magVar magnetic variation at the waypoint, degrees, east positive. The simulator has
 *   no magnetic variation (its courses are true, see `cdi.ts`), so the cockpit passes 0.
 */
export function obsCourseLine(
  obs: { obsActive: boolean; selectedCourse: number },
  waypoint: LatLon | null,
  magVar = 0
): ObsCourseLine | null {
  if (!obs.obsActive || !waypoint) return null;
  const trueCourse = normalize360(obs.selectedCourse + magVar);
  const fix = { latitude: waypoint.latitude, longitude: waypoint.longitude };
  const along = (bearing: number) =>
    Array.from({ length: SEGMENTS + 1 }, (_, i) =>
      i === 0 ? fix : destinationPoint(fix, bearing, (OBS_LINE_LENGTH_NM * i) / SEGMENTS)
    );
  return {
    // Back along the same great circle, then reversed so it runs towards the waypoint.
    inbound: along(trueCourse + 180).reverse(),
    outbound: along(trueCourse),
  };
}
