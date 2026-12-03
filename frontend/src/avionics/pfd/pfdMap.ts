import { createStore } from '../core/store';
import { BezelEvent, isKnobTurn } from '../core/bezel';
import { MAP_RANGES_NM } from '../mfd/mfd';

/**
 * The PFD map: the Inset Map in the lower left corner, or the HSI Map drawn inside the HSI.
 *
 * Behaviour follows the NXi Pilot's Guide (190-02177-00) and, where Garmin is silent, the
 * Working Title G1000 NXi (`PFD/PFDUserSettings.ts`, `Shared/UI/Menus/MapHSILayoutMenu.ts`,
 * `MapHSIMenu.ts`, `PFD/Components/Overlays/MapInset.tsx`, `PFD/Components/HSI/HSIMap.tsx`):
 * - Map/HSI > Layout > Map Off / Inset Map / HSI Map select the PFD map (Table 1-3; 5.1). The
 *   choices are exclusive: Map Off "removes the PFD map", and TFC Map "replaces" it (confirmed).
 *   The selected layout's softkey annunciator is lit, Map Off's included (from the sim).
 * - No map by default: the default PFD of Figure 2-1 has none (confirmed); Working Title's
 *   default is also Off.
 * - The RANGE knob on the PFD changes the PFD map's range while a map is shown (5.1: "To change
 *   the map range on any map, turn the Joystick"; confirmed). The PFD keeps its own range, apart
 *   from the MFD's, and the Inset and HSI Map share it (from the sim). It uses the MFD map's range
 *   steps, since this cockpit doesn't model all 28 of Garmin's ranges. The 10 NM default is the
 *   range Figure 2-2 shows (inferred).
 * - Map/HSI > Detail steps through the declutter levels All, 3, 2, 1 (Table 1-3, 5.2 "Map
 *   Declutter"; confirmed), and the softkey shows the level (1.4, from the sim for the text).
 * - The Inset Map is removed while pitch is above +30° or below −20°, or bank reaches 65° (2.1
 *   "Unusual Attitudes", 5.10; confirmed).
 *
 * TFC Map (the traffic-only map) is not modelled: there is no traffic system yet.
 */
export type PfdMapLayout = 'OFF' | 'INSET' | 'HSI';

/** Declutter levels, from everything shown to only the active flight plan. */
export type MapDetail = 'ALL' | '3' | '2' | '1';

export interface PfdMapState {
  layout: PfdMapLayout;
  /** Index into PFD_MAP_RANGES_NM. */
  rangeIndex: number;
  detail: MapDetail;
}

export const PFD_MAP_RANGES_NM = MAP_RANGES_NM;
const DEFAULT_RANGE_INDEX = PFD_MAP_RANGES_NM.indexOf(10);
const DETAIL_ORDER: readonly MapDetail[] = ['ALL', '3', '2', '1'];

/** The Detail softkey's value text (Working Title `MapHSIMenu.DECLUTTER_TEXT`). */
export const DETAIL_LABELS: Record<MapDetail, string> = {
  ALL: 'All',
  '3': '3',
  '2': '2',
  '1': '1',
};

export const pfdMapRangeNM = (s: PfdMapState) => PFD_MAP_RANGES_NM[s.rangeIndex];

/** Whether a map (Inset or HSI) is on the PFD, so the RANGE knob acts on it. */
export const pfdMapShown = (s: PfdMapState) => s.layout !== 'OFF';

/**
 * What a declutter level removes (Table 1-3, "Detail"): level 3 removes land data, level 2 also
 * special-use airspace (not drawn here), and level 1 everything but the active flight plan.
 */
export function declutter(detail: MapDetail): { land: boolean; aviation: boolean } {
  return { land: detail !== 'ALL', aviation: detail === '1' };
}

/**
 * Unusual attitudes remove the Inset Map: pitch above +30° or below −20°, or bank of 65° or more
 * (2.1 "Unusual Attitudes"; 5.10). Taking 65° itself as the limit follows "when a 65° bank angle
 * is reached".
 */
export function insetMapInhibited(pitch: number, roll: number): boolean {
  return pitch > 30 || pitch < -20 || Math.abs(roll) >= 65;
}

export function createPfdMap() {
  const store = createStore<PfdMapState>({
    layout: 'OFF',
    rangeIndex: DEFAULT_RANGE_INDEX,
    detail: 'ALL',
  });

  const stepRange = (delta: number) =>
    store.set((s) => ({
      rangeIndex: Math.min(Math.max(s.rangeIndex + delta, 0), PFD_MAP_RANGES_NM.length - 1),
    }));

  return {
    store,
    setLayout: (layout: PfdMapLayout) => store.set({ layout }),
    stepRange,
    cycleDetail: () =>
      store.set((s) => ({
        detail: DETAIL_ORDER[(DETAIL_ORDER.indexOf(s.detail) + 1) % DETAIL_ORDER.length],
      })),
    /**
     * PFD input layer: the RANGE knob zooms the shown map (clockwise out). Without a map the knob
     * is left to lower layers.
     */
    handle(e: BezelEvent): boolean {
      if (!isKnobTurn(e, 'RANGE') || !pfdMapShown(store.get())) return false;
      stepRange(e.dir === 'inc' ? 1 : -1);
      return true;
    },
  };
}

export type PfdMap = ReturnType<typeof createPfdMap>;
