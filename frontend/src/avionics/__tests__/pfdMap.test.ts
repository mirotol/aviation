import { InputRouter } from '../core/inputRouter';
import { BezelEvent } from '../core/bezel';
import { createPfd } from '../pfd/pfd';
import {
  createPfdMap,
  declutter,
  insetMapInhibited,
  PFD_MAP_RANGES_NM,
  pfdMapRangeNM,
} from '../pfd/pfdMap';

const range = (dir: 'inc' | 'dec'): BezelEvent => ({
  type: 'knobTurn',
  display: 'PFD',
  knob: 'RANGE',
  ring: 'outer',
  dir,
});

/** A PFD wired to a PFD map the way cockpit.ts does it. */
function setup() {
  const router = new InputRouter();
  const pfdMap = createPfdMap();
  const pfd = createPfd(router, {
    setMapLayout: pfdMap.setLayout,
    mapLayout: () => pfdMap.store.get().layout,
    cycleMapDetail: pfdMap.cycleDetail,
    mapDetail: () => pfdMap.store.get().detail,
  });
  router.push(pfdMap.handle);
  pfdMap.store.subscribe(() => pfd.softkeys.refresh());
  const press = (index: number) => router.dispatch({ type: 'softkey', display: 'PFD', index });
  const visible = () => pfd.softkeys.store.get().visible;
  return { router, pfdMap, pfd, press, visible };
}

describe('PFD map', () => {
  it('starts with no map at 10 NM and all detail', () => {
    const { pfdMap } = setup();
    expect(pfdMap.store.get()).toMatchObject({ layout: 'OFF', detail: 'ALL' });
    expect(pfdMapRangeNM(pfdMap.store.get())).toBe(10);
  });

  it('selects one layout at a time and lights only its annunciator', () => {
    const { pfdMap, press, visible } = setup();
    const lit = () => visible().map((k) => k?.on ?? false);

    press(1); // Map/HSI
    press(0); // Layout
    expect(lit().slice(0, 4)).toEqual([true, false, false, false]);

    press(1); // Inset Map
    expect(pfdMap.store.get().layout).toBe('INSET');
    expect(lit().slice(0, 4)).toEqual([false, true, false, false]);

    press(2); // HSI Map replaces the inset
    expect(pfdMap.store.get().layout).toBe('HSI');
    expect(lit().slice(0, 4)).toEqual([false, false, true, false]);

    press(0); // Map Off
    expect(pfdMap.store.get().layout).toBe('OFF');
    expect(lit().slice(0, 4)).toEqual([true, false, false, false]);
  });

  it('turns the RANGE knob into map range only while a map is shown', () => {
    const { router, pfdMap } = setup();
    expect(router.dispatch(range('inc'))).toBe(false);
    expect(pfdMapRangeNM(pfdMap.store.get())).toBe(10);

    pfdMap.setLayout('INSET');
    router.dispatch(range('inc'));
    expect(pfdMapRangeNM(pfdMap.store.get())).toBe(20);
    router.dispatch(range('dec'));
    router.dispatch(range('dec'));
    expect(pfdMapRangeNM(pfdMap.store.get())).toBe(5);

    // The HSI Map shares the range, which stops at the ends of the scale.
    pfdMap.setLayout('HSI');
    for (let i = 0; i < 20; i++) router.dispatch(range('dec'));
    expect(pfdMapRangeNM(pfdMap.store.get())).toBe(PFD_MAP_RANGES_NM[0]);
    for (let i = 0; i < 20; i++) router.dispatch(range('inc'));
    expect(pfdMapRangeNM(pfdMap.store.get())).toBe(PFD_MAP_RANGES_NM.at(-1));
  });

  it('steps Detail through All, 3, 2, 1 and shows the level on the softkey', () => {
    const { pfdMap, press, visible } = setup();
    press(1); // Map/HSI
    const detailKey = () => visible()[1];
    expect(detailKey()).toMatchObject({ label: 'Detail', value: 'All' });

    const seen = [];
    for (let i = 0; i < 4; i++) {
      press(1);
      seen.push(detailKey()?.value);
    }
    expect(seen).toEqual(['3', '2', '1', 'All']);
    expect(pfdMap.store.get().detail).toBe('ALL');
  });

  it('declutters land data from level 3 and everything but the flight plan at level 1', () => {
    expect(declutter('ALL')).toEqual({ land: false, aviation: false });
    expect(declutter('3')).toEqual({ land: true, aviation: false });
    expect(declutter('2')).toEqual({ land: true, aviation: false });
    expect(declutter('1')).toEqual({ land: true, aviation: true });
  });

  it('removes the inset in unusual attitudes', () => {
    expect(insetMapInhibited(30, 0)).toBe(false);
    expect(insetMapInhibited(30.5, 0)).toBe(true);
    expect(insetMapInhibited(-20, 0)).toBe(false);
    expect(insetMapInhibited(-20.5, 0)).toBe(true);
    expect(insetMapInhibited(0, 64.9)).toBe(false);
    expect(insetMapInhibited(0, -65)).toBe(true);
  });
});
