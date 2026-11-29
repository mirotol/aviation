import { bearingDeg, distanceNm, normalize180 } from '../fms/geo';
import {
  activeLegInfo,
  FlightPlanState,
  legData,
  normalizeActiveIndex,
  sequenceActiveWaypoint,
} from '../fms/flightPlan';
import { commandedTargets, createAutopilot, INITIAL_AUTOPILOT, targetsDiffer } from '../autopilot';
import { BezelEvent } from '../core/bezel';
import { NavPoint } from '../../providers/WebSocketContext';

const wp = (ident: string, latitude: number, longitude: number): NavPoint => ({
  ident,
  type: 'small_airport',
  latitude,
  longitude,
});

const EFHK = wp('EFHK', 60.3172, 24.9633);
const NORTH = wp('NORTH', 61.3172, 24.9633); // 60 NM due north
const EAST = wp('EAST', 61.3172, 26.9633);

describe('geo', () => {
  it('measures one degree of latitude as 60 NM', () => {
    expect(distanceNm(EFHK, NORTH)).toBeCloseTo(60, 0);
  });

  it('gives bearings in degrees true', () => {
    expect(bearingDeg(EFHK, NORTH)).toBeCloseTo(0, 5);
    expect(bearingDeg(NORTH, EFHK)).toBeCloseTo(180, 5);
    expect(bearingDeg(NORTH, EAST)).toBeGreaterThan(80);
    expect(bearingDeg(NORTH, EAST)).toBeLessThan(90);
  });

  it('normalizes angle differences across north', () => {
    expect(normalize180(350 - 10)).toBe(-20);
    expect(normalize180(10 - 350)).toBe(20);
  });
});

describe('flight plan navigation', () => {
  const plan: FlightPlanState = { waypoints: [EFHK, NORTH, EAST], activeIndex: 1 };

  it('makes the first leg active by default and keeps a valid index', () => {
    expect(normalizeActiveIndex(0, 3)).toBe(1);
    expect(normalizeActiveIndex(2, 3)).toBe(2);
    expect(normalizeActiveIndex(5, 3)).toBe(1);
    expect(normalizeActiveIndex(1, 1)).toBe(0);
  });

  it('sequences to the next waypoint within 0.5 NM of the active one', () => {
    expect(sequenceActiveWaypoint(plan, { latitude: 61.3, longitude: 24.9633 })).toBe(1);
    expect(sequenceActiveWaypoint(plan, { latitude: 61.315, longitude: 24.9633 })).toBe(2);
  });

  it('does not sequence past the final waypoint', () => {
    const atEnd: FlightPlanState = { ...plan, activeIndex: 2 };
    expect(sequenceActiveWaypoint(atEnd, EAST)).toBe(2);
  });

  it('reports leg DTK, bearing, distance and ETE to the active waypoint', () => {
    const halfway = { latitude: 60.8172, longitude: 24.9633 };
    const leg = activeLegInfo(plan, halfway, 120)!;
    expect(leg.from?.ident).toBe('EFHK');
    expect(leg.to.ident).toBe('NORTH');
    expect(leg.dtk).toBeCloseTo(0, 5);
    expect(leg.distance).toBeCloseTo(30, 0);
    expect(leg.ete!).toBeCloseTo(15 * 60, -1); // 30 NM at 120 kt
  });

  it('has no ETE when not moving and no leg without a plan', () => {
    expect(activeLegInfo(plan, EFHK, 0)!.ete).toBeNull();
    expect(activeLegInfo({ waypoints: null, activeIndex: 0 }, EFHK, 100)).toBeNull();
  });

  it('computes DTK and length for each leg', () => {
    const legs = legData([EFHK, NORTH]);
    expect(legs[0]).toBeNull();
    expect(legs[1]!.dtk).toBeCloseTo(0, 5);
    expect(legs[1]!.distance).toBeCloseTo(60, 0);
  });
});

describe('autopilot', () => {
  const turn = (knob: 'HDG' | 'ALT', ring: 'outer' | 'inner', dir: 'inc' | 'dec'): BezelEvent => ({
    type: 'knobTurn',
    display: 'PFD',
    knob,
    ring,
    dir,
  });

  function setup(heading: number | null = 123.6, hasWaypoint = true) {
    return createAutopilot({ currentHeading: () => heading, hasActiveWaypoint: () => hasWaypoint });
  }

  it('turns the heading bug one degree per click and wraps through north', () => {
    const ap = setup();
    ap.store.set({ selectedHeading: 359 });
    ap.handle(turn('HDG', 'outer', 'inc'));
    expect(ap.store.get().selectedHeading).toBe(0);
    ap.handle(turn('HDG', 'inner', 'dec'));
    expect(ap.store.get().selectedHeading).toBe(359);
  });

  it('syncs the heading bug to the current heading when HDG is pushed', () => {
    const ap = setup(123.6);
    ap.handle({ type: 'knobPush', display: 'MFD', knob: 'HDG' });
    expect(ap.store.get().selectedHeading).toBe(124);
  });

  it('sets altitude in thousands with the large knob and hundreds with the small one', () => {
    const ap = setup();
    ap.handle(turn('ALT', 'outer', 'inc'));
    ap.handle(turn('ALT', 'inner', 'inc'));
    expect(ap.store.get().selectedAltitude).toBe(INITIAL_AUTOPILOT.selectedAltitude + 1100);
    for (let i = 0; i < 10; i++) ap.handle(turn('ALT', 'outer', 'dec'));
    expect(ap.store.get().selectedAltitude).toBe(0);
  });

  it('enters NAV only with an active waypoint, and HDG returns to the heading bug', () => {
    const noPlan = setup(null, false);
    noPlan.handle({ type: 'key', display: 'MFD', key: 'AFCS_NAV' });
    expect(noPlan.store.get().lateralMode).toBe('HDG');

    const ap = setup();
    ap.handle({ type: 'key', display: 'MFD', key: 'AFCS_NAV' });
    expect(ap.store.get().lateralMode).toBe('NAV');
    ap.handle({ type: 'key', display: 'PFD', key: 'AFCS_HDG' });
    expect(ap.store.get().lateralMode).toBe('HDG');
  });

  it('commands the bearing to the active waypoint in NAV and the heading bug in HDG', () => {
    const nav = { ...INITIAL_AUTOPILOT, lateralMode: 'NAV' as const };
    expect(commandedTargets(nav, 75).heading).toBe(75);
    expect(commandedTargets(nav, null).heading).toBe(INITIAL_AUTOPILOT.selectedHeading);
    expect(commandedTargets(INITIAL_AUTOPILOT, 75).heading).toBe(INITIAL_AUTOPILOT.selectedHeading);
  });

  it('ignores heading changes under half a degree when deciding to resend', () => {
    const base = { heading: 359.9, altitude: 3000, airspeed: 110 };
    expect(targetsDiffer(base, { ...base, heading: 0.2 })).toBe(false);
    expect(targetsDiffer(base, { ...base, heading: 1 })).toBe(true);
    expect(targetsDiffer(base, { ...base, altitude: 3100 })).toBe(true);
  });
});
