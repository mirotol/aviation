import { createContext } from 'react';

export interface PlaybackProgress {
  currentIndex: number;
  totalSamples: number;
  percentage: number;
  startTime: number;
  endTime: number;
}

/** Engine and electrical readings for the EIS, plus the throttle (see EngineData.java). */
export interface EngineData {
  /** Power lever, 0 (idle) to 1 (full). */
  throttle: number;
  /** False once the engine has stopped (out of fuel). */
  running: boolean;
  rpm: number;
  fuelFlowGph: number;
  oilPressurePsi: number;
  oilTemperatureF: number;
  egtF: number;
  vacuumInHg: number;
  /** Usable fuel per tank, US gallons. */
  fuelLeftGal: number;
  fuelRightGal: number;
  engineHours: number;
  mainBusVolts: number;
  essentialBusVolts: number;
  /** Battery currents, amps; positive while charging. */
  mainBatteryAmps: number;
  standbyBatteryAmps: number;
}

/** The simulator's wind as chosen in the control bar (see WindSetting.java). */
export interface WindSetting {
  preset: 'CALM' | 'LIGHT' | 'STRONG' | 'SHEAR' | 'CUSTOM';
  /** For CUSTOM, the direction it blows from, 0–360 degrees; null for the presets. */
  direction: number | null;
  /** For CUSTOM, knots; null for the presets. */
  speed: number | null;
}

/**
 * How the simulator is set up (see SimulatorSettings.java). These are settings for the control
 * bar, not sensor data: the avionics must not read the wind from here.
 */
export interface SimulatorSettings {
  wind: WindSetting;
}

/** One sample of aircraft state from the backend (see FlightSnapshot.java). */
export interface FlightSnapshot {
  /** Epoch milliseconds (simulation or recording time). */
  timestamp: number;
  /** Degrees; heading is true, 0–360. */
  attitude: { pitch: number; roll: number; heading: number };
  /** Feet MSL, inHg, feet per minute. */
  altitude: { altitude: number; kollsmanPressure: number; verticalSpeed: number };
  /** Knots. */
  airSpeed: { indicated: number; trueAirspeed: number };
  /** Movement over the ground: knots and degrees true. */
  groundTrack: { groundSpeed: number; track: number };
  position: { latitude: number; longitude: number };
  progress: PlaybackProgress | null;
  /** Null for recorded flights, which carry no engine data. */
  engine: EngineData | null;
  /** The simulator's settings; null or absent for recorded flights. */
  simulator?: SimulatorSettings | null;
  /** On its wheels (weight on wheels); null or absent when the source doesn't say (recordings). */
  onGround?: boolean | null;
}

/**
 * Where the simulated aircraft starts (the Scenario tab): in the air near EFHK, as every page load
 * does, or standing at the start of a runway (sent to the backend as `start`).
 */
export type SimStart = 'airborne' | 'EFHK 04R';

export const SIM_STARTS: Record<SimStart, { airport: string; runway: string } | null> = {
  airborne: null,
  'EFHK 04R': { airport: 'EFHK', runway: '04R' },
};

export interface NavPoint {
  /** Database id (OurAirports row id). */
  id?: number;
  ident: string;
  name?: string;
  type: string;
  latitude: number;
  longitude: number;
  elevation?: number;
  icaoCode?: string;
  iataCode?: string;
  gpsCode?: string;
  localCode?: string;
  frequencyKhz?: number;
  associatedAirport?: string;
  /** Airports: the city served. */
  municipality?: string;
  /** Airports: ISO 3166-2 region, e.g. "US-KS". */
  region?: string;
  /** ISO 3166-1 alpha-2 country code. */
  country?: string;
  /** Navaids: magnetic variation, degrees east positive. */
  magneticVariation?: number;
  /** Navaids: HI, LO, BOTH, TERMINAL or RNAV. */
  usageType?: string;
  /** Navaids with a DME: the VHF frequency it is paired with, kHz. */
  dmeFrequencyKhz?: number | null;
  /** Navaids whose DME antenna stands apart from it: its position and elevation (feet). */
  dmeLatitude?: number | null;
  dmeLongitude?: number | null;
  dmeElevation?: number | null;
}

export interface WebSocketContextType {
  switchProvider: (provider: 'simulated' | 'recorded', fileName?: string) => void;
  /** Restarts the simulated aircraft at a start position. */
  restartSimulator: (start: SimStart) => void;
  simStart: SimStart;
  setPaused: (paused: boolean) => void;
  setSpeed: (speed: number) => void;
  seek: (percentage: number) => void;
  isPaused: boolean;
  speed: number;
  isConnected: boolean;
  activeProvider: 'simulated' | 'recorded';
  selectedFlight: string | null;
  reconnectCountdown: number | null;
}

export const WebSocketContext = createContext<WebSocketContextType | null>(null);
