import {
  activateDirectTo,
  activateLeg,
  activeLegInfo,
  FlightPlanState,
  flightPlanStore,
  insertFlightPlanWaypoint,
} from '../fms/flightPlan';
import { NavPoint } from '../../providers/WebSocketContext';
import { BezelEvent, KeyId } from '../core/bezel';
import { InputRouter } from '../core/inputRouter';
import { createActiveFlightPlanPageMenu } from '../mfd/activeFlightPlanPageMenu';
import { createFlightPlanCatalog } from '../fms/flightPlanCatalog';
import { createFlightPlanEditor } from '../fms/flightPlanEditor';
import { createMfd } from '../mfd/mfd';

const wp = (ident: string, latitude: number, longitude: number): NavPoint => ({
  ident,
  type: 'small_airport',
  latitude,
  longitude,
});

const EFHK = wp('EFHK', 60.3172, 24.9633);
const EFHV = wp('EFHV', 60.6544, 24.8811);
const EFNU = wp('EFNU', 60.3339, 24.2964);
const EFLA = wp('EFLA', 61.1442, 25.6936);

const state = (over: Partial<FlightPlanState> = {}): FlightPlanState => ({
  waypoints: [EFHK, EFNU],
  approach: null,
  activeIndex: 1,
  directTo: null,
  ...over,
});
const position = { latitude: 60.32, longitude: 24.96 };

describe('inserting a waypoint into the active flight plan', () => {
  it('in front of the active waypoint makes it the active one, so it is not skipped', () => {
    flightPlanStore.set(state());
    insertFlightPlanWaypoint(1, EFHV);
    const s = flightPlanStore.get();
    expect(s.waypoints).toEqual([EFHK, EFHV, EFNU]);
    expect(s.activeIndex).toBe(1);
    const leg = activeLegInfo(s, position, 100)!;
    expect(leg.from).toBe(EFHK);
    expect(leg.to).toBe(EFHV);
  });

  it('behind the active waypoint keeps it active', () => {
    flightPlanStore.set(state({ waypoints: [EFHK, EFHV, EFNU], activeIndex: 2 }));
    insertFlightPlanWaypoint(1, EFLA);
    expect(flightPlanStore.get()).toMatchObject({
      waypoints: [EFHK, EFLA, EFHV, EFNU],
      activeIndex: 3,
    });
  });

  it('after the active waypoint leaves the active leg alone', () => {
    flightPlanStore.set(state({ waypoints: [EFHK, EFHV, EFNU], activeIndex: 1 }));
    insertFlightPlanWaypoint(2, EFLA);
    expect(flightPlanStore.get().activeIndex).toBe(1);
  });

  it('in front of the origin while it is active keeps the origin active', () => {
    flightPlanStore.set(state({ waypoints: [EFNU], activeIndex: 0 }));
    insertFlightPlanWaypoint(0, EFHK);
    expect(flightPlanStore.get()).toMatchObject({ waypoints: [EFHK, EFNU], activeIndex: 1 });
  });

  it('in front of an on-route direct-to waypoint ends the direct-to', () => {
    flightPlanStore.set(state());
    flightPlanStore.set((s) => activateDirectTo(s, EFNU, position));
    insertFlightPlanWaypoint(1, EFHV);
    expect(flightPlanStore.get()).toMatchObject({ activeIndex: 1, directTo: null });
  });

  it('keeps an off-route direct-to', () => {
    flightPlanStore.set(state());
    flightPlanStore.set((s) => activateDirectTo(s, EFLA, position));
    insertFlightPlanWaypoint(1, EFHV);
    expect(flightPlanStore.get().directTo?.target).toBe(EFLA);
    expect(flightPlanStore.get().activeIndex).toBe(1);
  });
});

describe('activating a flight plan leg', () => {
  const plan = () => state({ waypoints: [EFHK, EFHV, EFNU], activeIndex: 2 });

  it('makes the leg into the chosen waypoint the active leg, from the one before it', () => {
    const s = { ...plan(), ...activateLeg(plan(), 1) };
    expect(s.activeIndex).toBe(1);
    const leg = activeLegInfo(s, position, 100)!;
    expect(leg.from).toBe(EFHK);
    expect(leg.to).toBe(EFHV);
  });

  it('ends a direct-to', () => {
    const direct = { ...plan(), ...activateDirectTo(plan(), EFLA, position) };
    expect({ ...direct, ...activateLeg(direct, 2) }).toMatchObject({
      activeIndex: 2,
      directTo: null,
    });
  });

  it('has no leg into the origin', () => {
    expect(activateLeg(plan(), 0)).toEqual({});
    expect(activateLeg(plan(), 3)).toEqual({});
  });
});

// --- ACT Leg softkey and the Page Menu's Activate Leg ----------------------------------------

const key = (k: KeyId): BezelEvent => ({ type: 'key', display: 'MFD', key: k });
const fms = (ring: 'outer' | 'inner', dir: 'inc' | 'dec' = 'inc'): BezelEvent => ({
  type: 'knobTurn',
  display: 'MFD',
  knob: 'FMS',
  ring,
  dir,
});

function setup() {
  flightPlanStore.set(state({ waypoints: [EFHK, EFHV, EFNU], activeIndex: 2 }));
  const editor = createFlightPlanEditor({
    getPlan: () => flightPlanStore.get().waypoints,
    editPlan: jest.fn(),
    search: async () => [],
    closePage: jest.fn(),
  });
  const menu = createActiveFlightPlanPageMenu({
    catalog: createFlightPlanCatalog(),
    flightPlan: () => flightPlanStore.get(),
    selectedPlanIndex: editor.selectedPlanIndex,
    activateLeg: (index) => flightPlanStore.set((s) => activateLeg(s, index)),
    clearPlan: jest.fn(),
  });
  // The Page Menu sits above the editor, as on the page.
  const send = (e: BezelEvent) => menu.handle(e) || editor.handle(e);
  /** Cursor on, then the large knob down to line `row` (origin 0, EFHV 1, empty 2, EFNU 3). */
  const highlight = (row: number) => {
    send({ type: 'knobPush', display: 'MFD', knob: 'FMS' });
    for (let i = 0; i < row; i++) send(fms('outer'));
  };
  return { editor, menu, send, highlight };
}

describe('ACT Leg', () => {
  it('asks to activate the highlighted leg with Activate highlighted; ENT activates it', () => {
    const { menu, send, highlight } = setup();
    highlight(1); // EFHV
    menu.askActivateLeg();
    expect(menu.confirm.store.get()).toEqual({
      message: 'EFHK → EFHV',
      ok: true,
      labels: { ok: 'Activate', cancel: 'Cancel' },
    });
    send(key('ENT'));
    expect(menu.confirm.isOpen()).toBe(false);
    expect(flightPlanStore.get().activeIndex).toBe(1);
  });

  it('CLR, or ENT on Cancel, leaves the active leg alone', () => {
    const { menu, send, highlight } = setup();
    highlight(1);
    menu.askActivateLeg();
    send(key('CLR'));
    expect(menu.confirm.isOpen()).toBe(false);

    menu.askActivateLeg();
    send(fms('outer')); // to Cancel
    expect(menu.confirm.store.get().ok).toBe(false);
    send(key('ENT'));
    expect(flightPlanStore.get().activeIndex).toBe(2);
  });

  it('does nothing without a leg to activate: cursor off, the origin, or an empty line', () => {
    const { menu, highlight, send } = setup();
    menu.askActivateLeg(); // cursor off
    expect(menu.confirm.isOpen()).toBe(false);
    highlight(0); // the origin
    menu.askActivateLeg();
    expect(menu.confirm.isOpen()).toBe(false);
    send(fms('outer'));
    send(fms('outer')); // the empty enroute line
    menu.askActivateLeg();
    expect(menu.confirm.isOpen()).toBe(false);
  });

  it("is the Page Menu's first option, dimmed unless a leg is highlighted", () => {
    const { menu, send, highlight } = setup();
    expect(menu.pageMenu.options()[0]).toMatchObject({ label: 'Activate Leg', enabled: false });
    highlight(3); // EFNU, already active: it can be activated again
    send(key('MENU'));
    expect(menu.pageMenu.store.get().index).toBe(0);
    send(key('ENT'));
    expect(menu.confirm.store.get().message).toBe('EFHV → EFNU');
    flightPlanStore.set({ activeIndex: 1 });
    send(key('ENT'));
    expect(flightPlanStore.get().activeIndex).toBe(2);
  });

  it('sits on the Active Flight Plan page softkey 9', () => {
    const router = new InputRouter();
    const activateLegAction = jest.fn();
    createMfd(router, { activateLeg: activateLegAction });
    router.dispatch(key('FPL'));
    router.dispatch({ type: 'softkey', display: 'MFD', index: 9 });
    expect(activateLegAction).toHaveBeenCalled();
  });
});
