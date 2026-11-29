import { createContext } from 'react';

export interface PlaybackProgress {
  currentIndex: number;
  totalSamples: number;
  percentage: number;
  startTime: number;
  endTime: number;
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
