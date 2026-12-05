import { OBS_LINE_LENGTH_NM, obsCourseLine } from '../fms/obsCourseLine';
import { activeWaypoint, FlightPlanState } from '../fms/flightPlan';
import {
  bearingDeg,
  courseCrossTrackNm,
  destinationPoint,
  distanceNm,
  LatLon,
  normalize180,
} from '../fms/geo';
import { flightPlanToGeoJSON } from '../../utils/navDataUtils';
import { NavPoint } from '../../providers/WebSocketContext';

const wp = (ident: string, latitude: number, longitude: number): NavPoint => ({
  ident,
  type: 'small_airport',
  latitude,
  longitude,
});

const ORIGIN = wp('ORIG', 60, 25);
const NORTH = wp('NORTH', 61, 25);
const EAST = wp('EAST', 61, 27);
const OBS = (selectedCourse: number) => ({ obsActive: true, selectedCourse });

const angleBetween = (a: number, b: number) => Math.abs(normalize180(a - b));
const last = <T>(xs: T[]) => xs[xs.length - 1];

describe('destinationPoint', () => {
  it('moves along the great circle on a true bearing', () => {
    const north = destinationPoint({ latitude: 60, longitude: 25 }, 0, 60);
    expect(north.latitude).toBeCloseTo(61, 2);
    expect(north.longitude).toBeCloseTo(25, 6);

    const p = destinationPoint(ORIGIN, 135, 80);
    expect(distanceNm(ORIGIN, p)).toBeCloseTo(80, 6);
    expect(bearingDeg(ORIGIN, p)).toBeCloseTo(135, 6);
  });
});

describe('OBS course line', () => {
  it('is drawn only in OBS mode with an active waypoint', () => {
    expect(obsCourseLine({ obsActive: false, selectedCourse: 90 }, NORTH)).toBeNull();
    expect(obsCourseLine(OBS(90), null)).toBeNull();
    expect(obsCourseLine(OBS(90), NORTH)).not.toBeNull();
  });

  it('runs into the waypoint and on past it along the selected course', () => {
    const line = obsCourseLine(OBS(60), NORTH)!;
    const fix: LatLon = { latitude: NORTH.latitude, longitude: NORTH.longitude };

    // The inbound part ends at the waypoint, the outbound part starts there.
    expect(last(line.inbound)).toEqual(fix);
    expect(line.outbound[0]).toEqual(fix);

    // Leaving the waypoint on the course, and arriving on it from the reciprocal side.
    expect(bearingDeg(fix, line.outbound[1])).toBeCloseTo(60, 6);
    expect(bearingDeg(fix, line.inbound[line.inbound.length - 2])).toBeCloseTo(240, 6);

    // Every point is on the course's great circle through the waypoint.
    for (const p of [...line.inbound, ...line.outbound]) {
      expect(Math.abs(courseCrossTrackNm(fix, 60, p))).toBeLessThan(1e-6);
    }

    // 500 NM each way.
    expect(distanceNm(fix, line.inbound[0])).toBeCloseTo(OBS_LINE_LENGTH_NM, 6);
    expect(distanceNm(fix, last(line.outbound))).toBeCloseTo(OBS_LINE_LENGTH_NM, 6);
  });

  it('turns with the CRS knob: north is 360', () => {
    const line = obsCourseLine(OBS(360), EAST)!;
    expect(bearingDeg(EAST, line.outbound[1])).toBeCloseTo(0, 6);
    expect(line.outbound[1].latitude).toBeGreaterThan(EAST.latitude);
    expect(line.inbound[0].latitude).toBeLessThan(EAST.latitude);
  });

  it('adds the magnetic variation at the waypoint to get the true course', () => {
    // 350° magnetic with 12° east variation is 002° true.
    const line = obsCourseLine(OBS(350), NORTH, 12)!;
    expect(angleBetween(bearingDeg(NORTH, line.outbound[1]), 2)).toBeLessThan(1e-6);
    // West variation subtracts.
    const west = obsCourseLine(OBS(10), NORTH, -15)!;
    expect(angleBetween(bearingDeg(NORTH, west.outbound[1]), 355)).toBeLessThan(1e-6);
  });

  it('goes through the waypoint being flown to, a direct-to target included', () => {
    const plan: FlightPlanState = {
      waypoints: [ORIGIN, NORTH, EAST],
      activeIndex: 1,
      approach: null,
      directTo: null,
    };
    expect(activeWaypoint(plan)).toBe(NORTH);
    expect(
      activeWaypoint({ ...plan, directTo: { target: EAST, origin: ORIGIN, onRoute: true } })
    ).toBe(EAST);
    expect(
      activeWaypoint({ waypoints: null, approach: null, activeIndex: 0, directTo: null })
    ).toBeNull();
  });
});

describe('OBS course line on the map', () => {
  const roles = (fc: GeoJSON.FeatureCollection) => fc.features.map((f) => f.properties?.role);
  const position = { latitude: 60.5, longitude: 25 };

  it('replaces the active leg with a magenta inbound and a white outbound line', () => {
    const plan = { activeLegIndex: 1, waypoints: [ORIGIN, NORTH, EAST] };
    expect(roles(flightPlanToGeoJSON(plan, position))).toContain('activeLeg');

    const obsCourse = obsCourseLine(OBS(360), NORTH);
    const fc = flightPlanToGeoJSON({ ...plan, obsCourse }, position);
    expect(roles(fc)).not.toContain('activeLeg');
    expect(roles(fc)).toEqual(expect.arrayContaining(['obsInbound', 'obsOutbound', 'futureLeg']));

    const outbound = fc.features.find((f) => f.properties?.role === 'obsOutbound')!;
    const coords = (outbound.geometry as GeoJSON.LineString).coordinates;
    expect(coords[0]).toEqual([NORTH.longitude, NORTH.latitude]);
  });

  it('replaces a direct-to course line too', () => {
    const directTo = { target: EAST, origin: position, onRoute: false };
    const plan = { activeLegIndex: 1, waypoints: [ORIGIN, NORTH], directTo };
    const obsCourse = obsCourseLine(OBS(90), EAST);
    const fc = flightPlanToGeoJSON({ ...plan, obsCourse }, position);
    expect(roles(fc)).not.toContain('activeLeg');
    expect(roles(fc)).toContain('obsInbound');
  });
});
