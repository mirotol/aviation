import { createStore, useStore } from './core/store';
import { FlightSnapshot } from '../providers/WebSocketContext';

/**
 * Latest flight data from the backend (20 Hz). Kept out of React context so that only components
 * that actually read telemetry re-render when it changes.
 */
export const telemetryStore = createStore<{ snapshot: FlightSnapshot | null }>({ snapshot: null });

export const setSnapshot = (snapshot: FlightSnapshot | null) => telemetryStore.set({ snapshot });

export const useFlightData = () => useStore(telemetryStore, (s) => s.snapshot);
