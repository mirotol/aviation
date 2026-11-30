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
}

export interface NavPoint {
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
}

export interface WebSocketContextType {
  switchProvider: (provider: 'simulated' | 'recorded', fileName?: string) => void;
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
