import { createStore } from '../core/store';
import { isKey, isKnobTurn, KeyId } from '../core/bezel';
import { InputRouter } from '../core/inputRouter';
import { deferredNavigation, EMPTY_MENU, SoftkeyMenuSystem } from '../core/softkeys';
import { MAIN_PAGE_GROUPS, MFD_PAGE_CATALOG, MFDPageGroup, PageInfo } from './pageCatalog';
import { createMfdMenus, MfdMenuActions, MfdMenuId } from './mfdMenus';

/** Navigation map ranges in nautical miles, selected with the RANGE knob. */
export const MAP_RANGES_NM = [2, 5, 10, 20, 40, 80, 160, 320] as const;
const DEFAULT_RANGE_INDEX = MAP_RANGES_NM.indexOf(20);

export interface MfdState {
  /** Group selected with the large FMS knob (or the FPL key). */
  group: MFDPageGroup;
  /** Selected page index, remembered per group. */
  selections: Record<MFDPageGroup, number>;
  /** PROC while a procedure loading page is shown instead of `group`. */
  modal: 'PROC' | null;
  /**
   * A window open over the page, from its bezel key: the Direct-to Window, or the Procedures
   * Window of the PROC key (Pilot's Guide 5.8, Fig. 5-76).
   */
  window: 'DIRECT_TO' | 'PROC' | null;
  /** Group shown before the FPL key opened the flight plan; pressing FPL again returns to it. */
  fplReturnGroup: MFDPageGroup | null;
  mapRangeIndex: number;
}

export const currentGroup = (s: MfdState) => s.modal ?? s.group;
export const currentPage = (s: MfdState): PageInfo =>
  MFD_PAGE_CATALOG[currentGroup(s)][s.selections[currentGroup(s)]];
export const mapRangeNM = (s: MfdState) => MAP_RANGES_NM[s.mapRangeIndex];

const wrap = (value: number, length: number) => (value + length) % length;

export interface MfdOptions {
  /**
   * The root menu for a page, when it depends on the page's state (the Flight Plan Catalog shows
   * the Stored Flight Plan Page's softkeys while a plan is open). Defaults to `PageInfo.menu`;
   * call `softkeys.refresh()` when the answer changes.
   */
  menuFor?: (page: PageInfo) => MfdMenuId | undefined;
}

export function createMfd(
  router: InputRouter,
  actions: MfdMenuActions = {},
  options: MfdOptions = {}
) {
  const store = createStore<MfdState>({
    group: 'MAP',
    selections: { MAP: 0, WPT: 0, AUX: 0, FPL: 0, NRST: 0, PROC: 0 },
    modal: null,
    window: null,
    fplReturnGroup: null,
    mapRangeIndex: DEFAULT_RANGE_INDEX,
  });

  // The FMS knob doesn't scroll through the PROC pages (Pilot's Guide, Procedure Pages).
  const stepGroup = (delta: number) =>
    store.set((s) => {
      if (s.modal) return {};
      const index = MAIN_PAGE_GROUPS.indexOf(s.group);
      return {
        group: MAIN_PAGE_GROUPS[wrap(index + delta, MAIN_PAGE_GROUPS.length)],
        fplReturnGroup: null,
      };
    });

  const stepPage = (delta: number) =>
    store.set((s) => {
      if (s.modal) return {};
      const count = MFD_PAGE_CATALOG[s.group].length;
      return {
        selections: { ...s.selections, [s.group]: wrap(s.selections[s.group] + delta, count) },
      };
    });

  /** FPL key: show the Active Flight Plan page, or go back to the page shown before it. */
  const toggleFpl = () =>
    store.set((s) => {
      if (!s.modal && s.group === 'FPL') {
        return { group: s.fplReturnGroup ?? 'MAP', fplReturnGroup: null };
      }
      return {
        modal: null,
        group: 'FPL',
        selections: { ...s.selections, FPL: 0 },
        fplReturnGroup: s.group === 'FPL' ? s.fplReturnGroup : s.group,
      };
    });

  const toggleDirectTo = () =>
    store.set((s) => ({ window: s.window === 'DIRECT_TO' ? null : 'DIRECT_TO' }));
  const closeWindow = () => store.set({ window: null });

  /**
   * PROC key: opens the Procedures Window, whose options open the loading pages; pressed again it
   * closes the window (Fig. 5-76: "Press the PROC key to view the previous page").
   */
  const toggleProc = () => store.set((s) => ({ window: s.window === 'PROC' ? null : 'PROC' }));
  const closeProc = () => store.set({ modal: null });

  /** Shows a PROC page (Departure, Arrival or Approach Loading) in place of the page group. */
  const openProcedurePage = (id: 'PROC_DEP' | 'PROC_ARR' | 'PROC_APP') =>
    store.set((s) => ({
      modal: 'PROC',
      window: null,
      selections: { ...s.selections, PROC: MFD_PAGE_CATALOG.PROC.findIndex((p) => p.id === id) },
    }));

  /**
   * After a procedure is loaded the Active Flight Plan shows it (inferred from Fig. 5-77, where
   * the loaded approach is shown on the FPL page).
   */
  const showActiveFlightPlan = () =>
    store.set((s) => ({
      modal: null,
      group: 'FPL',
      selections: { ...s.selections, FPL: 0 },
      fplReturnGroup: s.group === 'FPL' ? s.fplReturnGroup : s.group,
    }));

  const stepRange = (delta: number) =>
    store.set((s) => ({
      mapRangeIndex: Math.min(Math.max(s.mapRangeIndex + delta, 0), MAP_RANGES_NM.length - 1),
    }));

  const menus = createMfdMenus(
    deferredNavigation(() => softkeys),
    { ...actions, closeProcedures: closeProc }
  );
  const rootMenu = () => {
    const page = currentPage(store.get());
    const id = options.menuFor ? options.menuFor(page) : page.menu;
    return id ? menus[id] : EMPTY_MENU;
  };
  const softkeys = new SoftkeyMenuSystem(rootMenu);

  // A new page starts at its own root menu.
  let shownPageId = currentPage(store.get()).id;
  store.subscribe(() => {
    const pageId = currentPage(store.get()).id;
    if (pageId === shownPageId) return;
    shownPageId = pageId;
    softkeys.reset();
  });

  // Base input layer: page selection, map range, softkeys, FPL/PROC/Direct-to keys.
  router.push((e) => {
    const step = e.type === 'knobTurn' ? (e.dir === 'inc' ? 1 : -1) : 0;
    if (e.type === 'softkey') {
      softkeys.press(e.index);
      return true;
    }
    if (isKnobTurn(e, 'FMS', 'outer')) {
      stepGroup(step);
      return true;
    }
    if (isKnobTurn(e, 'FMS', 'inner')) {
      stepPage(step);
      return true;
    }
    if (isKnobTurn(e, 'RANGE')) {
      stepRange(step);
      return true;
    }
    if (isKey(e, 'FPL')) {
      toggleFpl();
      return true;
    }
    if (isKey(e, 'PROC')) {
      toggleProc();
      return true;
    }
    if (isKey(e, 'DIRECT')) {
      toggleDirectTo();
      return true;
    }
    return false;
  });

  /** The bezel key whose page is shown, for its annunciator. */
  const activeKey = (s = store.get()): KeyId | null => {
    if (s.window === 'DIRECT_TO') return 'DIRECT';
    if (s.window === 'PROC' || s.modal === 'PROC') return 'PROC';
    return s.group === 'FPL' ? 'FPL' : null;
  };

  return {
    store,
    softkeys,
    stepGroup,
    stepPage,
    toggleFpl,
    toggleProc,
    closeProc,
    openProcedurePage,
    showActiveFlightPlan,
    toggleDirectTo,
    closeWindow,
    stepRange,
    activeKey,
  };
}

export type Mfd = ReturnType<typeof createMfd>;
