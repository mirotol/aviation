import { createStore } from '../core/store';
import { BezelEvent, isKey } from '../core/bezel';
import { Dme, DME_MODES, DmeMode } from '../dme';

/**
 * The DME Tuning Window, lower right on the PFD (Pilot's Guide 190-02177-00, 4.3 "DME Tuning",
 * Figure 4-13). The tuning itself is in `dme.ts`.
 *
 * Confirmed (Garmin):
 * - The DME softkey switches the window on and off.
 * - The small FMS knob selects the tuning mode (NAV1, NAV2, HOLD) and ENT completes the selection.
 * - CLR or a push of the FMS knob during a selection cancels it and keeps the previous mode.
 * - The FMS knob push activates and deactivates the cursor.
 *
 * Inferred:
 * - The window opens with the cursor on the mode, as Figure 4-13 shows it.
 * - The mode changes in place (the guide shows a three-line pop-up list), stopping at the first
 *   and last entries.
 * - CLR with no selection in progress closes the window, as in the other PFD windows. With the
 *   cursor off the knob turns pass through.
 */
export interface DmeWindowState {
  cursor: boolean;
  /** The mode being selected, or null with no selection in progress. */
  pending: DmeMode | null;
}

export interface DmeWindowDeps {
  dme: Dme;
  /** The NAV radios' active frequencies, for HOLD. */
  navActive(): readonly [number, number];
  close(): void;
}

export function createDmeWindow(deps: DmeWindowDeps) {
  const store = createStore<DmeWindowState>({ cursor: true, pending: null });

  /** The mode the window shows: the one being selected, else the DME's. */
  const shownMode = (s = store.get()) => s.pending ?? deps.dme.store.get().mode;

  const handle = (e: BezelEvent): boolean => {
    const { cursor, pending } = store.get();
    if (e.type === 'knobPush' && e.knob === 'FMS') {
      store.set({ cursor: !cursor, pending: null });
      return true;
    }
    if (isKey(e, 'CLR')) {
      if (pending) store.set({ pending: null });
      else deps.close();
      return true;
    }
    if (!cursor) return false;
    if (e.type === 'knobTurn' && e.knob === 'FMS') {
      if (e.ring === 'inner') {
        const index = DME_MODES.indexOf(shownMode());
        const next = Math.max(
          0,
          Math.min(DME_MODES.length - 1, index + (e.dir === 'inc' ? 1 : -1))
        );
        store.set({ pending: DME_MODES[next] });
      }
      return true;
    }
    if (isKey(e, 'ENT')) {
      if (pending) {
        deps.dme.select(pending, deps.navActive());
        store.set({ pending: null });
      }
      return true;
    }
    return false;
  };

  return { store, shownMode, handle };
}

export type DmeWindow = ReturnType<typeof createDmeWindow>;
