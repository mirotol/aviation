import { createStore } from './core/store';
import { FlightSnapshot } from '../providers/WebSocketContext';

/**
 * The PFD wind data, computed the way the real unit does it: from air data (true airspeed), AHRS
 * heading and GPS ground speed and track. It never reads the aircraft's true wind, so it also
 * works for recorded flights.
 *
 * The display is described in the NXi Pilot's Guide (190-02177-00), section 2.2 "Wind Data" and
 * Figure 2-29; the softkeys are in Table 1-3 (PFD Opt > Wind). The guide doesn't say when the data
 * is invalid. The thresholds below follow the Working Title G1000 NXi (garminsdk
 * `DefaultWindDataProvider`): no data below 30 kt TAS, valid only after 3 s of good input, and
 * smoothed with a 3 s half-life.
 */

/** The PFD Opt > Wind options (Table 1-3). */
export type WindOption = 'OFF' | 'OPTION_1' | 'OPTION_2' | 'OPTION_3';

/** Below this true airspeed there is no wind data (Working Title NXi). */
export const MIN_TAS_KT = 30;
/** Input must be valid this long before the wind is shown (Working Title NXi). */
export const ACCUMULATE_MS = 3000;
/** Exponential smoothing time constant: a 3 s half-life (Working Title NXi). */
export const SMOOTHING_TAU_MS = 3000 / Math.LN2;
/** A gap in the data longer than this (a seek, a provider switch) restarts the computation. */
const MAX_GAP_MS = 5000;

/** Velocity of the air mass over the ground (the way the wind blows), knots. */
export interface WindVector {
  north: number;
  east: number;
}

export interface Wind {
  /** Direction the wind blows FROM, degrees true, 0–360. */
  direction: number;
  /** Knots. */
  speed: number;
  /** Direction the wind blows from relative to the nose, degrees clockwise, 0–360. */
  relativeDirection: number;
  /** Knots along the heading: positive is a headwind, negative a tailwind. */
  headwind: number;
  /** Knots across the heading: positive is from the right, negative from the left. */
  crosswind: number;
}

/** Air data, heading and GPS inputs for one wind solution. Knots and degrees true. */
export interface WindInputs {
  heading: number;
  trueAirspeed: number;
  track: number;
  groundSpeed: number;
}

const RAD = Math.PI / 180;
const normalize = (deg: number) => ((deg % 360) + 360) % 360;

/** The wind triangle: ground velocity minus air velocity. */
export function windVector({ heading, trueAirspeed, track, groundSpeed }: WindInputs): WindVector {
  return {
    north: groundSpeed * Math.cos(track * RAD) - trueAirspeed * Math.cos(heading * RAD),
    east: groundSpeed * Math.sin(track * RAD) - trueAirspeed * Math.sin(heading * RAD),
  };
}

/**
 * Direction, speed and components of a wind vector relative to the heading. A calm wind keeps
 * `calmDirection` (by default north) rather than an arbitrary angle.
 */
export function windRelativeTo(vector: WindVector, heading: number, calmDirection = 0): Wind {
  const speed = Math.hypot(vector.north, vector.east);
  // The wind blows toward the vector, so it comes from the opposite direction.
  const direction =
    speed < 1e-6
      ? normalize(calmDirection)
      : normalize(Math.atan2(-vector.east, -vector.north) / RAD);
  const relativeDirection = normalize(direction - heading);
  return {
    direction,
    speed,
    relativeDirection,
    headwind: speed * Math.cos(relativeDirection * RAD),
    crosswind: speed * Math.sin(relativeDirection * RAD),
  };
}

/** Wind from one set of inputs, without smoothing. */
export const solveWind = (inputs: WindInputs): Wind =>
  windRelativeTo(windVector(inputs), inputs.heading);

/** Whether the inputs can give a wind solution. */
export function hasWindData(inputs: WindInputs): boolean {
  const finite = Object.values(inputs).every(Number.isFinite);
  return finite && inputs.trueAirspeed >= MIN_TAS_KT;
}

export const windInputs = (snapshot: FlightSnapshot): WindInputs => ({
  heading: snapshot.attitude.heading,
  trueAirspeed: snapshot.airSpeed.trueAirspeed,
  track: snapshot.groundTrack.track,
  groundSpeed: snapshot.groundTrack.groundSpeed,
});

/** What the selected wind option draws, rounded to whole knots and degrees. */
export interface WindReadout {
  /** Whole knots. */
  speed: number;
  /** The speed rounds to zero: there is no direction to point the Option 2/3 arrow at. */
  calm: boolean;
  /** Direction FROM as the G1000 shows it, `001°`–`360°`. */
  directionText: string;
  /** Rotation of the Option 2/3 arrow, degrees clockwise from straight up: the way the wind blows relative to the nose. */
  arrowRotation: number;
  /** Option 1: the headwind/tailwind component in whole knots, and its arrow (null at zero). */
  headwind: number;
  headwindArrow: 'HEAD' | 'TAIL' | null;
  /** Option 1: the crosswind component in whole knots, and the way its arrow points (null at zero). */
  crosswind: number;
  crosswindArrow: 'LEFT' | 'RIGHT' | null;
}

export function windReadout(wind: Wind): WindReadout {
  const headwind = Math.round(wind.headwind);
  const crosswind = Math.round(wind.crosswind);
  const direction = Math.round(wind.direction) % 360;
  return {
    speed: Math.round(wind.speed),
    calm: Math.round(wind.speed) === 0,
    directionText: `${String(direction === 0 ? 360 : direction).padStart(3, '0')}°`,
    arrowRotation: normalize(wind.relativeDirection + 180),
    headwind: Math.abs(headwind),
    // A headwind blows toward the tail, so its arrow points down.
    headwindArrow: headwind > 0 ? 'HEAD' : headwind < 0 ? 'TAIL' : null,
    crosswind: Math.abs(crosswind),
    // Wind from the right blows toward the left.
    crosswindArrow: crosswind > 0 ? 'LEFT' : crosswind < 0 ? 'RIGHT' : null,
  };
}

interface WindDataState {
  /** The smoothed wind, or null for NO WIND DATA. */
  wind: Wind | null;
}

/**
 * Tracks the wind from the telemetry: smooths the wind vector (so direction wrap-around needs no
 * special handling) and reports no data until the inputs have been valid for `ACCUMULATE_MS`.
 */
export function createWindData() {
  const store = createStore<WindDataState>({ wind: null });
  let smoothed: WindVector | null = null;
  let validSince: number | null = null;
  let lastTimestamp: number | null = null;

  const reset = () => {
    smoothed = null;
    validSince = null;
    lastTimestamp = null;
    if (store.get().wind !== null) store.set({ wind: null });
  };

  const update = (snapshot: FlightSnapshot) => {
    const t = snapshot.timestamp;
    const dt = lastTimestamp === null ? 0 : t - lastTimestamp;
    if (lastTimestamp !== null && dt === 0) return; // the same sample again (paused)
    if (dt < 0 || dt > MAX_GAP_MS) reset();
    lastTimestamp = t;

    const inputs = windInputs(snapshot);
    if (!hasWindData(inputs)) {
      smoothed = null;
      validSince = null;
      if (store.get().wind !== null) store.set({ wind: null });
      return;
    }

    const raw = windVector(inputs);
    if (smoothed === null) {
      smoothed = raw;
      validSince = t;
    } else {
      // Invalid input clears `smoothed`, so dt is the time since the last valid sample.
      const alpha = 1 - Math.exp(-dt / SMOOTHING_TAU_MS);
      smoothed = {
        north: smoothed.north + alpha * (raw.north - smoothed.north),
        east: smoothed.east + alpha * (raw.east - smoothed.east),
      };
    }

    const previous = store.get().wind;
    const ready = validSince !== null && t - validSince >= ACCUMULATE_MS;
    store.set({
      wind: ready ? windRelativeTo(smoothed, inputs.heading, previous?.direction ?? 0) : null,
    });
  };

  return { store, update, reset };
}

export type WindData = ReturnType<typeof createWindData>;
