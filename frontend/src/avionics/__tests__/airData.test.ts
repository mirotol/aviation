import {
  createAirData,
  indicatedAltitude,
  pressureAltitudeFor,
  STANDARD_BARO_INHG,
  turnRateDegPerSec,
} from '../airData';
import { crossTrackNm } from '../fms/geo';
import { BezelEvent } from '../core/bezel';
import { FlightSnapshot } from '../../providers/WebSocketContext';

const snapshot = (timestamp: number, indicated: number): FlightSnapshot => ({
  timestamp,
  attitude: { pitch: 0, roll: 0, heading: 0 },
  altitude: { altitude: 3000, kollsmanPressure: 29.92, verticalSpeed: 0 },
  airSpeed: { indicated, trueAirspeed: indicated },
  groundTrack: { groundSpeed: indicated, track: 0 },
  position: { latitude: 60, longitude: 25 },
  progress: null,
  engine: null,
});

const baroTurn = (dir: 'inc' | 'dec'): BezelEvent => ({
  type: 'knobTurn',
  display: 'PFD',
  knob: 'CRS_BARO',
  ring: 'outer',
  dir,
});

describe('altimeter setting', () => {
  it('reads about 10 ft higher per 0.01 inHg above standard', () => {
    expect(indicatedAltitude(3000, STANDARD_BARO_INHG)).toBe(3000);
    expect(indicatedAltitude(3000, 30.12)).toBeCloseTo(3200, 6);
    expect(pressureAltitudeFor(3200, 30.12)).toBeCloseTo(3000, 6);
  });

  it('steps 0.01 inHg per BARO click; the knob push belongs to the course', () => {
    const airData = createAirData();
    airData.handle(baroTurn('inc'));
    airData.handle(baroTurn('inc'));
    expect(airData.store.get().baroInHg).toBe(29.94);
    expect(airData.handle({ type: 'knobPush', display: 'PFD', knob: 'CRS_BARO' })).toBe(false);
    airData.setStandardBaro(); // PFD Opt > STD Baro
    expect(airData.store.get().baroInHg).toBe(STANDARD_BARO_INHG);
  });

  it('leaves the small CRS ring to other handlers', () => {
    const airData = createAirData();
    expect(airData.handle({ ...baroTurn('inc'), ring: 'inner' } as BezelEvent)).toBe(false);
  });
});

describe('airspeed trend', () => {
  it('follows a steady acceleration', () => {
    const airData = createAirData();
    // +1 kt per second, sampled every 50 ms for 5 s
    for (let i = 0; i <= 100; i++) airData.update(snapshot(i * 50, 100 + i * 0.05));
    expect(airData.store.get().airspeedTrendKtPerSec).toBeCloseTo(1, 1);
  });

  it('starts over after a jump in time such as a seek', () => {
    const airData = createAirData();
    airData.update(snapshot(0, 100));
    airData.update(snapshot(50, 101));
    airData.update(snapshot(60_000, 150));
    expect(airData.store.get().airspeedTrendKtPerSec).toBe(0);
  });
});

describe('turn rate', () => {
  it('is about standard rate (3°/s) at 15-17° of bank around 110 kt', () => {
    const rate = turnRateDegPerSec(17, 110);
    expect(rate).toBeGreaterThan(2.7);
    expect(rate).toBeLessThan(3.3);
  });

  it('is negative in a left turn and zero when stationary', () => {
    expect(turnRateDegPerSec(-20, 110)).toBeLessThan(0);
    expect(turnRateDegPerSec(30, 0)).toBe(0);
  });
});

describe('cross-track distance', () => {
  const from = { latitude: 60, longitude: 25 };
  const to = { latitude: 61, longitude: 25 }; // due north

  it('is positive right of course and negative left of it', () => {
    const right = crossTrackNm(from, to, { latitude: 60.5, longitude: 25.1 });
    const left = crossTrackNm(from, to, { latitude: 60.5, longitude: 24.9 });
    expect(right).toBeGreaterThan(0);
    expect(left).toBeLessThan(0);
    // 0.1° of longitude at 60.5°N is about 3 NM
    expect(right).toBeCloseTo(2.95, 1);
  });

  it('is zero on the course line', () => {
    expect(crossTrackNm(from, to, { latitude: 60.5, longitude: 25 })).toBeCloseTo(0, 6);
  });
});
