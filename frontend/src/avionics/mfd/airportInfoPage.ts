import { createStore } from '../core/store';
import { BezelEvent, isKey, isKnobPush } from '../core/bezel';
import { IDENT_LENGTH, pad, stepIdentChar } from '../fms/flightPlanEditor';
import { NavPoint } from '../../providers/WebSocketContext';
import { AirportDetails, openRunways } from '../navData';

/**
 * WPT – Airport Information Page (Pilot's Guide 190-02177-00, 5.3 "Airports", Fig. 5-26).
 *
 * Confirmed by the guide:
 * - Boxes: Airport (identifier, facility, city, region, elevation, lat/long, …), Runways
 *   (designation, length x width, surface, lighting) and Frequencies.
 * - The FMS push activates the cursor on the identifier. The FMS knobs enter an identifier, ENT
 *   accepts it, and the FMS push removes the cursor.
 * - The large FMS knob moves the cursor to the runway designation; the small knob then selects
 *   another runway of the airport.
 * - The page defaults to the airport the aircraft is at, the flight plan's destination once a plan
 *   is loaded, or the active waypoint when that is an airport.
 *
 * Inferred:
 * - Identifier entry works as in the Direct-to Window: the small knob changes the character, the
 *   large knob moves between characters, and the page shows the first matching airport as it is
 *   spelled. CLR cancels the entry. Only airports are offered (facility and city entry aren't
 *   modelled).
 * - The default applies each time the page is shown until the pilot picks an airport; "the airport
 *   where the aircraft is located" is the nearest airport of any size.
 *
 * Not modelled (no data): usage type, region names, fuel, time zone, frequencies, the airport
 * directory (Info 2), procedures, weather, and the map centred on the airport.
 */
export type AirportInfoCursor = 'off' | 'ident' | 'rnwy';

export interface AirportInfoState {
  cursor: AirportInfoCursor;
  airport: AirportDetails | null;
  /** True once the pilot chose an airport; the default no longer applies. */
  chosen: boolean;
  /** Identifier entry in progress: the padded query and the character being edited. */
  entry: { query: string; charIndex: number } | null;
  /** Airports matching the entry, best first. */
  matches: NavPoint[];
  /** The runway shown, an index into the airport's open runways. */
  runway: number;
}

export interface AirportInfoDeps {
  search(ident: string): Promise<NavPoint[]>;
  fetchAirport(ident: string): Promise<AirportDetails | null>;
  /** The identifier the page defaults to (see above), or null. */
  defaultAirport(): Promise<string | null>;
}

export const isAirport = (p: NavPoint) => p.type.includes('airport');

/** Airports among search results, an exact identifier first, then those starting with it. */
export function airportMatches(results: readonly NavPoint[], query: string): NavPoint[] {
  const q = query.trim().toUpperCase();
  const rank = (p: NavPoint) => {
    const ident = p.ident.toUpperCase();
    if (ident === q) return 0;
    return ident.startsWith(q) ? 1 : 2;
  };
  return results
    .filter(isAirport)
    .filter((p) => rank(p) < 2)
    .sort((a, b) => rank(a) - rank(b) || a.ident.localeCompare(b.ident));
}

export function createAirportInfoPage(deps: AirportInfoDeps) {
  const store = createStore<AirportInfoState>({
    cursor: 'off',
    airport: null,
    chosen: false,
    entry: null,
    matches: [],
    runway: 0,
  });

  // Each lookup gets a number; answers to older ones are dropped.
  let searchSeq = 0;
  let loadSeq = 0;

  const runSearch = (query: string) => {
    const seq = ++searchSeq;
    if (!query.trim()) {
      store.set({ matches: [] });
      return;
    }
    deps
      .search(query.trim())
      .then((results) => {
        if (seq === searchSeq) store.set({ matches: airportMatches(results, query) });
      })
      .catch(() => {
        // Keep the previous matches; the next click searches again.
      });
  };

  const load = (ident: string, chosen: boolean) => {
    const seq = ++loadSeq;
    deps
      .fetchAirport(ident)
      .then((airport) => {
        if (seq !== loadSeq || !airport) return;
        store.set({ airport, chosen: chosen || store.get().chosen, runway: 0 });
      })
      .catch(() => {
        // Keep the airport shown.
      });
  };

  /** The page came into view: show the default airport unless the pilot chose one. */
  const pageShown = () => {
    if (store.get().chosen) return;
    const seq = loadSeq;
    deps
      .defaultAirport()
      .then((ident) => {
        // A pilot's choice made meanwhile wins.
        if (ident && seq === loadSeq && !store.get().chosen) load(ident, false);
      })
      .catch(() => {
        // No default; the page stays as it is.
      });
  };

  const stopEntry = () => {
    searchSeq++;
    store.set({ entry: null, matches: [] });
  };

  const cursorOff = () => {
    stopEntry();
    store.set({ cursor: 'off' });
  };

  const onSmallKnob = (s: AirportInfoState, step: number) => {
    if (s.cursor === 'rnwy') {
      const count = openRunways(s.airport).length;
      if (count > 0) store.set({ runway: (s.runway + step + count) % count });
      return;
    }
    const entry = s.entry ?? { query: pad(s.airport?.airport.ident ?? ''), charIndex: 0 };
    const query = stepIdentChar(entry.query, entry.charIndex, step);
    store.set({ entry: { ...entry, query } });
    runSearch(query);
  };

  const onLargeKnob = (s: AirportInfoState, step: number) => {
    if (s.entry) {
      const charIndex = Math.max(0, Math.min(IDENT_LENGTH - 1, s.entry.charIndex + step));
      store.set({ entry: { ...s.entry, charIndex } });
    } else if (s.cursor === 'ident' && openRunways(s.airport).length > 0) {
      store.set({ cursor: 'rnwy' });
    } else if (s.cursor === 'rnwy') {
      store.set({ cursor: 'ident' });
    }
  };

  const handle = (e: BezelEvent): boolean => {
    const s = store.get();
    if (isKnobPush(e, 'FMS')) {
      if (s.cursor === 'off') store.set({ cursor: 'ident' });
      else cursorOff();
      return true;
    }
    if (s.cursor === 'off') return false;

    if (e.type === 'knobTurn' && e.knob === 'FMS') {
      const step = e.dir === 'inc' ? 1 : -1;
      if (e.ring === 'inner') onSmallKnob(s, step);
      else onLargeKnob(s, step);
      return true;
    }
    if (isKey(e, 'ENT')) {
      if (s.entry) {
        const match = s.matches[0];
        if (match) {
          stopEntry();
          load(match.ident, true);
        }
      }
      return true;
    }
    if (isKey(e, 'CLR')) {
      if (s.entry) stopEntry();
      return true;
    }
    return false;
  };

  /** The identifier field: the entry in progress, else the airport shown. */
  const shownIdent = (s = store.get()): string => {
    if (s.entry) return s.matches[0]?.ident ?? s.entry.query.trimEnd();
    return s.airport?.airport.ident ?? '';
  };

  /** The airport the boxes describe: the first match while an identifier is being entered. */
  const shownAirport = (s = store.get()): NavPoint | null =>
    s.entry ? (s.matches[0] ?? null) : (s.airport?.airport ?? null);

  /** The open runways listed: none while an identifier is being entered. */
  const shownRunways = (s = store.get()) => (s.entry ? [] : openRunways(s.airport));

  return { store, handle, pageShown, cursorOff, shownIdent, shownAirport, shownRunways };
}

export type AirportInfoPage = ReturnType<typeof createAirportInfoPage>;
