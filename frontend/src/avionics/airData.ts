import { createStore } from './core/store';
import { BezelEvent, isKnobPush, isKnobTurn } from './core/bezel';
import { FlightSnapshot } from '../providers/WebSocketContext';

/**
 * Air data derived for the PFD: the pilot's altimeter setting, indicated altitude, and the trends
 * the tapes show (where airspeed and altitude will be in six seconds).
 */

export const STANDARD_BARO_INHG = 29.92;
const BARO_STEP_INHG = 0.01;
const MIN_BARO_INHG = 27.5;
const MAX_BARO_INHG = 31.5;

/** Trend vectors show the value six seconds ahead (G1000 Pilot's Guide). */
export const TREND_SECONDS = 6;
/** Low-pass filter time constant for the airspeed trend, seconds. */
const TREND_SMOOTHING_S = 1;

const G = 9.80665;
const KT_TO_MS = 0.514444;

/**
 * Indicated altitude for an altimeter setting. The backend reports altitude for standard
 * pressure (29.92 inHg); each 0.01 inHg changes the reading by about 10 ft.
 */
export const indicatedAltitude = (pressureAltitudeFt: number, baroInHg: number) =>
  pressureAltitudeFt + (baroInHg - STANDARD_BARO_INHG) * 1000;

/** The pressure altitude to fly so that the altimeter reads `indicatedFt`. */
export const pressureAltitudeFor = (indicatedFt: number, baroInHg: number) =>
  indicatedFt - (baroInHg - STANDARD_BARO_INHG) * 1000;

/** Rate of turn in degrees per second for a coordinated turn at this bank and true airspeed. */
export function turnRateDegPerSec(rollDeg: number, trueAirspeedKt: number): number {
  if (trueAirspeedKt < 1) return 0;
  return (
    (((G * Math.tan((rollDeg * Math.PI) / 180)) / (trueAirspeedKt * KT_TO_MS)) * 180) / Math.PI
  );
}

export interface AirDataState {
  baroInHg: number;
  /** Smoothed indicated airspeed rate of change, knots per second. */
  airspeedTrendKtPerSec: number;
  lastSample: { timestamp: number; indicated: number } | null;
}

export function createAirData() {
  const store = createStore<AirDataState>({
    baroInHg: STANDARD_BARO_INHG,
    airspeedTrendKtPerSec: 0,
    lastSample: null,
  });

  /** Updates the airspeed trend from a new snapshot (uses simulation time, so it scales with speed). */
  const update = (snapshot: FlightSnapshot) => {
    const { lastSample, airspeedTrendKtPerSec } = store.get();
    const sample = { timestamp: snapshot.timestamp, indicated: snapshot.airSpeed.indicated };
    const dt = lastSample ? (sample.timestamp - lastSample.timestamp) / 1000 : 0;
    if (!lastSample || dt <= 0 || dt > 5) {
      // First sample, pause, seek or a jump in time: start over.
      store.set({ lastSample: sample, airspeedTrendKtPerSec: 0 });
      return;
    }
    const rate = (sample.indicated - lastSample.indicated) / dt;
    const alpha = Math.min(1, dt / TREND_SMOOTHING_S);
    store.set({
      lastSample: sample,
      airspeedTrendKtPerSec: airspeedTrendKtPerSec + alpha * (rate - airspeedTrendKtPerSec),
    });
  };

  /** Sets the altimeter to standard pressure (BARO knob push, PFD Opt > STD Baro softkey). */
  const setStandardBaro = () => store.set({ baroInHg: STANDARD_BARO_INHG });

  /**
   * BARO knob (large ring of CRS/BARO): 0.01 inHg per click; push for standard pressure. The CDI
   * handles the small ring, and the push while GPS OBS mode is on (see cdi.ts).
   */
  const handle = (e: BezelEvent): boolean => {
    if (isKnobTurn(e, 'CRS_BARO', 'outer')) {
      const step = e.dir === 'inc' ? BARO_STEP_INHG : -BARO_STEP_INHG;
      store.set((s) => ({
        baroInHg:
          Math.round(Math.min(Math.max(s.baroInHg + step, MIN_BARO_INHG), MAX_BARO_INHG) * 100) /
          100,
      }));
      return true;
    }
    if (isKnobPush(e, 'CRS_BARO')) {
      setStandardBaro();
      return true;
    }
    return false;
  };

  return { store, update, handle, setStandardBaro };
}

export type AirData = ReturnType<typeof createAirData>;
