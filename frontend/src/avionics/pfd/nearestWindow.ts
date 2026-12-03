import { createStore } from '../core/store';
import { BezelEvent, isKey } from '../core/bezel';
import { LatLon } from '../fms/geo';
import {
  AirportDetails,
  indexOfKey,
  nearestKeeping,
  pointKey,
  Ranged,
  stepIndex,
} from '../navData';

/**
 * The PFD's Nearest Airports Window and its Airport Information Window (Pilot's Guide
 * 190-02177-00, 5.3 "Nearest Airports", Figures 5-28 and 5-29; 4.3 "Auto-tuning from the PFD").
 * It lists the same airports as the NRST – Nearest Airports Page (`cockpit.nearestAirportsData`),
 * sorted by the live position.
 *
 * Confirmed by the guide:
 * - The Nearest softkey opens the window, in the lower right of the PFD; the Nearest softkey or
 *   CLR closes it.
 * - Up to 25 airports within 200 NM, three at a time in a list that scrolls with the FMS knob;
 *   "None Within 200nm" when there are none. Each shows the identifier, airport symbol,
 *   bearing and distance, best approach, a COM frequency with its name, and the longest runway.
 * - ENT on a highlighted identifier opens the Airport Information Window for it (identifier,
 *   city, facility name, usage, time zone, elevation, region, fuel, lat/long and BACK). ENT on
 *   BACK, or CLR, returns to the list with the cursor on the next airport.
 *
 * From the sim (Working Title NXi, PFD/Components/UI/Nearest.tsx): the window opens with the
 * first airport highlighted, and an airport with no approach shows "VFR".
 *
 * Inferred:
 * - Either FMS ring moves the cursor; it stops at the ends of the list.
 * - The highlighted airport stays in the list while the cursor is on it (as on the NRST page).
 *
 * Not modelled (no data): COM frequencies (so the cursor never stops on one and ENT can't load
 * it into the COM standby), approaches, usage, time zone, region names and fuel.
 */
export interface NearestWindowState {
  /** The highlighted airport, kept while the list re-sorts. */
  selected: AirportDetails | null;
  /** True while the Airport Information Window shows the highlighted airport. */
  info: boolean;
}

export interface NearestWindowDeps {
  airports(): readonly AirportDetails[];
  position(): LatLon | null;
  close(): void;
}

/** Three airports show at a time (5.3: confirmed). */
export const NEAREST_WINDOW_ROWS = 3;

const keyOf = (d: AirportDetails) => pointKey(d.airport);

export function createNearestWindow(deps: NearestWindowDeps) {
  const store = createStore<NearestWindowState>({ selected: null, info: false });

  const list = (): Ranged<AirportDetails>[] => {
    const position = deps.position();
    if (!position) return [];
    return nearestKeeping(deps.airports(), (d) => d.airport, position, keyOf, store.get().selected);
  };

  /** The highlighted row's index: the selected airport, else the first; -1 with none. */
  const selectedIndex = (shown = list()) => {
    const { selected } = store.get();
    return indexOfKey(shown, keyOf, selected ? keyOf(selected) : null);
  };

  const selected = (shown = list()): Ranged<AirportDetails> | null =>
    shown[selectedIndex(shown)] ?? null;

  const move = (step: number) => {
    const shown = list();
    if (shown.length === 0) return;
    const index = stepIndex(selectedIndex(shown), step, shown.length);
    store.set({ selected: shown[index].item });
  };

  /** Back from the Airport Information Window, to the next airport in the list. */
  const back = () => {
    store.set({ info: false });
    move(1);
  };

  const handle = (e: BezelEvent): boolean => {
    const { info } = store.get();
    if (e.type === 'knobTurn' && e.knob === 'FMS') {
      // In the Airport Information Window the cursor stays on BACK.
      if (!info) move(e.dir === 'inc' ? 1 : -1);
      return true;
    }
    if (isKey(e, 'ENT')) {
      if (info) {
        back();
      } else {
        const current = selected();
        if (current) store.set({ selected: current.item, info: true });
      }
      return true;
    }
    if (isKey(e, 'CLR')) {
      if (info) back();
      else deps.close();
      return true;
    }
    return false;
  };

  return { store, list, selected, handle };
}

export type NearestWindow = ReturnType<typeof createNearestWindow>;
