import { createStore, useStore } from '../core/store';
import { NavPoint } from '../../providers/WebSocketContext';
import { bearingDeg, crossTrackNm, distanceNm, LatLon, normalize180 } from './geo';
import { ApproachLeg, legIndexOf, LoadedApproach, missedIndexOf } from './approach';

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
 * The active flight plan: waypoints in order (origin first, destination last), a loaded approach,
 * the index of the waypoint currently being flown to (the "active waypoint"), and an active
 * direct-to. The plan lives only in the cockpit; the aircraft follows it through the autopilot.
 *
 * What is navigated is the plan's route (`routeOf`): the waypoints, then the approach's legs.
 * Loading an approach "adds the approach to the end of the flight plan" (Pilot's Guide 5.8). When
 * the plan ends at the approach's airport, the route leaves that airport out and goes from the
 * last enroute waypoint to the approach (inferred: Fig. 5-77 lists the destination below the
 * approach, not as a leg before it). `activeIndex` counts along the route.
 */
export interface FlightPlanState {
  waypoints: NavPoint[] | null;
  /** The loaded approach, or null (5.8 "Approaches": one at a time). */
  approach: LoadedApproach | null;
  activeIndex: number;
  directTo: DirectTo | null;
}

export const flightPlanStore = createStore<FlightPlanState>({
  waypoints: null,
  approach: null,
  activeIndex: 0,
  directTo: null,
});

const NO_ROUTE: readonly NavPoint[] = [];
/** The last route built for each approach, with the waypoints it was built from. */
const routeCache = new WeakMap<
  LoadedApproach,
  { waypoints: NavPoint[] | null; route: readonly NavPoint[] }
>();

/** The waypoints of the plan before the approach (see `FlightPlanState`). */
function enrouteOf(waypoints: readonly NavPoint[], approach: LoadedApproach): readonly NavPoint[] {
  const last = waypoints[waypoints.length - 1];
  const endsAtAirport =
    waypoints.length >= 2 &&
    last.type.includes('airport') &&
    [last.ident, last.icaoCode].includes(approach.procedure.airport);
  return endsAtAirport ? waypoints.slice(0, -1) : waypoints;
}

/**
 * The waypoints navigated in order: the plan's waypoints, then its approach. The same array is
 * returned while the plan and approach are unchanged, so it can be read in a store selector.
 */
export function routeOf(
  state: Pick<FlightPlanState, 'waypoints' | 'approach'>
): readonly NavPoint[] {
  const { waypoints, approach } = state;
  if (!approach) return waypoints ?? NO_ROUTE;
  const cached = routeCache.get(approach);
  if (cached && cached.waypoints === waypoints) return cached.route;
  const route = [...enrouteOf(waypoints ?? [], approach), ...approach.legs.map((leg) => leg.fix)];
  routeCache.set(approach, { waypoints, route });
  return route;
}

/** Route index of the approach's first leg, or -1 without an approach. */
export function approachStartIndex(state: Pick<FlightPlanState, 'waypoints' | 'approach'>) {
  return state.approach ? routeOf(state).length - state.approach.legs.length : -1;
}

/** The approach leg being flown to, or null outside the approach (or off route). */
export function activeApproachLeg(state: FlightPlanState): ApproachLeg | null {
  const { approach, activeIndex, directTo } = state;
  if (!approach || (directTo && !directTo.onRoute)) return null;
  return approach.legs[activeIndex - approachStartIndex(state)] ?? null;
}

/** Whether the loaded approach is active: its waypoints are being navigated (5.8). */
export const approachActive = (state: FlightPlanState) => activeApproachLeg(state) !== null;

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

/**
 * The store update for a new plan or approach: the active waypoint stays active where it is still
 * in the route (it may have moved along it), otherwise the default applies. An on-route direct-to
 * ends if the change removed or replaced its waypoint.
 */
function replaceRoute(
  s: FlightPlanState,
  change: Pick<FlightPlanState, 'waypoints' | 'approach'>
): Partial<FlightPlanState> {
  const previous = routeOf(s)[s.activeIndex];
  const route = routeOf(change);
  const kept = previous ? route.indexOf(previous) : -1;
  const activeIndex = kept >= 0 ? kept : normalizeActiveIndex(s.activeIndex, route.length);
  const directTo =
    s.directTo?.onRoute && route[activeIndex] !== s.directTo.target ? null : s.directTo;
  return { ...change, activeIndex, directTo };
}

export function editFlightPlan(waypoints: NavPoint[]) {
  flightPlanStore.set((s) => replaceRoute(s, { waypoints, approach: s.approach }));
}

/**
 * Inserts `waypoint` into the plan in front of the waypoint at `index` (Pilot's Guide 5.6,
 * "Adding Waypoints to an Existing Flight Plan", printed 187–188: the new waypoint goes in front
 * of the highlighted one, and the active plan changes as each waypoint is entered).
 *
 * In front of the active waypoint, the new waypoint becomes the active one: the active leg now
 * runs from the waypoint before it to the new waypoint, so nothing is skipped. An on-route
 * direct-to ends, since its waypoint is no longer the active one. Further back, the active
 * waypoint stays where it is. (From the sim: the Working Title NXi's Fms.planAddLeg keeps the
 * active leg index for an insert at the active leg, so the new leg becomes active; the guide
 * doesn't say.)
 */
export function insertFlightPlanWaypoint(index: number, waypoint: NavPoint) {
  flightPlanStore.set((s) => {
    const waypoints = [...(s.waypoints ?? [])];
    waypoints.splice(index, 0, waypoint);
    const update = replaceRoute(s, { waypoints, approach: s.approach });
    // The active waypoint must be a plan waypoint, not an approach fix that shares its index.
    const intoActiveLeg =
      index > 0 && index === s.activeIndex && s.waypoints?.[index] === routeOf(s)[index];
    if (!intoActiveLeg) return update;
    return { ...update, activeIndex: index, directTo: s.directTo?.onRoute ? null : s.directTo };
  });
}

/** Deletes the flight plan, its approach with it. An off-route direct-to stays. */
export function clearFlightPlan() {
  flightPlanStore.set((s) => ({
    waypoints: null,
    approach: null,
    activeIndex: 0,
    directTo: s.directTo?.onRoute ? null : s.directTo,
  }));
}

/**
 * Loads an approach at the end of the plan, replacing any loaded approach, without navigating
 * it: guidance continues along the plan (5.8 "Approaches", "Load").
 */
export function loadApproach(approach: LoadedApproach) {
  flightPlanStore.set((s) => replaceRoute(s, { waypoints: s.waypoints, approach }));
}

/** Removes the approach from the plan (5.8, "Removing an Approach"). */
export function removeApproach() {
  flightPlanStore.set((s) => replaceRoute(s, { waypoints: s.waypoints, approach: null }));
}

/**
 * The store update that activates the loaded approach: guidance to its first waypoint begins at
 * once (5.8, "Activate"). Inferred: from the present position, as an on-route direct-to.
 */
export function activateApproach(
  state: FlightPlanState,
  position: LatLon
): Partial<FlightPlanState> {
  const start = approachStartIndex(state);
  if (start < 0) return {};
  return {
    activeIndex: start,
    directTo: { target: routeOf(state)[start], origin: { ...position }, onRoute: true },
  };
}

/**
 * The store update for Activate Leg (Pilot's Guide 5.6, "Activating a Flight Plan Leg", printed
 * 204): the leg ending at route index `index` becomes the active leg, flown from the waypoint
 * before it. A direct-to ends (from the sim: the Working Title NXi's Fms.activateLeg removes a
 * direct-to). The first waypoint has no leg into it, so it can't be activated.
 */
export function activateLeg(state: FlightPlanState, index: number): Partial<FlightPlanState> {
  if (index < 1 || index >= routeOf(state).length) return {};
  return { activeIndex: index, directTo: null };
}

/**
 * The store update for Activate Vector-to-Final: the inbound course to the FAF becomes the active
 * leg (5.8, "Activating an Approach"), from the fix before it.
 */
export function activateVectorToFinal(state: FlightPlanState): Partial<FlightPlanState> {
  const faf = state.approach ? legIndexOf(state.approach, 'FAF') : -1;
  if (faf < 0) return {};
  return { activeIndex: approachStartIndex(state) + faf, directTo: null };
}

/**
 * The store update for Activate Missed Approach: the aircraft sequences to the missed approach
 * (5.8 "Missed Approach"), along the leg from the missed approach point.
 */
export function activateMissedApproach(state: FlightPlanState): Partial<FlightPlanState> {
  const missed = state.approach ? missedIndexOf(state.approach) : -1;
  if (missed < 0 || !approachActive(state)) return {};
  return { activeIndex: approachStartIndex(state) + missed, directTo: null };
}

const sameWaypoint = (a: NavPoint, b: NavPoint) =>
  a.ident === b.ident && a.latitude === b.latitude && a.longitude === b.longitude;

/**
 * Where `target` is in the plan, or -1: the first match from the active waypoint on, else any
 * earlier one, so a plan that visits a waypoint twice goes to the next visit.
 */
export function planIndexOf(state: FlightPlanState, target: NavPoint): number {
  const waypoints = routeOf(state);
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
        directTo: { target: routeOf(state)[planIndex], origin, onRoute: true },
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
 *
 * Sequencing stops at the missed approach point: the missed approach is flown only once it is
 * activated (5.8 "Missed Approach": the PROC key, the SUSP softkey or the GA switch). Until then
 * GPS keeps the final approach course, as past the last waypoint of a plan; once the MAP is
 * crossed, SUSP is annunciated (`suspendedAtMissedApproachPoint`).
 */
export function sequenceActiveWaypoint(state: FlightPlanState, position: LatLon): number {
  const { activeIndex, directTo } = state;
  const waypoints = routeOf(state);
  // An off-route direct-to holds the plan where it was.
  if (waypoints.length === 0 || (directTo && !directTo.onRoute)) return activeIndex;
  const active = waypoints[activeIndex];
  const isLast = activeIndex >= waypoints.length - 1;
  if (activeApproachLeg(state)?.role === 'MAP') return activeIndex;
  if (active && !isLast && distanceNm(position, active) < WAYPOINT_ARRIVAL_NM) {
    return activeIndex + 1;
  }
  return activeIndex;
}

/**
 * Whether automatic sequencing is suspended at the missed approach point: the MAP is the active
 * waypoint and the aircraft has crossed it (2.1 "OBS Mode": as the aircraft crosses the MAP,
 * approach sequencing is suspended and SUSP is annunciated). Crossed means past the line through
 * the MAP square to the final course, the GPS TO/FROM boundary (inferred: the guide doesn't define
 * the crossing). The missed approach resumes it (5.8 "Missed Approach").
 */
export function suspendedAtMissedApproachPoint(state: FlightPlanState, position: LatLon): boolean {
  if (activeApproachLeg(state)?.role !== 'MAP') return false;
  const leg = activeLegInfo(state, position, 0);
  if (!leg || (!leg.from && !leg.direct)) return false;
  return Math.abs(normalize180(leg.bearing - leg.dtk)) > 90;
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

/**
 * The waypoint being flown to: a direct-to's destination, else the active waypoint of the route
 * (`routeOf`, approach legs included).
 */
export function activeWaypoint(state: FlightPlanState): NavPoint | null {
  return state.directTo?.target ?? routeOf(state)[state.activeIndex] ?? null;
}

export function activeLegInfo(
  state: FlightPlanState,
  position: LatLon,
  groundSpeedKt: number
): ActiveLegInfo | null {
  const { activeIndex, directTo } = state;
  const waypoints = routeOf(state);
  const to = activeWaypoint(state);
  if (!to) return null;
  const from = !directTo && activeIndex > 0 ? waypoints[activeIndex - 1] : null;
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
/** The waypoints navigated: the plan, then its approach (`routeOf`). */
export const useRoute = () => useStore(flightPlanStore, routeOf);
export const useLoadedApproach = () => useStore(flightPlanStore, (s) => s.approach);
export const useActiveWaypointIndex = () => useStore(flightPlanStore, (s) => s.activeIndex);
export const useDirectTo = () => useStore(flightPlanStore, (s) => s.directTo);
