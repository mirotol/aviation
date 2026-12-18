import { createStore } from '../core/store';
import { BezelEvent, isKey, isKnobPush } from '../core/bezel';
import { NavPoint } from '../../providers/WebSocketContext';
import { IDENT_LENGTH, pad, stepIdentChar } from './flightPlanEditor';
import { bearingDeg, distanceNm, LatLon } from './geo';
import { toCourse } from '../cdi';

/**
 * The Direct-to Window (Pilot's Guide 190-02177-00, 5.5 "Direct-to Navigation", Fig. 5-44),
 * opened with the Direct-to key on the PFD or the MFD.
 *
 * - It opens on the current direct-to destination, else the active flight plan waypoint, else
 *   a blank identifier, with the identifier field highlighted.
 * - Small FMS knob clockwise: enter an identifier (the large knob moves between characters).
 *   Counter-clockwise: the list of flight plan waypoints. CLR backs out of either.
 * - The first clockwise click starts the entry on the first character without changing the
 *   identifier shown; later clicks change the highlighted character and clear the ones after it
 *   (from the sim: the Working Title NXi's InputComponent. The guide only says the knob "begins"
 *   the entry, and its FMS Knob description, printed 6, that the small knob selects the character
 *   at the cursor.) A blank field gets its first character on that click.
 * - ENT on a waypoint moves the cursor to "Activate?"; ENT there activates the direct-to and
 *   closes the window. If several waypoints share the identifier, a list to choose from opens.
 * - The large FMS knob moves the cursor between the identifier and "Activate?".
 * - MENU opens the window's menu with "Cancel Direct-To NAV" (only while a direct-to is
 *   active); ENT cancels the direct-to.
 * - CLR with nothing to back out of closes the window.
 *
 * Not modelled: facility-name and city entry, the VNV altitude and offset, a manual course,
 * the Nearest/Recent/User lists, and Hold?.
 */
export type DirectToField = 'ident' | 'activate';

export interface DirectToWindowState {
  cursor: DirectToField;
  /** The chosen destination, or null with a blank identifier. */
  waypoint: NavPoint | null;
  /** Identifier entry in progress: the padded query and the character being edited. */
  entry: { query: string; charIndex: number } | null;
  /** Live search results for the entry. */
  results: NavPoint[];
  /** Open list: flight plan waypoints, duplicates of the entered identifier, or the menu. */
  list: 'none' | 'fpl' | 'duplicate' | 'menu';
  /** Highlighted line in the open list. */
  listIndex: number;
}

export interface DirectToWindowDeps {
  /** The active flight plan's waypoints, for the FPL list. */
  plan(): readonly NavPoint[] | null;
  /** The waypoint the window opens on (see above). */
  defaultWaypoint(): NavPoint | null;
  /** The plan index of `defaultWaypoint`, so the FPL list starts there; -1 if none. */
  activePlanIndex(): number;
  directToActive(): boolean;
  /** Activates a direct-to; false if it couldn't (no GPS position), which keeps the window. */
  activate(waypoint: NavPoint): boolean;
  cancel(): void;
  search(ident: string): Promise<NavPoint[]>;
  close(): void;
}

/** The window menu's single option (Pilot's Guide 5.5, "Cancelling a Direct-to"). */
export const CANCEL_DIRECT_TO = 'Cancel Direct-To NAV';

export function createDirectToWindow(deps: DirectToWindowDeps) {
  const store = createStore<DirectToWindowState>({
    cursor: 'ident',
    waypoint: deps.defaultWaypoint(),
    entry: null,
    results: [],
    list: 'none',
    listIndex: 0,
  });

  // Each search gets a number; responses from older searches are ignored.
  let searchSeq = 0;

  const runSearch = (query: string) => {
    const seq = ++searchSeq;
    const ident = query.trim();
    if (!ident) {
      store.set({ results: [] });
      return;
    }
    deps
      .search(ident)
      .then((results) => {
        if (seq === searchSeq) store.set({ results });
      })
      .catch(() => {
        // Keep the previous results; the next click searches again.
      });
  };

  /** Chooses the destination and moves the cursor to "Activate?". */
  const choose = (waypoint: NavPoint) => {
    searchSeq++;
    store.set({ waypoint, entry: null, results: [], list: 'none', cursor: 'activate' });
  };

  const stopEntry = () => {
    searchSeq++;
    store.set({ entry: null, results: [], list: 'none' });
  };

  const listLength = (s: DirectToWindowState) =>
    s.list === 'fpl' ? (deps.plan()?.length ?? 0) : s.list === 'duplicate' ? s.results.length : 1;

  const onEnter = (s: DirectToWindowState) => {
    switch (s.list) {
      case 'menu':
        deps.cancel();
        deps.close();
        return;
      case 'fpl': {
        const waypoint = deps.plan()?.[s.listIndex];
        if (waypoint) choose(waypoint);
        return;
      }
      case 'duplicate': {
        const waypoint = s.results[s.listIndex];
        if (waypoint) choose(waypoint);
        return;
      }
    }
    if (s.entry) {
      if (!s.entry.query.trim()) stopEntry();
      else if (s.results.length === 1) choose(s.results[0]);
      else if (s.results.length > 1) store.set({ list: 'duplicate', listIndex: 0 });
      return;
    }
    if (s.cursor === 'activate') {
      if (s.waypoint && deps.activate(s.waypoint)) deps.close();
    } else if (s.waypoint) {
      store.set({ cursor: 'activate' });
    }
  };

  const onSmallKnob = (s: DirectToWindowState, step: number) => {
    if (s.entry) {
      const query = stepIdentChar(s.entry.query, s.entry.charIndex, step);
      store.set({ entry: { ...s.entry, query } });
      runSearch(query);
    } else if (step < 0 && deps.plan()?.length) {
      store.set({ cursor: 'ident', list: 'fpl', listIndex: Math.max(deps.activePlanIndex(), 0) });
    } else if (step > 0) {
      // The first click starts entry at the first character. An identifier already shown is
      // kept, so only the characters that differ need changing; a blank field gets its first
      // character.
      const shown = s.waypoint?.ident ?? '';
      const query = shown ? pad(shown) : stepIdentChar(pad(''), 0, step);
      store.set({ cursor: 'ident', entry: { query, charIndex: 0 } });
      runSearch(query);
    }
  };

  const handle = (e: BezelEvent): boolean => {
    const s = store.get();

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

    if (isKey(e, 'MENU')) {
      if (s.list === 'menu') store.set({ list: 'none' });
      else if (deps.directToActive()) store.set({ list: 'menu', listIndex: 0 });
      return true;
    }

    if (e.type === 'knobTurn' && e.knob === 'FMS') {
      const step = e.dir === 'inc' ? 1 : -1;
      if (s.list !== 'none') {
        // Either knob scrolls a list.
        const n = listLength(s);
        if (n > 0) store.set({ listIndex: (s.listIndex + step + n) % n });
      } else if (e.ring === 'inner') {
        onSmallKnob(s, step);
      } else if (s.entry) {
        const charIndex = Math.max(0, Math.min(IDENT_LENGTH - 1, s.entry.charIndex + step));
        store.set({ entry: { ...s.entry, charIndex } });
      } else {
        store.set({ cursor: s.cursor === 'ident' ? 'activate' : 'ident' });
      }
      return true;
    }

    // The FMS push does nothing here, but mustn't reach the page underneath.
    return isKnobPush(e, 'FMS');
  };

  /** What the identifier field shows: the entry in progress, or the chosen waypoint. */
  const shownWaypoint = (s: DirectToWindowState): NavPoint | null => {
    if (!s.entry) return s.waypoint;
    return s.results.length > 0 ? s.results[0] : null;
  };

  return { store, handle, shownWaypoint };
}

export type DirectToWindow = ReturnType<typeof createDirectToWindow>;

/**
 * The window's Location and Course fields: bearing (degrees true, 1–360) and distance (NM)
 * from the present position. The course is the direct great-circle course, which is the
 * bearing at activation.
 */
export function directToLocation(waypoint: NavPoint, position: LatLon) {
  return {
    bearing: toCourse(bearingDeg(position, waypoint)),
    distance: distanceNm(position, waypoint),
  };
}
