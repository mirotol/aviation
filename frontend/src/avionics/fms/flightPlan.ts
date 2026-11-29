import { createStore, useStore } from '../core/store';
import { sendCommand } from '../link';
import { NavPoint } from '../../providers/WebSocketContext';

/** The active flight plan as an ordered list of waypoints (origin first, destination last). */
export const flightPlanStore = createStore<{ waypoints: NavPoint[] | null }>({ waypoints: null });

/** Replaces the local copy only, e.g. when the backend reports its plan. */
export const setLocalFlightPlan = (waypoints: NavPoint[] | null) =>
  flightPlanStore.set({ waypoints });

/** Changes the active flight plan and sends it to the backend. */
export function editFlightPlan(waypoints: NavPoint[]) {
  setLocalFlightPlan(waypoints);
  sendCommand('/app/updateFlightPlan', waypoints);
}

export function clearFlightPlan() {
  setLocalFlightPlan(null);
  sendCommand('/app/updateFlightPlan', []);
}

export const useFlightPlan = () => useStore(flightPlanStore, (s) => s.waypoints);
