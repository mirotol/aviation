import { createStore } from '../core/store';
import { isKey, isKnobTurn, KeyId } from '../core/bezel';
import { InputRouter } from '../core/inputRouter';
import { EMPTY_MENU, SoftkeyMenuSystem } from '../core/softkeys';
import { MAIN_PAGE_GROUPS, MFD_PAGE_CATALOG, MFDPageGroup, PageInfo } from './pageCatalog';

/** Navigation map ranges in nautical miles, selected with the RANGE knob. */
export const MAP_RANGES_NM = [2, 5, 10, 20, 40, 80, 160, 320] as const;
const DEFAULT_RANGE_INDEX = MAP_RANGES_NM.indexOf(20);

export interface MfdState {
  /** Group selected with the FMS knob. */
  group: MFDPageGroup;
  /** Selected page index, remembered per group. */
  selections: Record<MFDPageGroup, number>;
  /** FPL or PROC when opened from its bezel key; shown instead of `group`. */
  modal: MFDPageGroup | null;
  mapRangeIndex: number;
}

export const currentGroup = (s: MfdState) => s.modal ?? s.group;
export const currentPage = (s: MfdState): PageInfo =>
  MFD_PAGE_CATALOG[currentGroup(s)][s.selections[currentGroup(s)]];
export const mapRangeNM = (s: MfdState) => MAP_RANGES_NM[s.mapRangeIndex];

const wrap = (value: number, length: number) => (value + length) % length;

export function createMfd(router: InputRouter) {
  const store = createStore<MfdState>({
    group: 'NAV',
    selections: { NAV: 0, WPT: 0, AUX: 0, NRST: 0, FPL: 0, PROC: 0 },
    modal: null,
    mapRangeIndex: DEFAULT_RANGE_INDEX,
  });

  const stepGroup = (delta: number) =>
    store.set((s) => {
      if (s.modal) return {};
      const index = MAIN_PAGE_GROUPS.indexOf(s.group);
      return { group: MAIN_PAGE_GROUPS[wrap(index + delta, MAIN_PAGE_GROUPS.length)] };
    });

  const stepPage = (delta: number) =>
    store.set((s) => {
      const group = currentGroup(s);
      const count = MFD_PAGE_CATALOG[group].length;
      return { selections: { ...s.selections, [group]: wrap(s.selections[group] + delta, count) } };
    });

  const toggleModal = (modal: MFDPageGroup) =>
    store.set((s) => ({ modal: s.modal === modal ? null : modal }));

  const stepRange = (delta: number) =>
    store.set((s) => ({
      mapRangeIndex: Math.min(Math.max(s.mapRangeIndex + delta, 0), MAP_RANGES_NM.length - 1),
    }));

  const softkeys = new SoftkeyMenuSystem(() => currentPage(store.get()).softkeys ?? EMPTY_MENU);
  store.subscribe(() => softkeys.refresh());

  // Base input layer: page selection, map range, softkeys, FPL/PROC keys.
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
      toggleModal('FPL');
      return true;
    }
    if (isKey(e, 'PROC')) {
      toggleModal('PROC');
      return true;
    }
    return false;
  });

  const activeKey = (s = store.get()): KeyId | null =>
    s.modal === 'FPL' ? 'FPL' : s.modal === 'PROC' ? 'PROC' : null;

  return { store, softkeys, stepGroup, stepPage, toggleModal, stepRange, activeKey };
}

export type Mfd = ReturnType<typeof createMfd>;
