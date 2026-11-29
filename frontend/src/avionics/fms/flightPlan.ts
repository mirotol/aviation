import { createStore, useStore } from '../core/store';
import { NavPoint } from '../../providers/WebSocketContext';
import { bearingDeg, crossTrackNm, distanceNm, LatLon } from './geo';

/**
 * The active flight plan: waypoints in order (origin first, destination last) and the index of
 * the waypoint currently being flown to (the "active waypoint"). The plan lives only in the
 * cockpit; the aircraft follows it through the autopilot.
 */
export interface FlightPlanState {
  waypoints: NavPoint[] | null;
  activeIndex: number;
}

export const flightPlanStore = createStore<FlightPlanState>({ waypoints: null, activeIndex: 0 });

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
  flightPlanStore.set((s) => ({
    waypoints,
    activeIndex: normalizeActiveIndex(s.activeIndex, waypoints.length),
  }));
}

export function clearFlightPlan() {
  flightPlanStore.set({ waypoints: null, activeIndex: 0 });
}

/**
 * Advances to the next waypoint when the aircraft is within the arrival distance of the active
 * one. Returns the (possibly unchanged) active index.
 */
export function sequenceActiveWaypoint(state: FlightPlanState, position: LatLon): number {
  const { waypoints, activeIndex } = state;
  if (!waypoints || waypoints.length === 0) return activeIndex;
  const active = waypoints[activeIndex];
  const isLast = activeIndex >= waypoints.length - 1;
  if (active && !isLast && distanceNm(position, active) < WAYPOINT_ARRIVAL_NM) {
    return activeIndex + 1;
  }
  return activeIndex;
}

/** Navigation data for the leg to the active waypoint. */
export interface ActiveLegInfo {
  from: NavPoint | null;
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

export function activeLegInfo(
  state: FlightPlanState,
  position: LatLon,
  groundSpeedKt: number
): ActiveLegInfo | null {
  const { waypoints, activeIndex } = state;
  const to = waypoints?.[activeIndex];
  if (!to) return null;
  const from = activeIndex > 0 ? waypoints![activeIndex - 1] : null;
  const distance = distanceNm(position, to);
  const bearing = bearingDeg(position, to);
  return {
    from,
    to,
    dtk: from ? bearingDeg(from, to) : bearing,
    bearing,
    distance,
    ete: groundSpeedKt > 30 ? (distance / groundSpeedKt) * 3600 : null,
    crossTrack: from ? crossTrackNm(from, to, position) : 0,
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
