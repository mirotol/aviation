import { createStore } from '../core/store';
import { BezelEvent, isKey, isKnobPush } from '../core/bezel';

/**
 * The Procedures Window, opened by the PROC key on the PFD or the MFD (Pilot's Guide
 * 190-02177-00, 5.8 "Procedures", Fig. 5-76): the Options list and the procedures Loaded in the
 * flight plan.
 *
 * - Options, in order: Activate Vector-to-Final, Activate Approach, Activate Missed Approach,
 *   Select Approach, Select Arrival, Select Departure (Fig. 5-76). Unavailable ones are grey.
 * - With an approach loaded but not active it opens on Activate Approach ("Activating a
 *   previously loaded approach": "displayed with 'Activate Approach' highlighted").
 * - ENT carries out the highlighted option; the PROC key or CLR closes the window.
 *
 * Inferred:
 * - Otherwise it opens on Select Approach, as in Fig. 5-76.
 * - Either FMS knob moves the highlight over the available options only, stopping at the ends.
 * - Vector-to-Final needs a loaded approach with a FAF; Missed Approach needs an active approach.
 * - Arrivals and departures have no data; their options open the (empty) loading pages on the
 *   MFD and are grey on the PFD.
 */
export const PROCEDURE_OPTIONS = [
  'Activate Vector-to-Final',
  'Activate Approach',
  'Activate Missed Approach',
  'Select Approach',
  'Select Arrival',
  'Select Departure',
] as const;

export type ProcedureOption = (typeof PROCEDURE_OPTIONS)[number];

export interface ProceduresWindowDeps {
  approachLoaded(): boolean;
  approachActive(): boolean;
  /** The loaded approach has a FAF to fly vectors to. */
  vectorToFinalAvailable(): boolean;
  activateVectorToFinal(): void;
  activateApproach(): void;
  activateMissedApproach(): void;
  selectApproach(): void;
  /** Absent where arrivals and departures can't be selected (the PFD). */
  selectArrival?(): void;
  selectDeparture?(): void;
  close(): void;
}

export function createProceduresWindow(deps: ProceduresWindowDeps) {
  const available = (option: ProcedureOption): boolean => {
    switch (option) {
      case 'Activate Vector-to-Final':
        return deps.vectorToFinalAvailable();
      case 'Activate Approach':
        return deps.approachLoaded() && !deps.approachActive();
      case 'Activate Missed Approach':
        return deps.approachActive();
      case 'Select Approach':
        return true;
      case 'Select Arrival':
        return deps.selectArrival !== undefined;
      case 'Select Departure':
        return deps.selectDeparture !== undefined;
    }
  };

  const store = createStore<{ selected: ProcedureOption }>({
    selected: available('Activate Approach') ? 'Activate Approach' : 'Select Approach',
  });

  const step = (dir: number) => {
    const options = PROCEDURE_OPTIONS.filter(available);
    const index = options.indexOf(store.get().selected);
    const next = options[Math.max(0, Math.min(options.length - 1, index + dir))];
    if (next) store.set({ selected: next });
  };

  const run = (option: ProcedureOption) => {
    if (!available(option)) return;
    deps.close();
    switch (option) {
      case 'Activate Vector-to-Final':
        deps.activateVectorToFinal();
        break;
      case 'Activate Approach':
        deps.activateApproach();
        break;
      case 'Activate Missed Approach':
        deps.activateMissedApproach();
        break;
      case 'Select Approach':
        deps.selectApproach();
        break;
      case 'Select Arrival':
        deps.selectArrival?.();
        break;
      case 'Select Departure':
        deps.selectDeparture?.();
        break;
    }
  };

  const handle = (e: BezelEvent): boolean => {
    if (e.type === 'knobTurn' && e.knob === 'FMS') {
      step(e.dir === 'inc' ? 1 : -1);
      return true;
    }
    if (isKey(e, 'ENT')) {
      run(store.get().selected);
      return true;
    }
    if (isKey(e, 'CLR')) {
      deps.close();
      return true;
    }
    // The FMS push does nothing here, but mustn't reach the page underneath.
    return isKnobPush(e, 'FMS');
  };

  return { store, handle, available };
}

export type ProceduresWindow = ReturnType<typeof createProceduresWindow>;
