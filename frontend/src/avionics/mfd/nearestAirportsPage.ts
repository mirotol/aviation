import { createStore } from '../core/store';
import { BezelEvent, isKey, isKnobPush, isKnobTurn } from '../core/bezel';
import { LatLon } from '../fms/geo';
import {
  AirportDetails,
  indexOfKey,
  nearestList,
  openRunways,
  pointKey,
  Ranged,
  stepIndex,
} from '../navData';

/**
 * NRST – Nearest Airports Page (Pilot's Guide 190-02177-00, 5.3 "Airports", Fig. 5-30).
 *
 * Confirmed by the guide:
 * - Up to 25 airports within 200 NM with bearing and distance, filtered by the System Setup
 *   criteria (default Hard Only, 3000 ft). Boxes: Nearest Airports, Information (facility, city,
 *   elevation), Runways (designation, surface, length x width), Frequencies, Approaches. A white
 *   arrow marks the selected airport; "None Within 200nm" when there are none.
 * - The APT softkey or the FMS push puts the cursor in the Nearest Airports box with the first
 *   airport highlighted. The FMS knob, or ENT, moves to another airport. The FMS push removes
 *   the cursor.
 * - The RNWY softkey puts the cursor in the Runways box; the small FMS knob selects the runway.
 * - The selected airport stays in the list until it is unselected.
 *
 * Inferred:
 * - The cursor stops at the ends of the list; the runway selection wraps. The large FMS knob and
 *   ENT do nothing in the Runways box.
 * - "Unselected" means the cursor is removed: until then an airport that drops out of the nearest
 *   25 stays at the end of the list.
 *
 * Not modelled (no data): the Frequencies and Approaches boxes, the FREQ, APR and LD APR
 * softkeys, and the page menu.
 */
export type NearestAirportsCursor = 'off' | 'apt' | 'rnwy';

export interface NearestAirportsState {
  cursor: NearestAirportsCursor;
  /** The selected airport, kept while the list re-sorts and after it leaves the nearest 25. */
  selected: AirportDetails | null;
  /** The runway shown in the Runways box, an index into the selected airport's open runways. */
  runway: number;
}

export interface NearestAirportsDeps {
  airports(): readonly AirportDetails[];
  position(): LatLon | null;
}

const keyOf = (d: AirportDetails) => pointKey(d.airport);

export function createNearestAirportsPage(deps: NearestAirportsDeps) {
  const store = createStore<NearestAirportsState>({ cursor: 'off', selected: null, runway: 0 });

  const list = (): Ranged<AirportDetails>[] => {
    const position = deps.position();
    if (!position) return [];
    const shown = nearestList(deps.airports(), (d) => d.airport, position);
    const { cursor, selected } = store.get();
    if (cursor !== 'off' && selected && !shown.some((r) => keyOf(r.item) === keyOf(selected))) {
      shown.push(...nearestList([selected], (d) => d.airport, position, 1, Infinity));
    }
    return shown;
  };

  const selectedIndex = (shown = list()) => {
    const { selected } = store.get();
    return indexOfKey(shown, keyOf, selected ? keyOf(selected) : null);
  };

  /** The airport with the white arrow, or null with an empty list. */
  const selected = (shown = list()): Ranged<AirportDetails> | null =>
    shown[selectedIndex(shown)] ?? null;

  const select = (shown: Ranged<AirportDetails>[], index: number) => {
    const next = shown[index]?.item ?? null;
    const current = store.get().selected;
    if (next && current && keyOf(next) === keyOf(current)) return;
    store.set({ selected: next, runway: 0 });
  };

  /** APT softkey, FMS push or "Select Airport Window": cursor on the first airport. */
  const selectAirportWindow = () => {
    select(list(), 0);
    store.set({ cursor: 'apt' });
  };

  /** RNWY softkey or "Select Runway Window": cursor on the runway of the selected airport. */
  const selectRunwayWindow = () => {
    const shown = list();
    const airport = selected(shown);
    if (!airport || openRunways(airport.item).length === 0) return;
    select(shown, selectedIndex(shown));
    store.set({ cursor: 'rnwy' });
  };

  const cursorOff = () => store.set({ cursor: 'off' });

  /** The runway index to show for an airport: the chosen one for the selected airport. */
  const runwayFor = (airport: AirportDetails | null) => {
    const { selected: chosen, runway } = store.get();
    return airport && chosen && keyOf(airport) === keyOf(chosen) ? runway : 0;
  };

  const moveAirport = (step: number) => {
    const shown = list();
    select(shown, stepIndex(selectedIndex(shown), step, shown.length));
  };

  const handle = (e: BezelEvent): boolean => {
    const { cursor, runway } = store.get();
    if (isKnobPush(e, 'FMS')) {
      if (cursor === 'off') selectAirportWindow();
      else cursorOff();
      return true;
    }
    if (cursor === 'off') return false;

    if (e.type === 'knobTurn' && e.knob === 'FMS') {
      const step = e.dir === 'inc' ? 1 : -1;
      if (cursor === 'apt') {
        moveAirport(step);
      } else if (isKnobTurn(e, 'FMS', 'inner')) {
        const count = openRunways(selected()?.item ?? null).length;
        if (count > 0) store.set({ runway: (runway + step + count) % count });
      }
      return true;
    }
    if (isKey(e, 'ENT')) {
      if (cursor === 'apt') moveAirport(1);
      return true;
    }
    return false;
  };

  return {
    store,
    list,
    selected,
    runwayFor,
    selectAirportWindow,
    selectRunwayWindow,
    cursorOff,
    handle,
  };
}

export type NearestAirportsPage = ReturnType<typeof createNearestAirportsPage>;
