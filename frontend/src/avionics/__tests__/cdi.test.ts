import { courseGuidance, createCdi, interceptTrack, stepCourse, toCourse } from '../cdi';
import { createAirData } from '../airData';
import { activeLegInfo, FlightPlanState } from '../fms/flightPlan';
import { courseCrossTrackNm, LatLon } from '../fms/geo';
import { InputRouter } from '../core/inputRouter';
import { BezelEvent, Direction } from '../core/bezel';
import { NavPoint } from '../../providers/WebSocketContext';

const wp = (ident: string, latitude: number, longitude: number): NavPoint => ({
  ident,
  type: 'small_airport',
  latitude,
  longitude,
});

const ORIGIN = wp('ORIG', 60, 25);
const NORTH = wp('NORTH', 61, 25); // 60 NM due north
const plan: FlightPlanState = {
  waypoints: [ORIGIN, NORTH],
  activeIndex: 1,
  directTo: null,
  approach: null,
};

const crs = (dir: Direction): BezelEvent => ({
  type: 'knobTurn',
  display: 'PFD',
  knob: 'CRS_BARO',
  ring: 'inner',
  dir,
});
const push: BezelEvent = { type: 'knobPush', display: 'PFD', knob: 'CRS_BARO' };

/** A CDI flying the ORIG → NORTH leg from `position` (default: halfway, 0.5 NM east of it). */
function setup(position: LatLon = { latitude: 60.5, longitude: 25.0167 }, active = true) {
  const cdi = createCdi({ activeLeg: () => (active ? activeLegInfo(plan, position, 100) : null) });
  return cdi;
}

describe('course steps', () => {
  it('steps one degree per click and wraps 360 ↔ 001', () => {
    expect(stepCourse(90, 1)).toBe(91);
    expect(stepCourse(360, 1)).toBe(1);
    expect(stepCourse(1, -1)).toBe(360);
    expect(stepCourse(359, 1)).toBe(360);
  });

  it('rounds bearings onto the 1–360 scale, north being 360', () => {
    expect(toCourse(0.2)).toBe(360);
    expect(toCourse(359.6)).toBe(360);
    expect(toCourse(44.5)).toBe(45);
    expect(toCourse(270)).toBe(270);
  });
});

describe('CRS knob and OBS mode', () => {
  it('ignores the CRS knob while GPS sequences the flight plan', () => {
    const cdi = setup();
    const before = cdi.store.get().selectedCourse;
    expect(cdi.handle(crs('inc'))).toBe(true);
    expect(cdi.store.get().selectedCourse).toBe(before);
  });

  it('enters OBS on the current desired track and turns the course 1° per click', () => {
    const cdi = setup();
    cdi.toggleObs();
    expect(cdi.store.get()).toMatchObject({ obsActive: true, selectedCourse: 360 });

    cdi.handle(crs('inc'));
    expect(cdi.store.get().selectedCourse).toBe(1);
    cdi.handle(crs('dec'));
    cdi.handle(crs('dec'));
    expect(cdi.store.get().selectedCourse).toBe(359);

    cdi.toggleObs();
    expect(cdi.store.get().obsActive).toBe(false);
  });

  it('is not available without an active leg', () => {
    const cdi = setup(undefined, false);
    cdi.toggleObs();
    expect(cdi.store.get().obsActive).toBe(false);
  });

  it('syncs the course to the bearing to the active waypoint when pushed in OBS mode', () => {
    // 10 NM west and 30 NM south of NORTH: the bearing to it is about 018°.
    const position = { latitude: 60.5, longitude: 24.667 };
    const cdi = setup(position);
    cdi.toggleObs();
    for (let i = 0; i < 30; i++) cdi.handle(crs('inc'));
    expect(cdi.handle(push)).toBe(true);

    const bearing = activeLegInfo(plan, position, 100)!.bearing;
    expect(cdi.store.get().selectedCourse).toBe(Math.round(bearing));
    expect(cdi.store.get().selectedCourse).toBe(18);
  });

  it('always takes the push for the course, never for BARO', () => {
    const router = new InputRouter();
    const airData = createAirData();
    const cdi = setup();
    router.push(airData.handle);
    router.push(cdi.handle);
    airData.store.set({ baroInHg: 30.12 });

    // Outside OBS mode the push is consumed but changes nothing you can see.
    expect(router.dispatch(push)).toBe(true);
    expect(airData.store.get().baroInHg).toBe(30.12);

    cdi.toggleObs();
    cdi.handle(crs('inc'));
    router.dispatch(push);
    expect(airData.store.get().baroInHg).toBe(30.12);
    // Synced back from 001 to the bearing to NORTH, just west of north from east of the leg.
    expect(cdi.store.get().selectedCourse).toBe(359);
  });

  it('leaves the large BARO ring to air data', () => {
    const cdi = setup();
    cdi.toggleObs();
    expect(cdi.handle({ ...crs('inc'), ring: 'outer' } as BezelEvent)).toBe(false);
  });
});

describe('course guidance', () => {
  const east = { latitude: 60.5, longitude: 25.0167 }; // about 0.5 NM east of the leg

  it('follows the FMS leg outside OBS mode', () => {
    const leg = activeLegInfo(plan, east, 100)!;
    const g = courseGuidance(leg, { obsActive: false, selectedCourse: 90 }, east);
    expect(g.course).toBeCloseTo(0, 5);
    expect(g.crossTrack).toBeCloseTo(leg.crossTrack, 9);
    expect(g.toFrom).toBe('TO');
  });

  it('measures deviation from the OBS course through the active waypoint', () => {
    const leg = activeLegInfo(plan, east, 100)!;
    // Course 360 through NORTH is the same line as the leg.
    const same = courseGuidance(leg, { obsActive: true, selectedCourse: 360 }, east);
    expect(same.course).toBe(360);
    expect(same.crossTrack).toBeCloseTo(leg.crossTrack, 3);
    expect(same.crossTrack).toBeGreaterThan(0.4);

    // Course 180 through NORTH: the aircraft is now left of the line, flying away (FROM).
    const reverse = courseGuidance(leg, { obsActive: true, selectedCourse: 180 }, east);
    expect(reverse.crossTrack).toBeLessThan(-0.4);
    expect(reverse.toFrom).toBe('FROM');
  });

  it('shows FROM after passing the active waypoint on the course', () => {
    const past = { latitude: 61.2, longitude: 25 };
    const leg = activeLegInfo(plan, past, 100)!;
    expect(courseGuidance(leg, { obsActive: true, selectedCourse: 360 }, past).toFrom).toBe('FROM');
  });

  it('measures cross-track right of course as positive', () => {
    expect(courseCrossTrackNm(NORTH, 90, { latitude: 60.9, longitude: 26 })).toBeGreaterThan(5);
    expect(courseCrossTrackNm(NORTH, 90, { latitude: 61.1, longitude: 26 })).toBeLessThan(-5);
  });
});

describe('OBS intercept heading', () => {
  it('flies the course when on it and turns up to 45° towards the line when off it', () => {
    expect(interceptTrack(90, 0)).toBe(90);
    expect(interceptTrack(90, 0.25)).toBe(75); // right of course: steer left
    expect(interceptTrack(10, 5)).toBe(325);
    expect(interceptTrack(350, -5)).toBe(35);
  });
});
