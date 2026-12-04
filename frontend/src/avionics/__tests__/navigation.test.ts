import { bearingDeg, distanceNm, normalize180 } from '../fms/geo';
import {
  activeLegInfo,
  FlightPlanState,
  legData,
  normalizeActiveIndex,
  sequenceActiveWaypoint,
} from '../fms/flightPlan';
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
  const plan: FlightPlanState = {
    waypoints: [EFHK, NORTH, EAST],
    activeIndex: 1,
    directTo: null,
    approach: null,
  };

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

  it('keeps guiding along the final course past the final waypoint', () => {
    // Past NORTH on the extended EFHK → NORTH line: GPS keeps tracking the course (as the
    // Working Title NXi suspends on the last leg), so the leg still gives DTK 360 and no
    // cross-track error even though the waypoint is now behind.
    const lastLeg: FlightPlanState = {
      waypoints: [EFHK, NORTH],
      activeIndex: 1,
      directTo: null,
      approach: null,
    };
    const beyond = { latitude: 61.5172, longitude: 24.9633 };
    expect(sequenceActiveWaypoint(lastLeg, beyond)).toBe(1);
    const leg = activeLegInfo(lastLeg, beyond, 120)!;
    expect(leg.dtk).toBeCloseTo(0, 5);
    expect(leg.crossTrack).toBeCloseTo(0, 3);
    expect(Math.abs(normalize180(leg.bearing))).toBeCloseTo(180, 0);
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
    expect(
      activeLegInfo({ waypoints: null, activeIndex: 0, directTo: null, approach: null }, EFHK, 100)
    ).toBeNull();
  });

  it('computes DTK and length for each leg', () => {
    const legs = legData([EFHK, NORTH]);
    expect(legs[0]).toBeNull();
    expect(legs[1]!.dtk).toBeCloseTo(0, 5);
    expect(legs[1]!.distance).toBeCloseTo(60, 0);
  });
});
