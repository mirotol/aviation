import { createStore } from './core/store';
import { FlightSnapshot } from '../providers/WebSocketContext';

/**
 * The Engine Indication System (EIS) strip on the left of the MFD, Cessna 172S (NXi Pilot's Guide
 * 190-02177-00, Section 3, Fig. 3-3 and Table 3-1).
 *
 * - The Engine Display is the default. The Engine > System softkey swaps in the Engine System
 *   Display, with digital oil readouts and the fuel calculations; Back returns to the Engine
 *   Display (as in the Working Title NXi's EngineMenu/SystemMenu).
 * - The fuel calculations are a totalizer: GAL Used adds up the measured fuel flow, and GAL REM
 *   is what the pilot said was on board minus that. They don't read the tank gauges.
 * - RST Fuel sets GAL REM to the aircraft's usable capacity and GAL Used to zero (Pilot's Guide,
 *   "Resetting the fuel totalizer"). The GAL REM softkeys adjust GAL REM.
 *
 * The Lean Display isn't built yet.
 */
export type EisDisplay = 'ENGINE' | 'SYSTEM';

/** 172S usable fuel, and the "tabs" level offered by the GAL REM softkeys (Working Title NXi). */
export const USABLE_FUEL_GAL = 53;
export const TABS_FUEL_GAL = 35;

/** Gaps in the data longer than this (pause, seek, reconnect) aren't integrated. */
const MAX_INTEGRATION_GAP_S = 5;

export interface EisState {
  display: EisDisplay;
  fuelUsedGal: number;
  fuelRemainingGal: number;
  /** Simulation time of the last fuel flow sample, epoch ms. */
  lastSampleTime: number | null;
}

export function createEis() {
  const store = createStore<EisState>({
    display: 'ENGINE',
    fuelUsedGal: 0,
    fuelRemainingGal: USABLE_FUEL_GAL,
    lastSampleTime: null,
  });

  /** Integrates the fuel flow over simulation time, so it follows the playback speed. */
  const update = (snapshot: FlightSnapshot) => {
    const { lastSampleTime } = store.get();
    if (!snapshot.engine) {
      if (lastSampleTime !== null) store.set({ lastSampleTime: null });
      return;
    }
    const dtS = lastSampleTime === null ? 0 : (snapshot.timestamp - lastSampleTime) / 1000;
    if (dtS <= 0 || dtS > MAX_INTEGRATION_GAP_S) {
      store.set({ lastSampleTime: snapshot.timestamp });
      return;
    }
    const burned = (snapshot.engine.fuelFlowGph * dtS) / 3600;
    store.set((s) => ({
      lastSampleTime: snapshot.timestamp,
      fuelUsedGal: s.fuelUsedGal + burned,
      fuelRemainingGal: Math.max(0, s.fuelRemainingGal - burned),
    }));
  };

  const showDisplay = (display: EisDisplay) => store.set({ display });

  /** RST Fuel: GAL REM back to full, GAL Used to zero. */
  const resetFuel = () => store.set({ fuelUsedGal: 0, fuelRemainingGal: USABLE_FUEL_GAL });

  /** GAL REM softkeys: -10/-1/+1/+10 GAL, within zero and the usable capacity. */
  const adjustFuelRemaining = (deltaGal: number) =>
    store.set((s) => ({
      fuelRemainingGal: Math.min(Math.max(s.fuelRemainingGal + deltaGal, 0), USABLE_FUEL_GAL),
    }));

  /** GAL REM softkeys: 35 GAL (tabs) and 53 GAL (full). */
  const setFuelRemaining = (gallons: number) => store.set({ fuelRemainingGal: gallons });

  return { store, update, showDisplay, resetFuel, adjustFuelRemaining, setFuelRemaining };
}

export type Eis = ReturnType<typeof createEis>;
