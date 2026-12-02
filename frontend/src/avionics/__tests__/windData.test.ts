import {
  ACCUMULATE_MS,
  createWindData,
  MIN_TAS_KT,
  solveWind,
  WindInputs,
  windReadout,
} from '../windData';
import { FlightSnapshot } from '../../providers/WebSocketContext';

const snapshot = (timestamp: number, i: WindInputs): FlightSnapshot => ({
  timestamp,
  attitude: { pitch: 0, roll: 0, heading: i.heading },
  altitude: { altitude: 3000, kollsmanPressure: 29.92, verticalSpeed: 0 },
  airSpeed: { indicated: i.trueAirspeed, trueAirspeed: i.trueAirspeed },
  groundTrack: { groundSpeed: i.groundSpeed, track: i.track },
  position: { latitude: 60, longitude: 25 },
  progress: null,
  engine: null,
});

/** Feeds `seconds` of 20 Hz samples starting at `from` ms; returns the next timestamp. */
const fly = (
  wind: ReturnType<typeof createWindData>,
  inputs: WindInputs,
  seconds: number,
  from = 0
) => {
  let t = from;
  for (; t < from + seconds * 1000; t += 50) wind.update(snapshot(t, inputs));
  return t;
};

describe('wind triangle', () => {
  it('calm air gives no wind', () => {
    const w = solveWind({ heading: 90, trueAirspeed: 110, track: 90, groundSpeed: 110 });
    expect(w.speed).toBeCloseTo(0, 9);
    expect(w.headwind).toBeCloseTo(0, 9);
    expect(w.crosswind).toBeCloseTo(0, 9);
  });

  it('a pure headwind slows the aircraft and blows from the nose', () => {
    const w = solveWind({ heading: 90, trueAirspeed: 110, track: 90, groundSpeed: 90 });
    expect(w.direction).toBeCloseTo(90, 6);
    expect(w.speed).toBeCloseTo(20, 6);
    expect(w.headwind).toBeCloseTo(20, 6);
    expect(w.crosswind).toBeCloseTo(0, 6);
  });

  it('a pure tailwind speeds the aircraft and blows from behind', () => {
    const w = solveWind({ heading: 90, trueAirspeed: 110, track: 90, groundSpeed: 125 });
    expect(w.direction).toBeCloseTo(270, 6);
    expect(w.speed).toBeCloseTo(15, 6);
    expect(w.headwind).toBeCloseTo(-15, 6);
    expect(w.crosswind).toBeCloseTo(0, 6);
  });

  it('a 90° crosswind from the right drifts the track left', () => {
    // Heading north at 100 kt in a 20 kt wind from 090: the ground vector is (100 N, 20 W).
    const gs = Math.hypot(100, 20);
    const track = 360 - (Math.atan2(20, 100) * 180) / Math.PI;
    const w = solveWind({ heading: 0, trueAirspeed: 100, track, groundSpeed: gs });
    expect(w.direction).toBeCloseTo(90, 6);
    expect(w.speed).toBeCloseTo(20, 6);
    expect(w.headwind).toBeCloseTo(0, 6);
    expect(w.crosswind).toBeCloseTo(20, 6);
    expect(w.relativeDirection).toBeCloseTo(90, 6);
  });

  it('a crosswind from the left is negative', () => {
    // Heading south in a 20 kt wind from 090 (the aircraft's left): it drifts west.
    const w = solveWind({ heading: 180, trueAirspeed: 100, track: 191.31, groundSpeed: 101.98 });
    expect(w.direction).toBeCloseTo(90, 1);
    expect(w.crosswind).toBeCloseTo(-20, 1);
  });

  it('wraps around north: wind from 350 or 010 on a 005 heading', () => {
    const from350 = solveWind({ heading: 5, trueAirspeed: 100, track: 5, groundSpeed: 100 });
    expect(from350.direction).toBe(0); // calm keeps north, not a stray angle

    // A 20 kt wind from 350, heading 005: build the ground vector from the triangle.
    const ground = (hdg: number, tas: number, fromDeg: number, ws: number) => {
      const r = Math.PI / 180;
      const n = tas * Math.cos(hdg * r) - ws * Math.cos(fromDeg * r);
      const e = tas * Math.sin(hdg * r) - ws * Math.sin(fromDeg * r);
      return {
        groundSpeed: Math.hypot(n, e),
        track: (((Math.atan2(e, n) / r) % 360) + 360) % 360,
      };
    };
    const w350 = solveWind({ heading: 5, trueAirspeed: 100, ...ground(5, 100, 350, 20) });
    expect(w350.direction).toBeCloseTo(350, 6);
    expect(w350.relativeDirection).toBeCloseTo(345, 6);
    expect(w350.crosswind).toBeLessThan(0); // from the left of the nose

    const w010 = solveWind({ heading: 355, trueAirspeed: 100, ...ground(355, 100, 10, 20) });
    expect(w010.direction).toBeCloseTo(10, 6);
    expect(w010.relativeDirection).toBeCloseTo(15, 6);
    expect(w010.crosswind).toBeGreaterThan(0);
  });
});

describe('wind readout', () => {
  it('shows a north wind as 360° and rounds to whole knots', () => {
    const r = windReadout({
      direction: 359.7,
      speed: 27.6,
      relativeDirection: 0,
      headwind: 27.4,
      crosswind: -6.6,
    });
    expect(r.directionText).toBe('360°');
    expect(r.speed).toBe(28);
    expect(r.calm).toBe(false);
    expect(r.headwind).toBe(27);
    expect(r.headwindArrow).toBe('HEAD');
    expect(r.crosswind).toBe(7);
    expect(r.crosswindArrow).toBe('RIGHT'); // from the left, blowing right
    expect(r.arrowRotation).toBe(180); // a headwind's arrow points down
  });

  it('pads the direction and drops arrows for zero components', () => {
    const r = windReadout({
      direction: 74,
      speed: 28,
      relativeDirection: 180,
      headwind: -0.2,
      crosswind: 0.3,
    });
    expect(r.directionText).toBe('074°');
    expect(r.headwindArrow).toBeNull();
    expect(r.crosswindArrow).toBeNull();
    expect(r.arrowRotation).toBe(0);
  });

  it('marks a wind that rounds to 0 kt as calm', () => {
    const r = windReadout({
      direction: 123,
      speed: 0.4,
      relativeDirection: 83,
      headwind: 0.05,
      crosswind: 0.4,
    });
    expect(r.calm).toBe(true);
    expect(r.speed).toBe(0);
  });
});

describe('wind tracker', () => {
  const headwind20: WindInputs = { heading: 90, trueAirspeed: 110, track: 90, groundSpeed: 90 };

  it('reports no data until the inputs have been valid long enough', () => {
    const wind = createWindData();
    fly(wind, headwind20, ACCUMULATE_MS / 1000 - 0.5);
    expect(wind.store.get().wind).toBeNull();
    fly(wind, headwind20, 1, ACCUMULATE_MS - 500);
    expect(wind.store.get().wind?.headwind).toBeCloseTo(20, 6);
  });

  it('reports no data below the minimum true airspeed', () => {
    const wind = createWindData();
    const t = fly(wind, headwind20, 5);
    expect(wind.store.get().wind).not.toBeNull();
    fly(wind, { ...headwind20, trueAirspeed: MIN_TAS_KT - 1, groundSpeed: 9 }, 1, t);
    expect(wind.store.get().wind).toBeNull();
  });

  it('smooths a sudden change instead of jumping', () => {
    const wind = createWindData();
    const t = fly(wind, headwind20, 5);
    fly(wind, { ...headwind20, groundSpeed: 130 }, 0.5, t); // now a 20 kt tailwind
    const headwind = wind.store.get().wind!.headwind;
    expect(headwind).toBeLessThan(20);
    expect(headwind).toBeGreaterThan(-20);
    fly(wind, { ...headwind20, groundSpeed: 130 }, 30, t + 500);
    expect(wind.store.get().wind!.headwind).toBeCloseTo(-20, 1);
  });

  it('restarts after a jump in time, like a seek in a recording', () => {
    const wind = createWindData();
    fly(wind, headwind20, 5);
    wind.update(snapshot(60_000, headwind20));
    expect(wind.store.get().wind).toBeNull();
  });
});
