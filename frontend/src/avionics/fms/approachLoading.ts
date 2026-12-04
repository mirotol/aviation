import { createStore } from '../core/store';
import { BezelEvent, isKey, isKnobPush } from '../core/bezel';
import { NavPoint } from '../../providers/WebSocketContext';
import { IDENT_LENGTH, pad, stepIdentChar } from './flightPlanEditor';
import { airportMatches } from '../mfd/airportInfoPage';
import { ApproachProcedure, buildApproach, LoadedApproach } from './approach';

/**
 * PROC – Approach Loading (Pilot's Guide 190-02177-00, 5.8 "Loading an Approach into the Active
 * Flight Plan", Fig. 5-76 and 5-77), on the MFD's Approach Loading Page or in the PFD's
 * Procedures window.
 *
 * Confirmed by the guide:
 * - Boxes: Airport, Approach, Transition, Minimums, Primary Frequency, Sequence, and "Load?" or
 *   "Activate?".
 * - It defaults to the flight plan's destination airport. The FMS knob selects another airport,
 *   ENT accepts it, and the approach list opens. ENT on an approach moves on to the transition,
 *   ENT on a transition to "Load?".
 * - ENT on "Load?" loads the approach; the large FMS knob moves to "Activate?", where ENT loads
 *   and activates it.
 *
 * Inferred:
 * - Identifier entry works as on the Airport Information Page (small knob: character, large
 *   knob: position, first matching airport shown).
 * - With no list open the large FMS knob moves between the fields; the small knob opens the
 *   approach or transition list, which either knob then scrolls. CLR closes a list, cancels an
 *   entry, or closes the page.
 * - Without a destination the cursor starts on the airport.
 *
 * Not modelled: the Approach Channel, Minimums (set on the PFD's Timer/References Window), and
 * temperature compensation.
 */
export type ApproachLoadingField = 'airport' | 'approach' | 'transition' | 'load' | 'activate';

const FIELDS: readonly ApproachLoadingField[] = [
  'airport',
  'approach',
  'transition',
  'load',
  'activate',
];

export interface ApproachLoadingState {
  cursor: ApproachLoadingField;
  /** The airport whose approaches are listed. */
  airport: string | null;
  entry: { query: string; charIndex: number } | null;
  /** Airports matching the entry, best first. */
  matches: NavPoint[];
  approaches: ApproachProcedure[];
  /** True until the airport's approaches have arrived. */
  fetching: boolean;
  approachIndex: number;
  transitionIndex: number;
  /** The open selection list, and its highlighted line. */
  list: 'none' | 'approach' | 'transition';
  listIndex: number;
}

export interface ApproachLoadingDeps {
  /** The airport to start on: the flight plan's destination, or null. */
  defaultAirport(): string | null;
  search(ident: string): Promise<NavPoint[]>;
  fetchApproaches(airport: string): Promise<ApproachProcedure[]>;
  load(approach: LoadedApproach): void;
  /** Loads and activates. */
  activate(approach: LoadedApproach): void;
  close(): void;
}

export function createApproachLoading(deps: ApproachLoadingDeps) {
  const store = createStore<ApproachLoadingState>({
    cursor: 'airport',
    airport: null,
    entry: null,
    matches: [],
    approaches: [],
    fetching: false,
    approachIndex: 0,
    transitionIndex: 0,
    list: 'none',
    listIndex: 0,
  });

  // Each lookup gets a number; answers to older ones are dropped.
  let searchSeq = 0;
  let fetchSeq = 0;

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

  /** Lists an airport's approaches and opens the approach list. */
  const selectAirport = (airport: string) => {
    const seq = ++fetchSeq;
    store.set({
      airport,
      approaches: [],
      fetching: true,
      approachIndex: 0,
      transitionIndex: 0,
      list: 'none',
      cursor: 'airport',
    });
    deps
      .fetchApproaches(airport)
      .then((approaches) => {
        if (seq !== fetchSeq) return;
        store.set({ approaches, fetching: false });
        if (approaches.length > 0)
          store.set({ cursor: 'approach', list: 'approach', listIndex: 0 });
      })
      .catch(() => {
        if (seq === fetchSeq) store.set({ fetching: false });
      });
  };

  const stopEntry = () => {
    searchSeq++;
    store.set({ entry: null, matches: [] });
  };

  /** The approach selected, with its transition, or null without one. */
  const selected = (s = store.get()): LoadedApproach | null => {
    const procedure = s.approaches[s.approachIndex];
    return procedure ? buildApproach(procedure, s.transitionIndex) : null;
  };

  const listLength = (s: ApproachLoadingState) =>
    s.list === 'approach'
      ? s.approaches.length
      : s.list === 'transition'
        ? (s.approaches[s.approachIndex]?.transitions.length ?? 0)
        : 0;

  const openList = (list: 'approach' | 'transition') => {
    const s = store.get();
    if (list === 'approach' && s.approaches.length === 0) return;
    if (list === 'transition' && !s.approaches[s.approachIndex]?.transitions.length) return;
    store.set({
      cursor: list,
      list,
      listIndex: list === 'approach' ? s.approachIndex : s.transitionIndex,
    });
  };

  const onEnter = (s: ApproachLoadingState) => {
    if (s.entry) {
      const match = s.matches[0];
      if (match) {
        stopEntry();
        selectAirport(match.ident);
      }
      return;
    }
    if (s.list === 'approach') {
      store.set({ approachIndex: s.listIndex, transitionIndex: 0, list: 'none' });
      if (s.approaches[s.listIndex]?.transitions.length) openList('transition');
      else store.set({ cursor: 'load' });
      return;
    }
    if (s.list === 'transition') {
      store.set({ transitionIndex: s.listIndex, list: 'none', cursor: 'load' });
      return;
    }
    const approach = selected(s);
    switch (s.cursor) {
      case 'airport':
        openList('approach');
        return;
      case 'approach':
        openList('approach');
        return;
      case 'transition':
        if (approach) store.set({ cursor: 'load' });
        return;
      case 'load':
        if (approach) deps.load(approach);
        return;
      case 'activate':
        if (approach) deps.activate(approach);
        return;
    }
  };

  const onSmallKnob = (s: ApproachLoadingState, step: number) => {
    if (s.cursor === 'airport' || s.entry) {
      const entry = s.entry ?? { query: pad(s.airport ?? ''), charIndex: 0 };
      const query = stepIdentChar(entry.query, entry.charIndex, step);
      store.set({ cursor: 'airport', list: 'none', entry: { ...entry, query } });
      runSearch(query);
    } else if (s.cursor === 'approach' || s.cursor === 'transition') {
      openList(s.cursor);
    }
  };

  const onLargeKnob = (s: ApproachLoadingState, step: number) => {
    if (s.entry) {
      const charIndex = Math.max(0, Math.min(IDENT_LENGTH - 1, s.entry.charIndex + step));
      store.set({ entry: { ...s.entry, charIndex } });
      return;
    }
    // The approach fields and Load?/Activate? need an approach to act on.
    const fields = s.approaches.length > 0 ? FIELDS : FIELDS.slice(0, 1);
    const index = Math.max(0, fields.indexOf(s.cursor));
    store.set({ cursor: fields[Math.max(0, Math.min(fields.length - 1, index + step))] });
  };

  const handle = (e: BezelEvent): boolean => {
    const s = store.get();
    if (e.type === 'knobTurn' && e.knob === 'FMS') {
      const step = e.dir === 'inc' ? 1 : -1;
      if (s.list !== 'none') {
        const n = listLength(s);
        if (n > 0) store.set({ listIndex: Math.max(0, Math.min(n - 1, s.listIndex + step)) });
      } else if (e.ring === 'inner') {
        onSmallKnob(s, step);
      } else {
        onLargeKnob(s, step);
      }
      return true;
    }
    if (isKey(e, 'ENT')) {
      onEnter(s);
      return true;
    }
    if (isKey(e, 'CLR')) {
      if (s.list !== 'none') store.set({ list: 'none' });
      else if (s.entry) stopEntry();
      else deps.close();
      return true;
    }
    // The FMS push does nothing here, but mustn't reach the page underneath.
    return isKnobPush(e, 'FMS');
  };

  /** The identifier field: the entry in progress, else the airport. */
  const shownAirport = (s = store.get()): string => {
    if (s.entry) return s.matches[0]?.ident ?? s.entry.query.trimEnd();
    return s.airport ?? '';
  };

  const start = deps.defaultAirport();
  if (start) selectAirport(start);

  return { store, handle, selected, shownAirport };
}

export type ApproachLoading = ReturnType<typeof createApproachLoading>;
