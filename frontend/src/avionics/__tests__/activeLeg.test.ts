import {
  activateDirectTo,
  activeLegInfo,
  FlightPlanState,
  flightPlanStore,
  insertFlightPlanWaypoint,
} from '../fms/flightPlan';
import { NavPoint } from '../../providers/WebSocketContext';

const wp = (ident: string, latitude: number, longitude: number): NavPoint => ({
  ident,
  type: 'small_airport',
  latitude,
  longitude,
});

const EFHK = wp('EFHK', 60.3172, 24.9633);
const EFHV = wp('EFHV', 60.6544, 24.8811);
const EFNU = wp('EFNU', 60.3339, 24.2964);
const EFLA = wp('EFLA', 61.1442, 25.6936);

const state = (over: Partial<FlightPlanState> = {}): FlightPlanState => ({
  waypoints: [EFHK, EFNU],
  approach: null,
  activeIndex: 1,
  directTo: null,
  ...over,
});
const position = { latitude: 60.32, longitude: 24.96 };

describe('inserting a waypoint into the active flight plan', () => {
  it('in front of the active waypoint makes it the active one, so it is not skipped', () => {
    flightPlanStore.set(state());
    insertFlightPlanWaypoint(1, EFHV);
    const s = flightPlanStore.get();
    expect(s.waypoints).toEqual([EFHK, EFHV, EFNU]);
    expect(s.activeIndex).toBe(1);
    const leg = activeLegInfo(s, position, 100)!;
    expect(leg.from).toBe(EFHK);
    expect(leg.to).toBe(EFHV);
  });

  it('behind the active waypoint keeps it active', () => {
    flightPlanStore.set(state({ waypoints: [EFHK, EFHV, EFNU], activeIndex: 2 }));
    insertFlightPlanWaypoint(1, EFLA);
    expect(flightPlanStore.get()).toMatchObject({
      waypoints: [EFHK, EFLA, EFHV, EFNU],
      activeIndex: 3,
    });
  });

  it('after the active waypoint leaves the active leg alone', () => {
    flightPlanStore.set(state({ waypoints: [EFHK, EFHV, EFNU], activeIndex: 1 }));
    insertFlightPlanWaypoint(2, EFLA);
    expect(flightPlanStore.get().activeIndex).toBe(1);
  });

  it('in front of the origin while it is active keeps the origin active', () => {
    flightPlanStore.set(state({ waypoints: [EFNU], activeIndex: 0 }));
    insertFlightPlanWaypoint(0, EFHK);
    expect(flightPlanStore.get()).toMatchObject({ waypoints: [EFHK, EFNU], activeIndex: 1 });
  });

  it('in front of an on-route direct-to waypoint ends the direct-to', () => {
    flightPlanStore.set(state());
    flightPlanStore.set((s) => activateDirectTo(s, EFNU, position));
    insertFlightPlanWaypoint(1, EFHV);
    expect(flightPlanStore.get()).toMatchObject({ activeIndex: 1, directTo: null });
  });

  it('keeps an off-route direct-to', () => {
    flightPlanStore.set(state());
    flightPlanStore.set((s) => activateDirectTo(s, EFLA, position));
    insertFlightPlanWaypoint(1, EFHV);
    expect(flightPlanStore.get().directTo?.target).toBe(EFLA);
    expect(flightPlanStore.get().activeIndex).toBe(1);
  });
});
