import { BezelEvent, KeyId } from '../core/bezel';
import { InputRouter } from '../core/inputRouter';
import {
  CATALOG_CAPACITY,
  CATALOG_STORAGE_KEY,
  CatalogStorage,
  createFlightPlanCatalog,
  flightPlanName,
  totalDistanceNm,
} from '../fms/flightPlanCatalog';
import { createFlightPlanCatalogPage } from '../mfd/flightPlanCatalogPage';
import { createActiveFlightPlanPageMenu } from '../mfd/activeFlightPlanPageMenu';
import { createConfirm, createPageMenu } from '../mfd/pageMenu';
import { createMfd } from '../mfd/mfd';
import { NavPoint } from '../../providers/WebSocketContext';

const wp = (ident: string, latitude: number, longitude = 25): NavPoint => ({
  ident,
  type: 'small_airport',
  latitude,
  longitude,
});
const A = wp('EFHK', 60);
const B = wp('EFTU', 61);
const C = wp('EFRO', 62);

/** An in-memory stand-in for localStorage. */
function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  const storage: CatalogStorage = {
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v;
    },
  };
  return { storage, data };
}

const key = (k: KeyId): BezelEvent => ({ type: 'key', display: 'MFD', key: k });
const push: BezelEvent = { type: 'knobPush', display: 'MFD', knob: 'FMS' };
const turn = (ring: 'outer' | 'inner', dir: 'inc' | 'dec' = 'inc'): BezelEvent => ({
  type: 'knobTurn',
  display: 'MFD',
  knob: 'FMS',
  ring,
  dir,
});
const labels = (visible: readonly ({ label: string } | null)[]) =>
  visible.map((k) => k?.label ?? '');

describe('flight plan catalog store', () => {
  it('names plans departure / destination and sums their legs', () => {
    expect(flightPlanName({ waypoints: [A, B, C] })).toBe('EFHK / EFRO');
    expect(flightPlanName({ waypoints: [A] })).toBe('EFHK / ______');
    expect(flightPlanName(null)).toBe('______ / ______');
    // One degree of latitude is 60 NM.
    expect(totalDistanceNm([A, B, C])).toBeCloseTo(120, 0);
    expect(totalDistanceNm([A])).toBe(0);
  });

  it('stores in the first empty location, up to 99 plans', () => {
    const catalog = createFlightPlanCatalog();
    expect(catalog.add([A, B])).toBe(1);
    expect(catalog.add([B, C])).toBe(2);
    catalog.remove(1);
    expect(catalog.firstEmpty()).toBe(1);
    expect(catalog.add([C, A])).toBe(1);
    expect(catalog.add([])).toBeNull();
    for (let i = catalog.used(); i < CATALOG_CAPACITY; i++) catalog.add([A, B]);
    expect(catalog.used()).toBe(99);
    expect(catalog.add([A, B])).toBeNull();
    expect(catalog.copy(1)).toBeNull();
  });

  it('activates a copy, inverted on request, leaving the stored plan unchanged', () => {
    const catalog = createFlightPlanCatalog();
    catalog.add([A, B, C]);
    const inverted = catalog.waypointsToActivate(1, true);
    expect(inverted?.map((p) => p.ident)).toEqual(['EFRO', 'EFTU', 'EFHK']);
    inverted?.push(A);
    expect(catalog.get(1)?.waypoints.map((p) => p.ident)).toEqual(['EFHK', 'EFTU', 'EFRO']);
    expect(catalog.waypointsToActivate(1)?.map((p) => p.ident)).toEqual(['EFHK', 'EFTU', 'EFRO']);
    expect(catalog.waypointsToActivate(2)).toBeNull();
  });

  it('copies, edits, deletes and deletes all', () => {
    const catalog = createFlightPlanCatalog();
    catalog.add([A, B]);
    expect(catalog.copy(1)).toBe(2);
    catalog.update(2, [A, C]);
    expect(flightPlanName(catalog.get(2))).toBe('EFHK / EFRO');
    expect(flightPlanName(catalog.get(1))).toBe('EFHK / EFTU');
    catalog.update(2, []);
    expect(catalog.get(2)).toBeNull();
    catalog.remove(1);
    expect(catalog.used()).toBe(0);
    catalog.add([A, B]);
    catalog.add([B, C]);
    catalog.removeAll();
    expect(catalog.used()).toBe(0);
  });

  it('seeds an empty storage once and persists every change', () => {
    const { storage, data } = memoryStorage();
    const seeded = createFlightPlanCatalog({
      storage,
      seed: [
        [A, B],
        [B, C],
      ],
    });
    expect(seeded.used()).toBe(2);
    expect(data[CATALOG_STORAGE_KEY]).toBeDefined();

    seeded.remove(1);
    seeded.add([C, A, B]);
    // A reload reads what was stored, without seeding again.
    const reloaded = createFlightPlanCatalog({ storage, seed: [[A, B]] });
    expect(flightPlanName(reloaded.get(1))).toBe('EFRO / EFTU');
    expect(flightPlanName(reloaded.get(2))).toBe('EFTU / EFRO');
    expect(reloaded.used()).toBe(2);

    reloaded.removeAll();
    expect(createFlightPlanCatalog({ storage, seed: [[A, B]] }).used()).toBe(0);
  });

  it('ignores unreadable or invalid stored data', () => {
    const broken = memoryStorage({ [CATALOG_STORAGE_KEY]: '{not json' });
    expect(createFlightPlanCatalog({ storage: broken.storage, seed: [[A, B]] }).used()).toBe(0);

    const invalid = memoryStorage({
      [CATALOG_STORAGE_KEY]: JSON.stringify({
        plans: [
          { number: 3, waypoints: [A, B] },
          { number: 120, waypoints: [A] },
          { number: 4, waypoints: [{ ident: 'X' }] },
        ],
      }),
    });
    const catalog = createFlightPlanCatalog({ storage: invalid.storage });
    expect(catalog.used()).toBe(1);
    expect(flightPlanName(catalog.get(3))).toBe('EFHK / EFTU');
  });

  it('keeps working when the storage throws', () => {
    const storage: CatalogStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('full');
      },
    };
    const catalog = createFlightPlanCatalog({ storage, seed: [[A, B]] });
    expect(catalog.used()).toBe(1);
    expect(catalog.add([B, C])).toBe(2);
  });
});

describe('page menu and confirmation window', () => {
  it('opens on MENU, skips dimmed options, selects with ENT and closes with CLR', () => {
    const chosen: string[] = [];
    const menu = createPageMenu(() => [
      { label: 'One', enabled: true, select: () => chosen.push('one') },
      { label: 'Two', enabled: false, select: () => chosen.push('two') },
      { label: 'Three', enabled: true, select: () => chosen.push('three') },
    ]);
    expect(menu.handle(key('ENT'))).toBe(false);
    expect(menu.handle(key('MENU'))).toBe(true);
    expect(menu.store.get().index).toBe(0);
    menu.handle(turn('outer'));
    expect(menu.store.get().index).toBe(2);
    menu.handle(turn('outer')); // stops at the last option
    expect(menu.store.get().index).toBe(2);
    menu.handle(key('ENT'));
    expect(chosen).toEqual(['three']);
    expect(menu.isOpen()).toBe(false);
    menu.handle(key('MENU'));
    menu.handle(key('CLR'));
    expect(menu.isOpen()).toBe(false);
  });

  it('runs the request on OK and cancels on CANCEL or CLR', () => {
    const confirm = createConfirm();
    let runs = 0;
    confirm.ask('Delete?', () => runs++);
    expect(confirm.store.get()).toMatchObject({ message: 'Delete?', ok: true });
    confirm.handle(turn('outer')); // CANCEL
    confirm.handle(key('ENT'));
    expect(runs).toBe(0);
    confirm.ask('Delete?', () => runs++);
    confirm.handle(key('CLR'));
    expect(runs).toBe(0);
    confirm.ask('Delete?', () => runs++);
    confirm.handle(key('ENT'));
    expect(runs).toBe(1);
    expect(confirm.isOpen()).toBe(false);
  });
});

describe('Flight Plan Catalog Page', () => {
  const setup = (inFlight = false) => {
    const catalog = createFlightPlanCatalog();
    catalog.add([A, B, C]);
    catalog.add([B, C]);
    const activated: string[][] = [];
    const page = createFlightPlanCatalogPage({
      catalog,
      activate: (waypoints) => activated.push(waypoints.map((p) => p.ident)),
      search: async (ident) => [wp(ident, 63)],
      inFlight: () => inFlight,
    });
    const router = new InputRouter();
    const mfd = createMfd(router);
    router.push(page.handle);
    return { catalog, page, router, mfd, activated, send: (e: BezelEvent) => router.dispatch(e) };
  };

  it('moves the cursor over the 99 locations with either FMS knob, stopping at the ends', () => {
    const { page, send, mfd } = setup();
    const pageBefore = mfd.store.get();
    send(turn('inner')); // cursor off: the FMS knob changes pages
    expect(mfd.store.get()).not.toBe(pageBefore);

    send(push);
    expect(page.store.get().cursor).toBe(true);
    send(turn('outer', 'dec'));
    expect(page.store.get().selected).toBe(1);
    send(turn('outer'));
    send(turn('inner'));
    expect(page.store.get().selected).toBe(3);
    for (let i = 0; i < 120; i++) send(turn('outer'));
    expect(page.store.get().selected).toBe(99);
    send(push);
    expect(page.store.get().cursor).toBe(false);
  });

  it('activates on ENT twice then OK, and inverts from the softkey action', () => {
    const { page, send, activated } = setup();
    send(push);
    send(key('ENT'));
    expect(page.store.get().choice).toBe('activate');
    send(key('ENT'));
    expect(page.confirm.store.get().message).toBe('Activate stored flight plan?');
    send(key('ENT'));
    expect(activated).toEqual([['EFHK', 'EFTU', 'EFRO']]);

    page.askInvert();
    expect(page.confirm.store.get().message).toBe('Invert and activate stored flight plan?');
    send(key('CLR'));
    expect(activated).toHaveLength(1);
    page.askInvert();
    send(key('ENT'));
    expect(activated[1]).toEqual(['EFRO', 'EFTU', 'EFHK']);
  });

  it('deletes the highlighted plan with CLR, copies, and deletes all only on the ground', () => {
    const { page, send, catalog } = setup();
    send(push);
    send(turn('outer')); // plan 2
    send(key('CLR'));
    expect(page.confirm.store.get().message).toBe('Delete flight plan 2?');
    send(key('ENT'));
    expect(catalog.get(2)).toBeNull();

    send(turn('outer', 'dec')); // plan 1
    page.askCopy();
    expect(page.confirm.store.get().message).toBe('Copy to flight plan 2?');
    send(key('ENT'));
    expect(flightPlanName(catalog.get(2))).toBe('EFHK / EFRO');

    send(key('MENU'));
    const option = (label: string) => page.pageMenu.options().find((o) => o.label === label);
    expect(page.pageMenu.options().map((o) => o.label)).toEqual([
      'Create New Flight Plan',
      'Activate Flight Plan',
      'Invert & Activate FPL?',
      'Edit Flight Plan',
      'Copy Flight Plan',
      'Delete Flight Plan',
      'Delete All',
      'Import Flight Plan',
      'Export Flight Plan',
    ]);
    expect(option('Import Flight Plan')?.enabled).toBe(false);
    for (let i = 0; i < 6; i++) send(turn('outer'));
    expect(page.pageMenu.store.get().index).toBe(6); // Delete All
    send(key('ENT'));
    expect(page.confirm.store.get().message).toBe('Delete all flight plans?');
    send(key('ENT'));
    expect(catalog.used()).toBe(0);
  });

  it("dims 'Delete All' in flight and does nothing on an empty location", () => {
    const { page, send, activated } = setup(true);
    expect(page.pageMenu.options().find((o) => o.label === 'Delete All')?.enabled).toBe(false);
    send(push);
    for (let i = 0; i < 5; i++) send(turn('outer')); // plan 6: empty
    send(key('ENT'));
    expect(page.store.get().choice).toBeNull();
    send(key('CLR'));
    page.askActivate();
    expect(page.confirm.isOpen()).toBe(false);
    expect(activated).toEqual([]);
  });

  it('opens the Stored Flight Plan Page for editing and adds waypoints to the stored plan', async () => {
    const { page, send, catalog } = setup();
    send(push);
    send(key('ENT'));
    send(turn('outer')); // EDIT
    expect(page.store.get().choice).toBe('edit');
    send(key('ENT'));
    const editing = page.store.get().editing;
    expect(editing?.number).toBe(1);
    expect(editing?.editor.store.get().cursorActive).toBe(true);

    // Enter "X" ahead of the destination: line 2 is the empty enroute line.
    send(turn('outer'));
    send(turn('outer'));
    send(turn('inner')); // waypoint window
    send(turn('inner', 'dec')); // ' ' → '9'
    for (let i = 0; i < 12; i++) send(turn('inner', 'dec')); // back to 'X'
    await Promise.resolve();
    await Promise.resolve();
    send(key('ENT'));
    expect(catalog.get(1)?.waypoints.map((p) => p.ident)).toEqual(['EFHK', 'EFTU', 'X', 'EFRO']);

    send(push); // exits the Stored Flight Plan Page
    expect(page.store.get().editing).toBeNull();
    expect(page.store.get().cursor).toBe(true);
  });

  it('creates a new plan in the first empty location', async () => {
    const { page, send, catalog } = setup();
    page.newPlan();
    expect(page.store.get().editing?.number).toBe(3);
    expect(catalog.get(3)).toBeNull();
    send(turn('inner')); // origin: waypoint window
    for (let i = 0; i < 5; i++) send(turn('inner')); // 'E'
    await Promise.resolve();
    await Promise.resolve();
    send(key('ENT'));
    expect(flightPlanName(catalog.get(3))).toBe('E / ______');
    send(key('CLR')); // nothing to cancel: back to the catalog
    expect(page.store.get().editing).toBeNull();
    expect(page.store.get().selected).toBe(3);
  });

  it('closes everything when the page is hidden', () => {
    const { page, send } = setup();
    send(push);
    send(key('CLR'));
    page.pageHidden();
    expect(page.confirm.isOpen()).toBe(false);
    expect(page.store.get()).toMatchObject({ cursor: false, choice: null, editing: null });
  });
});

describe('catalog softkeys', () => {
  it('shows the Fig. 5-62 softkeys on the catalog, and the stored-plan keys while editing', () => {
    let editing = false;
    const calls: string[] = [];
    const router = new InputRouter();
    const mfd = createMfd(
      router,
      {
        newFlightPlan: () => calls.push('new'),
        activateStoredFlightPlan: () => calls.push('activate'),
        invertStoredFlightPlan: () => calls.push('invert'),
        editStoredFlightPlan: () => calls.push('edit'),
        copyStoredFlightPlan: () => calls.push('copy'),
        deleteStoredFlightPlan: () => calls.push('delete'),
      },
      {
        menuFor: (page) => (page.id === 'FPL_CATALOG' && editing ? 'storedFlightPlan' : page.menu),
      }
    );
    router.dispatch(key('FPL'));
    router.dispatch(turn('inner')); // Flight Plan Catalog
    expect(labels(mfd.softkeys.store.get().visible)).toEqual([
      'Engine',
      '',
      'Map Opt',
      'New',
      'Activate',
      'Invert',
      'Edit',
      'Copy',
      'Delete',
      'Import',
      'Export',
      'Checklist',
    ]);
    for (const index of [3, 4, 5, 6, 7, 8]) {
      router.dispatch({ type: 'softkey', display: 'MFD', index });
    }
    expect(calls).toEqual(['new', 'activate', 'invert', 'edit', 'copy', 'delete']);

    editing = true;
    mfd.softkeys.reset();
    expect(labels(mfd.softkeys.store.get().visible)[3]).toBe('');
    expect(labels(mfd.softkeys.store.get().visible)[2]).toBe('Map Opt');
  });
});

describe('Active Flight Plan Page Menu', () => {
  it('stores the active plan in the catalog and deletes it after OK', () => {
    const catalog = createFlightPlanCatalog();
    let plan: NavPoint[] | null = [A, B];
    const menu = createActiveFlightPlanPageMenu({
      catalog,
      flightPlan: () => ({ waypoints: plan, approach: null, activeIndex: 1, directTo: null }),
      selectedPlanIndex: () => null,
      activateLeg: jest.fn(),
      clearPlan: () => {
        plan = null;
      },
    });
    menu.handle(key('MENU'));
    // Activate Leg is dimmed with no waypoint highlighted: Store Flight Plan.
    expect(menu.pageMenu.store.get().index).toBe(1);
    menu.handle(key('ENT'));
    expect(menu.confirm.store.get().message).toBe('Store flight plan?');
    menu.handle(key('ENT'));
    expect(flightPlanName(catalog.get(1))).toBe('EFHK / EFTU');

    menu.handle(key('MENU'));
    menu.handle(turn('outer'));
    menu.handle(key('ENT'));
    expect(menu.confirm.store.get().message).toBe('Delete all waypoints in flight plan?');
    menu.handle(key('ENT'));
    expect(plan).toBeNull();
    expect(menu.pageMenu.options().every((o) => !o.enabled)).toBe(true);
  });
});
