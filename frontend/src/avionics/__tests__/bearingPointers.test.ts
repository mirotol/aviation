import {
  BearingNavSignal,
  bearingIndication,
  createBearingPointers,
  formatBearing,
  formatBearingDistance,
  nextBearingSource,
} from '../bearingPointers';
import { activeLegInfo, FlightPlanState } from '../fms/flightPlan';
import { distanceNm } from '../fms/geo';
import { NavPoint } from '../../providers/WebSocketContext';

const point = (ident: string, latitude: number, longitude: number, type = 'VOR'): NavPoint => ({
  ident,
  type,
  latitude,
  longitude,
});

const HERE = { latitude: 60, longitude: 25 };
const VOR_NORTH = point('NTH', 61, 25); // 60 NM due north
const VOR_EAST = point('EST', 60, 26); // about 30 NM east
const AIRPORT = point('EFSO', 59, 25, 'small_airport'); // 60 NM due south

const signals = (
  station1: NavPoint | null,
  station2: NavPoint | null,
  frequency2 = 114_200
): [BearingNavSignal, BearingNavSignal] => [
  { frequency: 113_700, station: station1 },
  { frequency: frequency2, station: station2 },
];

describe('Bearing softkeys', () => {
  it('cycle off → NAV1 → NAV2 → GPS → off (no ADF on the 172S)', () => {
    expect(nextBearingSource(null)).toBe('NAV1');
    expect(nextBearingSource('NAV1')).toBe('NAV2');
    expect(nextBearingSource('NAV2')).toBe('GPS');
    expect(nextBearingSource('GPS')).toBeNull();
  });

  it('cycle each pointer on its own, both starting off', () => {
    const pointers = createBearingPointers();
    expect(pointers.store.get().sources).toEqual([null, null]);
    pointers.cycle(0);
    expect(pointers.store.get().sources).toEqual(['NAV1', null]);
    pointers.cycle(1);
    pointers.cycle(1);
    pointers.cycle(1);
    expect(pointers.store.get().sources).toEqual(['NAV1', 'GPS']);
    pointers.cycle(1);
    expect(pointers.store.get().sources).toEqual(['NAV1', null]);
  });
});

describe('bearingIndication', () => {
  it('is null while the pointer is off', () => {
    expect(bearingIndication(null, HERE, null, signals(VOR_NORTH, null))).toBeNull();
  });

  it('points a NAV source at the station its radio receives, with GPS distance', () => {
    const nav1 = bearingIndication('NAV1', HERE, null, signals(VOR_NORTH, VOR_EAST));
    expect(nav1).toMatchObject({ source: 'NAV1', ident: 'NTH' });
    expect(nav1?.bearing).toBeCloseTo(0, 5);
    expect(nav1?.distance).toBeCloseTo(60, 0);

    const nav2 = bearingIndication('NAV2', HERE, null, signals(VOR_NORTH, VOR_EAST));
    expect(nav2).toMatchObject({ source: 'NAV2', ident: 'EST' });
    expect(nav2?.bearing).toBeGreaterThan(89);
    expect(nav2?.bearing).toBeLessThan(91);
    expect(nav2?.distance).toBeCloseTo(distanceNm(HERE, VOR_EAST), 5);
  });

  it('removes the pointer and shows the frequency with no station received', () => {
    expect(bearingIndication('NAV1', HERE, null, signals(null, null))).toEqual({
      source: 'NAV1',
      bearing: null,
      distance: null,
      ident: '113.70',
    });
  });

  it('removes the pointer on an ILS frequency', () => {
    expect(bearingIndication('NAV2', HERE, null, signals(null, null, 110_300))).toEqual({
      source: 'NAV2',
      bearing: null,
      distance: null,
      ident: 'ILS',
    });
  });

  it('points GPS at the active waypoint, and shows dashes without one', () => {
    const plan: FlightPlanState = {
      waypoints: [AIRPORT],
      activeIndex: 0,
      directTo: null,
      approach: null,
    };
    const leg = activeLegInfo(plan, HERE, 100);
    const gps = bearingIndication('GPS', HERE, leg, signals(null, null));
    expect(gps).toMatchObject({ source: 'GPS', ident: 'EFSO' });
    expect(gps?.bearing).toBeCloseTo(180, 5);
    expect(gps?.distance).toBeCloseTo(60, 0);

    expect(bearingIndication('GPS', HERE, null, signals(VOR_NORTH, null))).toEqual({
      source: 'GPS',
      bearing: null,
      distance: null,
      ident: null,
    });
  });
});

describe('window formatting', () => {
  it('shows distance with one decimal below 100 NM, and dashes without one', () => {
    expect(formatBearingDistance(43.27)).toBe('43.3');
    expect(formatBearingDistance(99.94)).toBe('99.9');
    expect(formatBearingDistance(99.96)).toBe('100');
    expect(formatBearingDistance(123.4)).toBe('123');
    expect(formatBearingDistance(null)).toBe('--.-');
  });

  it('shows the bearing on the 001–360 scale, and dashes without one', () => {
    expect(formatBearing(254.2)).toBe('254');
    expect(formatBearing(5)).toBe('005');
    expect(formatBearing(0.2)).toBe('360');
    expect(formatBearing(null)).toBe('---');
  });
});
