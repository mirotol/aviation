import { createStore } from '../core/store';
import { BezelEvent, isKey, isKnobPush } from '../core/bezel';
import { NavPoint } from '../../providers/WebSocketContext';

/** Characters selectable with the small FMS knob, in order. */
export const IDENT_CHARS = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
export const IDENT_LENGTH = 5;
const BLANK_QUERY = ' '.repeat(IDENT_LENGTH);

export type FplColumn = 'ident' | 'dtk' | 'dis' | 'alt';
const COLUMNS: readonly FplColumn[] = ['ident', 'dtk', 'dis', 'alt'];

/**
 * One line of the Active Flight Plan page. Existing waypoints have a `planIndex`; empty
 * entry lines have an `insertAt` index where a new waypoint goes.
 */
export interface FplRow {
  kind: 'origin' | 'enroute' | 'enrouteNew' | 'destination';
  planIndex?: number;
  insertAt?: number;
}

/** Lines shown for a flight plan: origin, enroute waypoints, an empty enroute line, destination. */
export function buildRows(plan: readonly NavPoint[] | null): FplRow[] {
  const n = plan?.length ?? 0;
  const rows: FplRow[] = [
    n >= 1 ? { kind: 'origin', planIndex: 0 } : { kind: 'origin', insertAt: 0 },
  ];
  for (let i = 1; i < n - 1; i++) rows.push({ kind: 'enroute', planIndex: i });
  if (n >= 2) {
    rows.push({ kind: 'enrouteNew', insertAt: n - 1 });
    rows.push({ kind: 'destination', planIndex: n - 1 });
  } else {
    rows.push({ kind: 'destination', insertAt: n });
  }
  return rows;
}

export interface FlightPlanEditorState {
  cursorActive: boolean;
  row: number;
  column: FplColumn;
  /** Where the cursor goes when it is turned on again. */
  lastCursor: { row: number; column: FplColumn };
  popup: 'none' | 'waypoint' | 'duplicate';
  /** Identifier being entered, always IDENT_LENGTH characters (padded with spaces). */
  query: string;
  charIndex: number;
  results: NavPoint[];
  /** Highlighted entry in the duplicate list. */
  selected: number;
  /** True when `results` holds a confirmed waypoint rather than live search results. */
  explicit: boolean;
}

export interface FlightPlanEditorDeps {
  getPlan(): readonly NavPoint[] | null;
  editPlan(plan: NavPoint[]): void;
  /**
   * Inserts a waypoint in front of the one at `index`. The active flight plan needs this to keep
   * its active leg right (`insertFlightPlanWaypoint`); without it the insert goes to `editPlan`.
   */
  insertWaypoint?(index: number, waypoint: NavPoint): void;
  search(ident: string): Promise<NavPoint[]>;
  /** Closes the Active Flight Plan page (CLR with nothing to cancel). */
  closePage(): void;
}

export const pad = (ident: string) => ident.padEnd(IDENT_LENGTH, ' ');

/**
 * One click of the small FMS knob on character `charIndex` of an identifier being entered.
 * Changing a character clears everything after it.
 */
export function stepIdentChar(query: string, charIndex: number, step: number): string {
  const chars = query.split('');
  const current = IDENT_CHARS.indexOf(chars[charIndex]);
  chars[charIndex] = IDENT_CHARS[(current + step + IDENT_CHARS.length) % IDENT_CHARS.length];
  for (let i = charIndex + 1; i < chars.length; i++) chars[i] = ' ';
  return chars.join('');
}

const CLOSED_POPUP: Partial<FlightPlanEditorState> = {
  popup: 'none',
  query: BLANK_QUERY,
  charIndex: 0,
  results: [],
  selected: 0,
  explicit: false,
};

/**
 * The Active Flight Plan page's cursor and waypoint entry, driven by FMS knob, ENT and CLR.
 *
 * Push FMS to turn the cursor on. The large knob moves between lines; the small knob opens the
 * waypoint entry window on the identifier column. In that window the large knob moves between
 * characters and the small knob changes the character. ENT accepts; if several waypoints share
 * the identifier, a list to choose from opens first. CLR backs out one step.
 */
const INITIAL_STATE: FlightPlanEditorState = {
  cursorActive: false,
  row: 0,
  column: 'ident',
  lastCursor: { row: 0, column: 'ident' },
  popup: 'none',
  query: BLANK_QUERY,
  charIndex: 0,
  results: [],
  selected: 0,
  explicit: false,
};

export function createFlightPlanEditor(deps: FlightPlanEditorDeps) {
  const store = createStore<FlightPlanEditorState>(INITIAL_STATE);

  // Each search gets a number; responses from older searches are ignored.
  let searchSeq = 0;

  const rows = () => buildRows(deps.getPlan());

  const runSearch = (query: string) => {
    const seq = ++searchSeq;
    const ident = query.trim();
    if (!ident) {
      store.set({ results: [], selected: 0 });
      return;
    }
    deps
      .search(ident)
      .then((results) => {
        if (seq === searchSeq) store.set({ results, selected: 0 });
      })
      .catch(() => {
        // Keep the previous results; the next keystroke searches again.
      });
  };

  const closePopup = () => {
    searchSeq++;
    store.set(CLOSED_POPUP);
  };

  const openPopup = () => {
    const { row } = store.get();
    const line = rows()[row];
    const existing = line?.planIndex !== undefined ? deps.getPlan()?.[line.planIndex] : undefined;
    store.set(
      existing
        ? {
            ...CLOSED_POPUP,
            popup: 'waypoint',
            query: pad(existing.ident),
            results: [existing],
            explicit: true,
          }
        : { ...CLOSED_POPUP, popup: 'waypoint' }
    );
  };

  const accept = () => {
    const { results, row } = store.get();
    const waypoint = results[0];
    const line = rows()[row];
    if (!waypoint || !line) return;

    const plan = [...(deps.getPlan() ?? [])];
    let nextRow = row;
    if (line.planIndex !== undefined) {
      plan[line.planIndex] = waypoint;
      deps.editPlan(plan);
    } else {
      const at = line.insertAt!;
      plan.splice(at, 0, waypoint);
      if (deps.insertWaypoint) deps.insertWaypoint(at, waypoint);
      else deps.editPlan(plan);
      // Move to the line after the new waypoint, ready for the next entry.
      const newRows = buildRows(plan);
      const inserted = newRows.findIndex((r) => r.planIndex === at);
      nextRow = Math.min(inserted + 1, newRows.length - 1);
    }
    closePopup();
    store.set({ row: nextRow });
  };

  const handle = (e: BezelEvent): boolean => {
    const s = store.get();

    if (isKnobPush(e, 'FMS')) {
      if (s.popup !== 'none') return true;
      if (s.cursorActive) {
        store.set({ cursorActive: false, lastCursor: { row: s.row, column: s.column } });
      } else {
        const lastRow = rows().length - 1;
        store.set({
          cursorActive: true,
          row: Math.min(s.lastCursor.row, lastRow),
          column: s.lastCursor.column,
        });
      }
      return true;
    }

    if (isKey(e, 'CLR')) {
      if (s.popup === 'duplicate') store.set({ popup: 'waypoint' });
      else if (s.popup === 'waypoint') closePopup();
      else deps.closePage();
      return true;
    }

    if (isKey(e, 'ENT')) {
      if (s.popup === 'duplicate') {
        const chosen = s.results[s.selected];
        if (chosen) {
          searchSeq++;
          store.set({
            popup: 'waypoint',
            results: [chosen],
            query: pad(chosen.ident),
            explicit: true,
          });
        }
      } else if (s.popup === 'waypoint') {
        if (!s.query.trim()) closePopup();
        else if (s.results.length > 1) store.set({ popup: 'duplicate' });
        else if (s.results.length === 1) accept();
      }
      return true;
    }

    if (e.type === 'knobTurn' && e.knob === 'FMS') {
      // With the cursor off, the FMS knob selects MFD pages as usual.
      if (!s.cursorActive && s.popup === 'none') return false;
      const step = e.dir === 'inc' ? 1 : -1;

      if (s.popup === 'duplicate') {
        if (e.ring === 'outer' && s.results.length > 1) {
          store.set({ selected: (s.selected + step + s.results.length) % s.results.length });
        }
      } else if (s.popup === 'waypoint') {
        if (e.ring === 'outer') {
          store.set({ charIndex: Math.max(0, Math.min(IDENT_LENGTH - 1, s.charIndex + step)) });
        } else {
          const query = stepIdentChar(s.query, s.charIndex, step);
          store.set({ query, explicit: false });
          runSearch(query);
        }
      } else if (s.cursorActive) {
        if (e.ring === 'outer') {
          const total = rows().length;
          store.set({ row: (s.row + step + total) % total });
        } else if (s.column === 'ident') {
          openPopup();
        } else {
          const index = COLUMNS.indexOf(s.column);
          store.set({ column: COLUMNS[(index + step + COLUMNS.length) % COLUMNS.length] });
        }
      }
      // While the cursor or a popup is active the FMS knob never changes MFD pages.
      return true;
    }

    return false;
  };

  /**
   * The plan index of the waypoint the cursor highlights, or null: the cursor is off, the entry
   * window is open, or the line is an empty entry line.
   */
  const selectedPlanIndex = (): number | null => {
    const s = store.get();
    if (!s.cursorActive || s.popup !== 'none') return null;
    return rows()[s.row]?.planIndex ?? null;
  };

  /** Back to the initial state (cursor off, no entry), for when the page goes away. */
  const reset = () => {
    searchSeq++;
    store.set(INITIAL_STATE);
  };

  return { store, handle, selectedPlanIndex, reset };
}

export type FlightPlanEditor = ReturnType<typeof createFlightPlanEditor>;
