import { InputRouter } from '../core/inputRouter';
import { BezelEvent, DisplayId, KeyId } from '../core/bezel';
import { createPfd } from '../pfd/pfd';
import { createMfd, currentGroup, currentPage, mapRangeNM } from '../mfd/mfd';
import { MAIN_PAGE_GROUPS, MFD_PAGE_CATALOG, MFDPageGroup } from '../mfd/pageCatalog';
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

  it('shows the NXi root softkeys in slot order', () => {
    const pfd = createPfd(new InputRouter());
    expect(labels(pfd.softkeys.store.get().visible)).toEqual([
      '',
      'Map/HSI',
      'TFC Map',
      'PFD Opt',
      'OBS',
      'CDI',
      'ADF/DME',
      'XPDR',
      'Ident',
      'Tmr/Ref',
      'Nearest',
      'Alerts',
    ]);
  });

  it('walks the Map/HSI and Layout sub-menus and backs out one level at a time', () => {
    const router = new InputRouter();
    const pfd = createPfd(router);
    const press = (index: number) => router.dispatch({ type: 'softkey', display: 'PFD', index });
    const visible = () => labels(pfd.softkeys.store.get().visible);

    press(1); // Map/HSI
    expect(visible()).toEqual([
      'Layout',
      'Detail',
      'Traffic',
      'Topo',
      'Rel Ter',
      'NEXRAD',
      'METAR',
      'Lightning',
      '',
      '',
      'Back',
      'Alerts',
    ]);
    press(0); // Layout
    expect(visible().slice(0, 4)).toEqual(['Map Off', 'Inset Map', 'HSI Map', 'TFC Map']);
    press(10);
    expect(visible()[0]).toBe('Layout');
    press(10);
    expect(pfd.softkeys.store.get().stack).toHaveLength(0);
  });

  it('PFD Opt > STD Baro sets standard pressure; XPDR > Code shows the digits', () => {
    const router = new InputRouter();
    const standardBaro = jest.fn();
    const pfd = createPfd(router, { standardBaro });
    const press = (index: number) => router.dispatch({ type: 'softkey', display: 'PFD', index });
    const visible = () => labels(pfd.softkeys.store.get().visible);

    press(3); // PFD Opt
    expect(visible()).toEqual([
      'SVT',
      '',
      'Wind',
      'DME',
      'Bearing 1',
      '',
      'Bearing 2',
      '',
      'ALT Units',
      'STD Baro',
      'Back',
      'Alerts',
    ]);
    press(9);
    expect(standardBaro).toHaveBeenCalled();

    pfd.softkeys.reset();
    press(7); // XPDR
    expect(visible().slice(2, 9)).toEqual(['Standby', 'On', 'ALT', '', 'VFR', 'Code', 'Ident']);
    press(7); // Code
    expect(visible()).toEqual([
      '0',
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
      'Ident',
      'BKSP',
      'Back',
      'Alerts',
    ]);
  });

  it('OBS toggles OBS mode and lights its annunciator once the root menu refreshes', () => {
    const router = new InputRouter();
    let obs = false;
    const toggleObs = jest.fn(() => {
      obs = !obs;
    });
    const pfd = createPfd(router, { toggleObs, obsActive: () => obs });
    const obsKey = () => pfd.softkeys.store.get().visible[4];

    expect(obsKey()).toMatchObject({ label: 'OBS', on: false });
    router.dispatch({ type: 'softkey', display: 'PFD', index: 4 });
    expect(toggleObs).toHaveBeenCalledTimes(1);
    pfd.softkeys.refresh();
    expect(obsKey()).toMatchObject({ label: 'OBS', on: true });
  });

  it('OBS becomes SUSP, lit, past the missed approach point, and SUSP resumes sequencing', () => {
    const router = new InputRouter();
    let suspended = true;
    let obs = false;
    const resumeSequencing = jest.fn(() => {
      suspended = false;
    });
    const toggleObs = jest.fn();
    const pfd = createPfd(router, {
      toggleObs,
      obsActive: () => obs,
      suspendedAtMap: () => suspended,
      resumeSequencing,
    });
    const slot4 = () => pfd.softkeys.store.get().visible[4];

    expect(slot4()).toMatchObject({ label: 'SUSP', on: true });
    router.dispatch({ type: 'softkey', display: 'PFD', index: 4 });
    expect(resumeSequencing).toHaveBeenCalledTimes(1);
    expect(toggleObs).not.toHaveBeenCalled();
    pfd.softkeys.refresh();
    expect(slot4()).toMatchObject({ label: 'OBS', on: false });

    // OBS mode keeps its own key, even past the MAP.
    suspended = true;
    obs = true;
    pfd.softkeys.refresh();
    expect(slot4()).toMatchObject({ label: 'OBS', on: true });
  });

  it('CDI (slot 5) cycles the navigation source', () => {
    const router = new InputRouter();
    const cycleCdi = jest.fn();
    const pfd = createPfd(router, { cycleCdi });
    expect(pfd.softkeys.store.get().visible[5]).toMatchObject({ label: 'CDI' });
    router.dispatch({ type: 'softkey', display: 'PFD', index: 5 });
    expect(cycleCdi).toHaveBeenCalledTimes(1);
  });

  it('PFD Opt > Bearing 1 (slot 4) and Bearing 2 (slot 6) cycle their pointer', () => {
    const router = new InputRouter();
    const cycleBearing = jest.fn();
    const pfd = createPfd(router, { cycleBearing });
    const press = (index: number) => router.dispatch({ type: 'softkey', display: 'PFD', index });
    press(3); // PFD Opt
    const visible = pfd.softkeys.store.get().visible;
    expect(visible[4]).toMatchObject({ label: 'Bearing 1' });
    expect(visible[6]).toMatchObject({ label: 'Bearing 2' });
    press(4);
    press(6);
    press(6);
    expect(cycleBearing.mock.calls).toEqual([[0], [1], [1]]);
    // The menu stays open, so the key can be pressed again to step through the sources.
    expect(labels(pfd.softkeys.store.get().visible)[4]).toBe('Bearing 1');
  });

  it('PFD Opt > Wind selects each option and Off, lighting only the selected softkey', () => {
    const router = new InputRouter();
    const pfd = createPfd(router);
    const press = (index: number) => router.dispatch({ type: 'softkey', display: 'PFD', index });
    const visible = () => pfd.softkeys.store.get().visible;
    const lit = () => visible().flatMap((k) => (k?.on ? [k.label] : []));

    expect(pfd.store.get().windOption).toBe('OFF');
    press(3); // PFD Opt
    press(2); // Wind
    expect(labels(visible())).toEqual([
      '',
      'Off',
      'Option 1',
      'Option 2',
      'Option 3',
      '',
      '',
      '',
      '',
      '',
      'Back',
      'Alerts',
    ]);
    expect(lit()).toEqual(['Off']);

    const cases = [
      [2, 'OPTION_1', 'Option 1'],
      [3, 'OPTION_2', 'Option 2'],
      [4, 'OPTION_3', 'Option 3'],
      [1, 'OFF', 'Off'],
    ] as const;
    for (const [slot, option, label] of cases) {
      press(slot);
      expect(pfd.store.get().windOption).toBe(option);
      expect(lit()).toEqual([label]);
      expect(pfd.softkeys.store.get().stack).toHaveLength(2); // stays in the Wind menu
    }

    press(4); // Option 3, then back out and in again: the selection is kept
    press(10);
    expect(labels(visible())[2]).toBe('Wind');
    press(2);
    expect(lit()).toEqual(['Option 3']);
  });
});

describe('MFD', () => {
  const groupAndPage = (mfd: ReturnType<typeof createMfd>) =>
    `${currentGroup(mfd.store.get())} ${currentPage(mfd.store.get()).name}`;

  it('cycles Map, WPT, Aux, FPL and NRST with the large FMS knob and pages with the small one', () => {
    const router = new InputRouter();
    const mfd = createMfd(router);
    const groups = [mfd.store.get().group];
    for (let i = 0; i < 5; i++) {
      router.dispatch(fms('outer'));
      groups.push(mfd.store.get().group);
    }
    expect(groups).toEqual(['MAP', 'WPT', 'AUX', 'FPL', 'NRST', 'MAP']);

    router.dispatch(fms('outer', 'dec')); // NRST
    router.dispatch(fms('inner'));
    expect(groupAndPage(mfd)).toBe('NRST Nearest Intersections');
  });

  it('lists the NXi pages of each group', () => {
    const names = (group: MFDPageGroup) => MFD_PAGE_CATALOG[group].map((p) => p.name);
    expect(names('MAP')).toEqual([
      'Navigation Map',
      'IFR/VFR Charts',
      'Traffic Map',
      'Weather Data Link',
      'TAWS-B',
    ]);
    expect(names('FPL')).toEqual(['Active Flight Plan', 'Flight Plan Catalog']);
    expect(names('PROC')).toEqual(['Departure Loading', 'Arrival Loading', 'Approach Loading']);
    expect(MAIN_PAGE_GROUPS).not.toContain('PROC');
  });

  it('remembers the selected page per group', () => {
    const router = new InputRouter();
    const mfd = createMfd(router);
    router.dispatch(fms('inner')); // Map page 2
    router.dispatch(fms('outer')); // WPT
    router.dispatch(fms('outer', 'dec')); // back to Map
    expect(groupAndPage(mfd)).toBe('MAP IFR/VFR Charts');
  });

  it('opens the Active Flight Plan with the FPL key and returns with it', () => {
    const router = new InputRouter();
    const mfd = createMfd(router);
    router.dispatch(fms('outer')); // WPT
    router.dispatch(key('MFD', 'FPL'));
    expect(groupAndPage(mfd)).toBe('FPL Active Flight Plan');
    expect(mfd.activeKey()).toBe('FPL');

    router.dispatch(fms('inner')); // the small knob reaches the catalog
    expect(groupAndPage(mfd)).toBe('FPL Flight Plan Catalog');

    router.dispatch(key('MFD', 'FPL'));
    expect(groupAndPage(mfd)).toBe('WPT Airport Information');
    expect(mfd.activeKey()).toBeNull();

    // A second FPL press always starts on the Active Flight Plan page.
    router.dispatch(key('MFD', 'FPL'));
    expect(groupAndPage(mfd)).toBe('FPL Active Flight Plan');
  });

  it('opens the Procedures Window with the PROC key, and closes it with a second press', () => {
    const router = new InputRouter();
    const mfd = createMfd(router);
    router.dispatch(key('MFD', 'PROC'));
    expect(mfd.store.get().window).toBe('PROC');
    expect(mfd.activeKey()).toBe('PROC');
    expect(groupAndPage(mfd)).toBe('MAP Navigation Map');

    router.dispatch(key('MFD', 'PROC'));
    expect(mfd.store.get().window).toBeNull();
    expect(mfd.activeKey()).toBeNull();
  });

  it('opens PROC pages only from the Procedures Window, where the FMS knob does not scroll them', () => {
    const router = new InputRouter();
    const mfd = createMfd(router);
    router.dispatch(key('MFD', 'PROC'));
    mfd.openProcedurePage('PROC_APP'); // Select Approach
    expect(groupAndPage(mfd)).toBe('PROC Approach Loading');
    expect(mfd.store.get().window).toBeNull();
    expect(mfd.activeKey()).toBe('PROC');

    router.dispatch(fms('inner'));
    router.dispatch(fms('outer'));
    expect(groupAndPage(mfd)).toBe('PROC Approach Loading');

    router.dispatch({ type: 'softkey', display: 'MFD', index: 10 }); // Go Back
    expect(groupAndPage(mfd)).toBe('MAP Navigation Map');
  });

  it('shows the Navigation Map softkeys and their sub-menus', () => {
    const router = new InputRouter();
    const mfd = createMfd(router);
    const press = (index: number) => router.dispatch({ type: 'softkey', display: 'MFD', index });
    const visible = () => labels(mfd.softkeys.store.get().visible);

    expect(visible()).toEqual([
      'Engine',
      '',
      'Map Opt',
      '',
      '',
      '',
      '',
      '',
      '',
      'Detail',
      'Charts',
      'Checklist',
    ]);

    press(2); // Map Opt
    expect(visible()).toEqual([
      'Traffic',
      '',
      'Inset',
      'TER',
      'AWY Off',
      '',
      'NEXRAD',
      'XM LTNG',
      'METAR',
      'Legend',
      'Back',
      '',
    ]);
    press(10);

    press(0); // Engine
    expect(visible().slice(0, 3)).toEqual(['Engine', 'Lean', 'System']);
    press(2); // System swaps the EIS menu
    expect(visible()[7]).toBe('GAL REM');
    press(10); // Back to the page root
    expect(visible()[2]).toBe('Map Opt');
  });

  it('returns to the page root menu when the page changes', () => {
    const router = new InputRouter();
    const mfd = createMfd(router);
    router.dispatch({ type: 'softkey', display: 'MFD', index: 2 }); // Map Opt
    router.dispatch(fms('outer')); // WPT - Airport Information
    expect(mfd.softkeys.store.get().stack).toHaveLength(0);
    router.dispatch(fms('inner', 'dec')); // User Waypoint Information has no softkeys
    expect(labels(mfd.softkeys.store.get().visible).every((l) => l === '')).toBe(true);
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
