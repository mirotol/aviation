import { InputRouter } from '../core/inputRouter';
import { BezelEvent, DisplayId, KeyId } from '../core/bezel';
import { createPfd } from '../pfd/pfd';
import { createMfd, currentPage, mapRangeNM } from '../mfd/mfd';
import { createDisplaySettings } from '../displaySettings';
import { createSetupMenu, nextField } from '../pfd/setupMenu';

const key = (display: DisplayId, k: KeyId): BezelEvent => ({ type: 'key', display, key: k });
const fms = (ring: 'outer' | 'inner', dir: 'inc' | 'dec' = 'inc'): BezelEvent => ({
  type: 'knobTurn',
  display: 'MFD',
  knob: 'FMS',
  ring,
  dir,
});
const labels = (visible: readonly ({ label: string } | null)[]) =>
  visible.map((k) => k?.label ?? '');

describe('PFD', () => {
  it('toggles bezel-key windows and reports the lit key', () => {
    const router = new InputRouter();
    const pfd = createPfd(router);

    router.dispatch(key('PFD', 'MENU'));
    expect(pfd.store.get().menu).toBe('SETUP');
    expect(pfd.activeKey()).toBe('MENU');

    router.dispatch(key('PFD', 'DIRECT'));
    expect(pfd.store.get().menu).toBe('DIRECT_TO');

    router.dispatch(key('PFD', 'DIRECT'));
    expect(pfd.store.get().menu).toBeNull();
    expect(pfd.activeKey()).toBeNull();
  });

  it('opens the PFD softkey sub-menu and goes back', () => {
    const router = new InputRouter();
    const pfd = createPfd(router);
    expect(labels(pfd.softkeys.store.get().visible)).toEqual([
      'INSET',
      '',
      '',
      '',
      '',
      'PFD',
      '',
      '',
      '',
      '',
      '',
      'ALERTS',
    ]);

    router.dispatch({ type: 'softkey', display: 'PFD', index: 5 });
    expect(labels(pfd.softkeys.store.get().visible)).toEqual([
      '',
      'METRIC',
      'DFLTS',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      'BACK',
      'ALERTS',
    ]);

    router.dispatch({ type: 'softkey', display: 'PFD', index: 10 });
    expect(pfd.softkeys.store.get().stack).toHaveLength(0);
  });
});

describe('MFD', () => {
  it('cycles page groups with the large FMS knob and pages with the small one', () => {
    const router = new InputRouter();
    const mfd = createMfd(router);

    router.dispatch(fms('outer'));
    expect(mfd.store.get().group).toBe('WPT');
    router.dispatch(fms('outer', 'dec'));
    router.dispatch(fms('outer', 'dec'));
    expect(mfd.store.get().group).toBe('NRST');

    router.dispatch(fms('inner'));
    expect(currentPage(mfd.store.get()).name).toBe('Nearest Intersections');
  });

  it('remembers the selected page per group', () => {
    const router = new InputRouter();
    const mfd = createMfd(router);
    router.dispatch(fms('inner')); // NAV page 2
    router.dispatch(fms('outer')); // WPT
    router.dispatch(fms('outer', 'dec')); // back to NAV
    expect(currentPage(mfd.store.get()).name).toBe('Traffic Map');
  });

  it('opens FPL over the current group and blocks group changes while open', () => {
    const router = new InputRouter();
    const mfd = createMfd(router);
    router.dispatch(key('MFD', 'FPL'));
    expect(currentPage(mfd.store.get()).name).toBe('Active Flight Plan');
    expect(mfd.activeKey()).toBe('FPL');

    router.dispatch(fms('outer'));
    expect(mfd.store.get().group).toBe('NAV');

    router.dispatch(key('MFD', 'FPL'));
    expect(mfd.store.get().modal).toBeNull();
  });

  it('shows the current page softkeys', () => {
    const router = new InputRouter();
    const mfd = createMfd(router);
    expect(labels(mfd.softkeys.store.get().visible).slice(0, 3)).toEqual([
      'TRAFFIC',
      'TOPO',
      'TERRAIN',
    ]);
    router.dispatch(fms('outer')); // WPT - Airport Information
    expect(labels(mfd.softkeys.store.get().visible).slice(0, 2)).toEqual(['INFO', 'DP']);
  });

  it('steps the map range within limits', () => {
    const router = new InputRouter();
    const mfd = createMfd(router);
    const range = (dir: 'inc' | 'dec') =>
      router.dispatch({ type: 'knobTurn', display: 'MFD', knob: 'RANGE', ring: 'outer', dir });

    expect(mapRangeNM(mfd.store.get())).toBe(20);
    range('inc');
    expect(mapRangeNM(mfd.store.get())).toBe(40);
    for (let i = 0; i < 10; i++) range('dec');
    expect(mapRangeNM(mfd.store.get())).toBe(2);
  });
});

describe('PFD Setup Menu', () => {
  it('skips brightness fields in AUTO mode', () => {
    expect(nextField('PFD_MODE', 'inc', 'AUTO', 'AUTO')).toBe('MFD_MODE');
    expect(nextField('PFD_MODE', 'inc', 'MANUAL', 'AUTO')).toBe('PFD_BRIGHT');
    expect(nextField('PFD_MODE', 'dec', 'AUTO', 'MANUAL')).toBe('MFD_BRIGHT');
  });

  it('switches to MANUAL and adjusts the level within 20–100%', () => {
    const settings = createDisplaySettings();
    const close = jest.fn();
    const setup = createSetupMenu(settings, close);
    const turn = (ring: 'outer' | 'inner', dir: 'inc' | 'dec') =>
      setup.handle({ type: 'knobTurn', display: 'PFD', knob: 'FMS', ring, dir });

    turn('inner', 'inc'); // PFD mode -> MANUAL
    expect(settings.store.get().PFD.mode).toBe('MANUAL');

    turn('outer', 'inc'); // focus PFD brightness
    expect(setup.store.get().focus).toBe('PFD_BRIGHT');

    turn('inner', 'inc'); // already at 100%
    turn('inner', 'dec');
    expect(settings.store.get().PFD.level).toBe(99);

    for (let i = 0; i < 100; i++) turn('inner', 'dec');
    expect(settings.store.get().PFD.level).toBe(20);

    setup.handle(key('PFD', 'CLR'));
    expect(close).toHaveBeenCalled();
  });
});
