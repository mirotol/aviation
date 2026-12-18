import { createStore } from '../core/store';
import { BezelEvent, isKey, isKnobPush } from '../core/bezel';
import { NavPoint } from '../../providers/WebSocketContext';
import { CATALOG_CAPACITY, FlightPlanCatalog } from '../fms/flightPlanCatalog';
import { createFlightPlanEditor, FlightPlanEditor } from '../fms/flightPlanEditor';
import { createConfirm, createPageMenu, PageMenuOption } from './pageMenu';

/**
 * FPL – Flight Plan Catalog Page (Pilot's Guide 190-02177-00, 5.6 "Flight Plan Storage",
 * "Activate a Flight Plan", "Copy a Flight Plan", "Delete a Stored Flight Plan", printed 181 and
 * 195–197, Fig. 5-62), and the Stored Flight Plan Page its Edit and New softkeys open.
 *
 * Confirmed by the guide:
 * - The FMS push turns the cursor on; either FMS knob highlights a flight plan. The Flight Plan
 *   Info box shows the highlighted plan's departure, destination, total distance and enroute
 *   safe altitude.
 * - Softkeys New, Activate, Invert, Edit, Copy, Delete, Import, Export (Fig. 5-62), each also a
 *   Page Menu option: 'Create New Flight Plan', 'Activate Flight Plan', 'Invert & Activate FPL?',
 *   'Edit Flight Plan', 'Copy Flight Plan', 'Delete Flight Plan', 'Delete All', 'Import Flight
 *   Plan', 'Export Flight Plan'.
 * - Confirmation windows, OK highlighted: 'Activate stored flight plan?', 'Invert and activate
 *   stored flight plan?', 'Copy to flight plan XX?', 'Delete flight plan XX?', 'Delete all
 *   flight plans?'. CLR or CANCEL cancels.
 * - CLR on a highlighted plan asks to delete it. ENT twice asks to activate it; ENT, the large
 *   knob clockwise to EDIT, then ENT opens it for editing.
 * - New (or 'Create New Flight Plan') shows a blank flight plan for the first empty storage
 *   location; waypoints are entered as on the Active Flight Plan Page. The FMS push exits the
 *   Stored Flight Plan Page.
 * - Deleting all stored flight plans isn't available while the aircraft is in flight.
 *
 * Inferred:
 * - The ENT window offers 'Activate?' then 'Edit?' (the guide names the choices, not the window).
 * - The highlight stops at plans 1 and 99. Softkeys act on the highlighted plan whether or not
 *   the cursor is on; on an empty location they do nothing.
 * - The Page Menu lists its options in the softkey order. Import and Export are dimmed: there is
 *   no SD card.
 * - On the Stored Flight Plan Page CLR (with nothing to cancel) also exits, as on the Active
 *   Flight Plan Page.
 */
export type CatalogChoice = 'activate' | 'edit';

export interface FlightPlanCatalogPageState {
  cursor: boolean;
  /** The highlighted flight plan number, 1–99. */
  selected: number;
  /** The ENT window's highlighted choice, or null with the window closed. */
  choice: CatalogChoice | null;
  /** The plan shown on the Stored Flight Plan Page, or null on the catalog. */
  editing: { number: number; editor: FlightPlanEditor } | null;
}

export interface FlightPlanCatalogPageDeps {
  catalog: FlightPlanCatalog;
  /** Replaces the active flight plan. */
  activate(waypoints: NavPoint[]): void;
  /** Waypoint search for the Stored Flight Plan Page. */
  search(ident: string): Promise<NavPoint[]>;
  /** Whether the aircraft is in flight ('Delete All' is unavailable then). */
  inFlight(): boolean;
}

const FMS_PUSH: BezelEvent = { type: 'knobPush', display: 'MFD', knob: 'FMS' };

export function createFlightPlanCatalogPage(deps: FlightPlanCatalogPageDeps) {
  const { catalog } = deps;
  const store = createStore<FlightPlanCatalogPageState>({
    cursor: false,
    selected: 1,
    choice: null,
    editing: null,
  });
  const confirm = createConfirm();

  const selected = () => store.get().selected;
  const hasPlan = () => catalog.get(selected()) !== null;

  const activate = (invert: boolean) => {
    const waypoints = catalog.waypointsToActivate(selected(), invert);
    if (waypoints) deps.activate(waypoints);
  };

  /** Activate softkey, ENT twice, or 'Activate Flight Plan'. */
  const askActivate = () => {
    store.set({ choice: null });
    if (hasPlan()) confirm.ask('Activate stored flight plan?', () => activate(false));
  };

  /** Invert softkey or 'Invert & Activate FPL?'. */
  const askInvert = () => {
    store.set({ choice: null });
    if (hasPlan()) confirm.ask('Invert and activate stored flight plan?', () => activate(true));
  };

  /** Copy softkey or 'Copy Flight Plan': into the first empty location. */
  const askCopy = () => {
    store.set({ choice: null });
    const target = catalog.firstEmpty();
    const source = selected();
    if (!hasPlan() || target === null) return;
    confirm.ask(`Copy to flight plan ${target}?`, () => catalog.copy(source));
  };

  /** Delete softkey, CLR, or 'Delete Flight Plan'. */
  const askDelete = () => {
    store.set({ choice: null });
    const number = selected();
    if (hasPlan()) confirm.ask(`Delete flight plan ${number}?`, () => catalog.remove(number));
  };

  const canDeleteAll = () => catalog.used() > 0 && !deps.inFlight();

  /** 'Delete All'. */
  const askDeleteAll = () => {
    if (canDeleteAll()) confirm.ask('Delete all flight plans?', catalog.removeAll);
  };

  const closeStoredPlan = () => store.set({ editing: null, cursor: true });

  /** Opens plan `number` on the Stored Flight Plan Page, with the cursor on its origin. */
  const openStoredPlan = (number: number) => {
    const editor = createFlightPlanEditor({
      getPlan: () => catalog.get(number)?.waypoints ?? null,
      editPlan: (plan) => catalog.update(number, plan),
      search: deps.search,
      closePage: closeStoredPlan,
    });
    editor.handle(FMS_PUSH);
    store.set({ editing: { number, editor }, selected: number, choice: null });
  };

  /** Edit softkey, 'Edit Flight Plan', or ENT then EDIT. */
  const edit = () => {
    store.set({ choice: null });
    if (hasPlan()) openStoredPlan(selected());
  };

  /** New softkey or 'Create New Flight Plan': a blank plan in the first empty location. */
  const newPlan = () => {
    store.set({ choice: null });
    const number = catalog.firstEmpty();
    if (number !== null) openStoredPlan(number);
  };

  const pageMenu = createPageMenu((): PageMenuOption[] => {
    if (store.get().editing) return [];
    const plan = hasPlan();
    const room = catalog.firstEmpty() !== null;
    return [
      { label: 'Create New Flight Plan', enabled: room, select: newPlan },
      { label: 'Activate Flight Plan', enabled: plan, select: askActivate },
      { label: 'Invert & Activate FPL?', enabled: plan, select: askInvert },
      { label: 'Edit Flight Plan', enabled: plan, select: edit },
      { label: 'Copy Flight Plan', enabled: plan && room, select: askCopy },
      { label: 'Delete Flight Plan', enabled: plan, select: askDelete },
      { label: 'Delete All', enabled: canDeleteAll(), select: askDeleteAll },
      { label: 'Import Flight Plan', enabled: false, select: () => {} },
      { label: 'Export Flight Plan', enabled: false, select: () => {} },
    ];
  });

  const move = (step: number) =>
    store.set((s) => ({
      selected: Math.max(1, Math.min(CATALOG_CAPACITY, s.selected + step)),
    }));

  const handle = (e: BezelEvent): boolean => {
    if (confirm.handle(e)) return true;
    const s = store.get();

    if (s.editing) {
      const { editor } = s.editing;
      if (isKnobPush(e, 'FMS') && editor.store.get().popup === 'none') {
        closeStoredPlan();
        return true;
      }
      return editor.handle(e);
    }

    if (pageMenu.handle(e)) return true;

    if (s.choice !== null) {
      if (e.type === 'knobTurn' && e.knob === 'FMS') {
        store.set({ choice: e.dir === 'inc' ? 'edit' : 'activate' });
        return true;
      }
      if (isKey(e, 'ENT')) {
        if (s.choice === 'activate') askActivate();
        else edit();
        return true;
      }
      if (isKey(e, 'CLR') || isKnobPush(e, 'FMS')) {
        store.set({ choice: null });
        return true;
      }
      return false;
    }

    if (isKnobPush(e, 'FMS')) {
      store.set({ cursor: !s.cursor });
      return true;
    }
    // With the cursor off, the FMS knob selects MFD pages as usual.
    if (!s.cursor) return false;

    if (e.type === 'knobTurn' && e.knob === 'FMS') {
      move(e.dir === 'inc' ? 1 : -1);
      return true;
    }
    if (isKey(e, 'ENT')) {
      if (hasPlan()) store.set({ choice: 'activate' });
      return true;
    }
    if (isKey(e, 'CLR')) {
      askDelete();
      return true;
    }
    return false;
  };

  /** The page went away: cursor, windows and the Stored Flight Plan Page close. */
  const pageHidden = () => {
    confirm.close();
    pageMenu.close();
    store.set({ cursor: false, choice: null, editing: null });
  };

  return {
    store,
    confirm,
    pageMenu,
    handle,
    pageHidden,
    newPlan,
    askActivate,
    askInvert,
    edit,
    askCopy,
    askDelete,
  };
}

export type FlightPlanCatalogPage = ReturnType<typeof createFlightPlanCatalogPage>;
