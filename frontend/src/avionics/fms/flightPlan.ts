import { createStore, useStore } from '../core/store';
import { NavPoint } from '../../providers/WebSocketContext';
import { bearingDeg, crossTrackNm, distanceNm, LatLon } from './geo';

/**
 * A direct-to (Pilot's Guide 190-02177-00, 5.5 "Direct-to Navigation"): a course line from the
 * present position at activation to the destination.
 *
 * - On route: the destination is a waypoint of the active flight plan (`activeIndex` points at
 *   it). After it is reached, sequencing continues with the rest of the plan.
 * - Off route: any other waypoint. The plan is kept but not navigated or sequenced, and the
 *   direct-to stays active at the destination until it is cancelled or replaced.
 */
export interface DirectTo {
  target: NavPoint;
  /** Present position when the direct-to was activated: the start of its course line. */
  origin: LatLon;
  onRoute: boolean;
}

/**
 * The active flight plan: waypoints in order (origin first, destination last) and the index of
 * the waypoint currently being flown to (the "active waypoint"), plus an active direct-to. The
 * plan lives only in the cockpit; the aircraft follows it through the autopilot.
 */
export interface FlightPlanState {
  waypoints: NavPoint[] | null;
  activeIndex: number;
  directTo: DirectTo | null;
}

export const flightPlanStore = createStore<FlightPlanState>({
  waypoints: null,
  activeIndex: 0,
  directTo: null,
});

/** Distance at which the active waypoint counts as reached and the next one becomes active. */
export const WAYPOINT_ARRIVAL_NM = 0.5;

/**
 * Keeps the active waypoint valid after the plan changes. With two or more waypoints the first
 * leg (origin to the second waypoint) is active by default.
 */
export function normalizeActiveIndex(previous: number, count: number): number {
  if (count <= 1) return 0;
  return previous >= 1 && previous < count ? previous : 1;
}

export function editFlightPlan(waypoints: NavPoint[]) {
  flightPlanStore.set((s) => {
    const activeIndex = normalizeActiveIndex(s.activeIndex, waypoints.length);
    // An on-route direct-to ends if the edit removed or replaced its waypoint.
    const directTo =
      s.directTo?.onRoute && waypoints[activeIndex] !== s.directTo.target ? null : s.directTo;
    return { waypoints, activeIndex, directTo };
  });
}

export function clearFlightPlan() {
  flightPlanStore.set((s) => ({
    waypoints: null,
    activeIndex: 0,
    directTo: s.directTo?.onRoute ? null : s.directTo,
  }));
}

const sameWaypoint = (a: NavPoint, b: NavPoint) =>
  a.ident === b.ident && a.latitude === b.latitude && a.longitude === b.longitude;

/**
 * Where `target` is in the plan, or -1: the first match from the active waypoint on, else any
 * earlier one, so a plan that visits a waypoint twice goes to the next visit.
 */
export function planIndexOf(state: FlightPlanState, target: NavPoint): number {
  const waypoints = state.waypoints ?? [];
  const ahead = waypoints.findIndex((wp, i) => i >= state.activeIndex && sameWaypoint(wp, target));
  return ahead >= 0 ? ahead : waypoints.findIndex((wp) => sameWaypoint(wp, target));
}

/**
 * The store update that activates a direct-to `target` from `position`. A waypoint of the plan
 * gives an on-route direct-to that makes it the active waypoint.
 */
export function activateDirectTo(
  state: FlightPlanState,
  target: NavPoint,
  position: LatLon
): Partial<FlightPlanState> {
  const planIndex = planIndexOf(state, target);
  const origin = { latitude: position.latitude, longitude: position.longitude };
  return planIndex >= 0
    ? {
        activeIndex: planIndex,
        directTo: { target: state.waypoints![planIndex], origin, onRoute: true },
      }
    : { directTo: { target, origin, onRoute: false } };
}

/**
 * Cancels the direct-to. With a flight plan the FMS resumes it: on route at the same active
 * waypoint, now along its leg; off route at the waypoint it was flying to before. (The real unit
 * resumes "along the closest leg"; the active waypoint is kept here.)
 */
export function cancelDirectTo() {
  flightPlanStore.set({ directTo: null });
}

/**
 * Advances to the next waypoint when the aircraft is within the arrival distance of the active
 * one. Returns the (possibly unchanged) active index.
 */
export function sequenceActiveWaypoint(state: FlightPlanState, position: LatLon): number {
  const { waypoints, activeIndex, directTo } = state;
  // An off-route direct-to holds the plan where it was.
  if (!waypoints || waypoints.length === 0 || (directTo && !directTo.onRoute)) return activeIndex;
  const active = waypoints[activeIndex];
  const isLast = activeIndex >= waypoints.length - 1;
  if (active && !isLast && distanceNm(position, active) < WAYPOINT_ARRIVAL_NM) {
    return activeIndex + 1;
  }
  return activeIndex;
}

/** Navigation data for the leg to the active waypoint. */
export interface ActiveLegInfo {
  /** The leg's start waypoint; null when flying direct (a direct-to, or the plan's origin). */
  from: NavPoint | null;
  /** True for a direct-to, which annunciates with the direct-to symbol. */
  direct: boolean;
  to: NavPoint;
  /** Desired track of the leg, degrees true. Direct from present position without a "from". */
  dtk: number;
  /** Bearing from present position to the active waypoint, degrees true. */
  bearing: number;
  /** Distance to the active waypoint, nautical miles. */
  distance: number;
  /** Estimated time en route to the active waypoint, seconds; null when not moving. */
  ete: number | null;
  /** Distance right (+) or left (-) of the leg's course line, nautical miles; 0 when direct. */
  crossTrack: number;
}

/** The waypoint being flown to: a direct-to's destination, else the plan's active waypoint. */
export function activeWaypoint(state: FlightPlanState): NavPoint | null {
  return state.directTo?.target ?? state.waypoints?.[state.activeIndex] ?? null;
}

export function activeLegInfo(
  state: FlightPlanState,
  position: LatLon,
  groundSpeedKt: number
): ActiveLegInfo | null {
  const { waypoints, activeIndex, directTo } = state;
  const to = activeWaypoint(state);
  if (!to) return null;
  const from = !directTo && activeIndex > 0 ? waypoints![activeIndex - 1] : null;
  // The course line starts at the previous waypoint, or where the direct-to was activated.
  const lineStart: LatLon | null = directTo?.origin ?? from;
  const distance = distanceNm(position, to);
  const bearing = bearingDeg(position, to);
  return {
    from,
    direct: directTo !== null,
    to,
    dtk: lineStart ? bearingDeg(lineStart, to) : bearing,
    bearing,
    distance,
    ete: groundSpeedKt > 30 ? (distance / groundSpeedKt) * 3600 : null,
    crossTrack: lineStart ? crossTrackNm(lineStart, to, position) : 0,
  };
}

/** Desired track and length of the leg ending at each waypoint (none for the origin). */
export function legData(waypoints: readonly NavPoint[] | null) {
  return (waypoints ?? []).map((wp, i, all) =>
    i === 0 ? null : { dtk: bearingDeg(all[i - 1], wp), distance: distanceNm(all[i - 1], wp) }
  );
}

export const useFlightPlan = () => useStore(flightPlanStore, (s) => s.waypoints);
export const useActiveWaypointIndex = () => useStore(flightPlanStore, (s) => s.activeIndex);
export const useDirectTo = () => useStore(flightPlanStore, (s) => s.directTo);
