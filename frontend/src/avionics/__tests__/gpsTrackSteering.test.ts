import {
  CourseGuidance,
  createDriftFilter,
  DRIFT_TIME_CONSTANT_S,
  gpsSteeringHeading,
  headingForTrack,
  interceptTrack,
  measuredDrift,
} from '../cdi';
import { flightDirectorCommand, INITIAL_AUTOPILOT, AircraftState } from '../autopilot';
import { ActiveLegInfo } from '../fms/flightPlan';
import { normalize180, normalize360 } from '../fms/geo';

const toRad = (deg: number) => (deg * Math.PI) / 180;
const toDeg = (rad: number) => (rad * 180) / Math.PI;

/** A leg due north (course 360) with the aircraft `crossTrack` NM right of it. */
function northLeg(crossTrack: number, bearing = 0): [ActiveLegInfo, CourseGuidance] {
  const to = { ident: 'NORTH', type: 'small_airport', latitude: 61, longitude: 25 };
  const leg: ActiveLegInfo = {
    from: null,
    direct: false,
    to,
    dtk: 360,
    bearing,
    distance: 30,
    ete: null,
    crossTrack,
  };
  return [leg, { course: 360, crossTrack, toFrom: 'TO' }];
}

describe('drift angle', () => {
  it('is heading minus track, across 360/000', () => {
    expect(measuredDrift(90, 90, 110)).toBe(0);
    expect(measuredDrift(80, 90, 110)).toBe(-10); // wind from the left pushes the track right
    expect(measuredDrift(355, 5, 110)).toBe(-10);
    expect(measuredDrift(5, 355, 110)).toBe(10);
    expect(measuredDrift(0, 350, 110)).toBe(10);
  });

  it('is clamped and ignored when too slow for the track to mean anything', () => {
    expect(measuredDrift(50, 0, 110)).toBe(30);
    expect(measuredDrift(300, 0, 110)).toBe(-30);
    expect(measuredDrift(80, 90, 12)).toBe(0);
    expect(measuredDrift(80, 90, NaN)).toBe(0);
  });

  it('turns a desired track into a heading, across 360/000', () => {
    expect(headingForTrack(90, 0)).toBe(90);
    expect(headingForTrack(355, 10)).toBe(5);
    expect(headingForTrack(5, -10)).toBe(355);
    expect(headingForTrack(350, 10)).toBe(0);
  });
});

describe('drift filter', () => {
  const sample = (timestamp: number, roll = 0) => ({
    heading: 350,
    track: 0, // crabbed 10° left of the track: a drift of -10°
    groundSpeed: 110,
    roll,
    timestamp,
  });

  it('starts at no drift and settles on the measured drift', () => {
    const f = createDriftFilter();
    expect(f.get()).toBe(0);
    f.update(sample(0));
    expect(f.get()).toBe(0); // no elapsed time yet
    // One time constant in 20 Hz steps.
    for (let t = 50; t <= DRIFT_TIME_CONSTANT_S * 1000; t += 50) f.update(sample(t));
    expect(f.get()).toBeCloseTo(-10 * (1 - Math.exp(-1)), 5);
    for (let t = 3050; t <= 30_000; t += 50) f.update(sample(t));
    expect(f.get()).toBeCloseTo(-10, 3);
  });

  it('holds its estimate while banked', () => {
    const f = createDriftFilter();
    for (let t = 0; t <= 30_000; t += 50) f.update(sample(t));
    const held = f.get();
    for (let t = 30_050; t <= 40_000; t += 50) f.update({ ...sample(t, 20), track: 40 });
    expect(f.get()).toBe(held);
  });

  it("doesn't jump on a gap in the telemetry, and resets to no drift", () => {
    const f = createDriftFilter();
    f.update(sample(0));
    f.update(sample(600_000)); // ten minutes paused: treated as one second
    expect(f.get()).toBeCloseTo(-10 * (1 - Math.exp(-1 / DRIFT_TIME_CONSTANT_S)), 5);
    f.reset();
    expect(f.get()).toBe(0);
  });
});

describe('GPS steering heading', () => {
  it('is the still-air track with no drift', () => {
    const [leg, guidance] = northLeg(0.25, 12);
    expect(gpsSteeringHeading(leg, guidance, true, 0)).toBe(interceptTrack(360, 0.25));
    expect(gpsSteeringHeading(leg, guidance, false, 0)).toBe(12);
  });

  it('crabs into the wind', () => {
    const [leg, guidance] = northLeg(0, 5);
    expect(gpsSteeringHeading(leg, guidance, true, -10)).toBe(350);
    expect(gpsSteeringHeading(leg, guidance, false, -10)).toBe(355);
    expect(gpsSteeringHeading(leg, guidance, false, 10)).toBe(15);
  });
});

// --- Closed loop: a 172 flying an OBS course through a crosswind -------------------------------

const TAS_KT = 110;
const DT_S = 0.1;
/** Same turn law as the aircraft and the flight director: 1.5° of bank per degree, 22° max. */
const bankFor = (headingError: number) => Math.max(-22, Math.min(22, headingError * 1.5));

/**
 * Flies a course of 360 for `seconds`, starting `startXtk` NM right of it on a heading of 360,
 * in a wind from `windFrom` at `windKt`. The steering is GPS mode's; `correctDrift: false` is the
 * old steering that treated the intercept track as a heading.
 */
function fly(opts: {
  windFrom: number;
  windKt: number;
  startXtk: number;
  seconds: number;
  correctDrift: boolean;
}) {
  const drift = createDriftFilter();
  // Wind blows towards windFrom + 180.
  const windEast = -opts.windKt * Math.sin(toRad(opts.windFrom));
  const windNorth = -opts.windKt * Math.cos(toRad(opts.windFrom));
  let xtk = opts.startXtk; // NM east of the course line = right of a northbound course
  let heading = 0;
  let track = 0;
  let maxXtkLastMinute = 0;

  for (let t = 0; t < opts.seconds; t += DT_S) {
    const east = TAS_KT * Math.sin(toRad(heading)) + windEast;
    const north = TAS_KT * Math.cos(toRad(heading)) + windNorth;
    track = normalize360(toDeg(Math.atan2(east, north)));

    const [leg, guidance] = northLeg(xtk);
    const command = gpsSteeringHeading(leg, guidance, true, opts.correctDrift ? drift.get() : 0);
    const bank = bankFor(normalize180(command - heading));
    drift.update({
      heading,
      track,
      groundSpeed: Math.hypot(east, north),
      roll: bank,
      timestamp: t * 1000,
    });

    heading = normalize360(heading + ((1091 * Math.tan(toRad(bank))) / TAS_KT) * DT_S);
    xtk += (east * DT_S) / 3600;
    if (t > opts.seconds - 60) maxXtkLastMinute = Math.max(maxXtkLastMinute, Math.abs(xtk));
  }
  return { xtk, maxXtkLastMinute, heading, track, drift: drift.get() };
}

describe('GPS mode in a crosswind', () => {
  it('holds the course over the ground with a 20 kt crosswind', () => {
    for (const windFrom of [270, 90]) {
      const r = fly({ windFrom, windKt: 20, startXtk: 1, seconds: 900, correctDrift: true });
      expect(r.maxXtkLastMinute).toBeLessThan(0.02);
      expect(Math.abs(normalize180(r.track))).toBeLessThan(0.5);
      // Crabbed into the wind by about asin(20/110) ≈ 10.5°.
      const crab = toDeg(Math.asin(20 / TAS_KT));
      expect(normalize180(r.heading)).toBeCloseTo(windFrom === 270 ? -crab : crab, 0);
    }
  });

  it('used to settle off course when it steered the track as a heading', () => {
    const old = fly({ windFrom: 270, windKt: 20, startXtk: 1, seconds: 900, correctDrift: false });
    // Standing offset: 60°/NM × xtk = the 10.5° crab, so about 0.175 NM downwind.
    expect(old.xtk).toBeGreaterThan(0.15);
    expect(old.xtk).toBeLessThan(0.2);
  });

  it('flies exactly as before in still air', () => {
    const calm = fly({ windFrom: 0, windKt: 0, startXtk: 1, seconds: 300, correctDrift: true });
    const before = fly({ windFrom: 0, windKt: 0, startXtk: 1, seconds: 300, correctDrift: false });
    expect(calm).toEqual(before);
    expect(calm.drift).toBeCloseTo(0, 10);
  });
});

describe('flight director in a crosswind', () => {
  const fd = { ...INITIAL_AUTOPILOT, fdActive: true, lateralMode: 'GPS' as const };
  // On course, crabbed 10° left into a wind from the left; the track is 360.
  const crabbed: AircraftState = {
    altitude: 3000,
    verticalSpeed: 0,
    airspeed: 105,
    trueAirspeed: 110,
    pitch: 3,
    roll: 0,
    heading: 350,
  };

  it('keeps the wings level while the crab holds the course', () => {
    const [leg, guidance] = northLeg(0);
    const heading = gpsSteeringHeading(leg, guidance, true, measuredDrift(350, 0, 105));
    expect(flightDirectorCommand(fd, crabbed, heading)!.roll).toBeCloseTo(0, 5);
  });

  it('used to command a turn out of the crab', () => {
    const [leg, guidance] = northLeg(0);
    const heading = gpsSteeringHeading(leg, guidance, true, 0);
    expect(flightDirectorCommand(fd, crabbed, heading)!.roll).toBeCloseTo(15, 5);
  });
});
