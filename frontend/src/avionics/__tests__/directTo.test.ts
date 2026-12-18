import { BezelEvent, KeyId } from '../core/bezel';
import { InputRouter } from '../core/inputRouter';
import {
  activateDirectTo,
  activeLegInfo,
  clearFlightPlan,
  editFlightPlan,
  FlightPlanState,
  flightPlanStore,
  sequenceActiveWaypoint,
} from '../fms/flightPlan';
import { createDirectToWindow, directToLocation, DirectToWindowDeps } from '../fms/directToWindow';
import { createMfd } from '../mfd/mfd';
import { NavPoint } from '../../providers/WebSocketContext';

const wp = (ident: string, latitude: number, longitude: number): NavPoint => ({
  ident,
  type: 'small_airport',
  latitude,
  longitude,
});

const EFHK = wp('EFHK', 60.3172, 24.9633);
const NORTH = wp('NORTH', 61.3172, 24.9633); // 60 NM due north
const EAST = wp('EAST', 61.3172, 26.9633);
const OTHER = wp('EFTU', 60.5141, 22.2628); // Turku, not in the plan
const plan = (): FlightPlanState => ({
  waypoints: [EFHK, NORTH, EAST],
  approach: null,
  activeIndex: 1,
  directTo: null,
});
// 10 NM east of the EFHK–NORTH leg, halfway up.
const OFF_COURSE = { latitude: 60.8172, longitude: 25.3 };

describe('direct-to navigation', () => {
  it('to a plan waypoint is on route: it becomes the active waypoint, from present position', () => {
    // A copy found by identifier search still matches the plan's waypoint.
    const state = { ...plan(), ...activateDirectTo(plan(), { ...EAST }, OFF_COURSE) };
    expect(state.activeIndex).toBe(2);
    expect(state.directTo).toEqual({ target: EAST, origin: OFF_COURSE, onRoute: true });

    const leg = activeLegInfo(state, OFF_COURSE, 100)!;
    expect(leg.to).toBe(EAST);
    expect(leg.direct).toBe(true);
    expect(leg.from).toBeNull();
    // The course line starts where the direct-to was activated: no cross-track error there.
    expect(leg.crossTrack).toBeCloseTo(0, 5);
    expect(leg.dtk).toBeCloseTo(leg.bearing, 5);
  });

  it('keeps the course line from the activation point as the aircraft drifts off it', () => {
    const state = { ...plan(), ...activateDirectTo(plan(), OTHER, EFHK) };
    const north = { latitude: EFHK.latitude + 0.1, longitude: EFHK.longitude };
    const leg = activeLegInfo(state, north, 100)!;
    expect(Math.abs(leg.crossTrack)).toBeGreaterThan(3);
    expect(leg.dtk).not.toBeCloseTo(leg.bearing, 0);
  });

  it('off route: the plan is kept but neither navigated nor sequenced', () => {
    const state = { ...plan(), ...activateDirectTo(plan(), OTHER, EFHK) };
    expect(state.activeIndex).toBe(1);
    expect(state.directTo?.onRoute).toBe(false);
    expect(activeLegInfo(state, EFHK, 100)!.to).toBe(OTHER);
    // Passing the plan's active waypoint doesn't sequence it.
    expect(sequenceActiveWaypoint(state, NORTH)).toBe(1);
  });

  it('on route: reaching the waypoint sequences on into the plan', () => {
    const state = { ...plan(), ...activateDirectTo(plan(), NORTH, OFF_COURSE) };
    expect(sequenceActiveWaypoint(state, NORTH)).toBe(2);
  });

  it('editing the plan ends an on-route direct-to only if its waypoint is gone', () => {
    flightPlanStore.set(plan());
    flightPlanStore.set((s) => activateDirectTo(s, NORTH, EFHK));
    editFlightPlan([EFHK, NORTH, EAST, OTHER]);
    expect(flightPlanStore.get().directTo?.target).toBe(NORTH);
    editFlightPlan([EFHK, EAST]);
    expect(flightPlanStore.get().directTo).toBeNull();

    flightPlanStore.set(plan());
    flightPlanStore.set((s) => activateDirectTo(s, OTHER, EFHK));
    clearFlightPlan();
    expect(flightPlanStore.get().directTo?.target).toBe(OTHER); // off route: kept
  });

  it('gives the window its bearing and distance', () => {
    const { bearing, distance } = directToLocation(NORTH, EFHK);
    expect(bearing).toBe(360);
    expect(distance).toBeCloseTo(60, 0);
  });
});

// --- The Direct-to Window -------------------------------------------------------------------

const key = (k: KeyId): BezelEvent => ({ type: 'key', display: 'PFD', key: k });
const fms = (ring: 'outer' | 'inner', dir: 'inc' | 'dec' = 'inc'): BezelEvent => ({
  type: 'knobTurn',
  display: 'PFD',
  knob: 'FMS',
  ring,
  dir,
});
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup(over: Partial<DirectToWindowDeps> = {}) {
  const deps = {
    plan: () => [EFHK, NORTH, EAST],
    defaultWaypoint: () => NORTH,
    activePlanIndex: () => 1,
    directToActive: () => false,
    activate: jest.fn(() => true),
    cancel: jest.fn(),
    search: jest.fn(async (ident: string) =>
      ident === 'EFT' ? [OTHER, wp('EFTP', 61.41, 23.6)] : ident === 'EFTU' ? [OTHER] : []
    ),
    close: jest.fn(),
    ...over,
  };
  const dto = createDirectToWindow(deps);
  const send = (e: BezelEvent) => dto.handle(e);
  return { deps, dto, send };
}

describe('Direct-to Window', () => {
  it('opens on the active waypoint; ENT, ENT activates it and closes', () => {
    const { deps, dto, send } = setup();
    expect(dto.store.get().waypoint).toBe(NORTH);
    expect(dto.store.get().cursor).toBe('ident');

    send(key('ENT'));
    expect(dto.store.get().cursor).toBe('activate');
    expect(deps.activate).not.toHaveBeenCalled();

    send(key('ENT'));
    expect(deps.activate).toHaveBeenCalledWith(NORTH);
    expect(deps.close).toHaveBeenCalled();
  });

  it('stays open if the direct-to cannot be activated (no GPS position)', () => {
    const { deps, send } = setup({ activate: jest.fn(() => false) });
    send(key('ENT'));
    send(key('ENT'));
    expect(deps.close).not.toHaveBeenCalled();
  });

  it('small knob counter-clockwise lists the flight plan waypoints to choose from', () => {
    const { deps, dto, send } = setup();
    send(fms('inner', 'dec'));
    expect(dto.store.get()).toMatchObject({ list: 'fpl', listIndex: 1 });
    send(fms('outer'));
    send(key('ENT'));
    expect(dto.store.get()).toMatchObject({ list: 'none', waypoint: EAST, cursor: 'activate' });
    send(key('ENT'));
    expect(deps.activate).toHaveBeenCalledWith(EAST);
  });

  it('enters an identifier with the knobs and picks from duplicates', async () => {
    const { deps, dto, send } = setup({ defaultWaypoint: () => null });
    expect(dto.store.get().waypoint).toBeNull();

    // E-F-T: the small knob sets a character, the large knob moves to the next one.
    for (let i = 0; i < 5; i++) send(fms('inner')); // ' ' → A … E
    send(fms('outer'));
    for (let i = 0; i < 6; i++) send(fms('inner')); // F
    send(fms('outer'));
    for (let i = 0; i < 20; i++) send(fms('inner')); // T
    expect(dto.store.get().entry?.query).toBe('EFT  ');
    await flush();
    expect(deps.search).toHaveBeenLastCalledWith('EFT');

    send(key('ENT')); // two results: the duplicates list
    expect(dto.store.get().list).toBe('duplicate');
    send(key('ENT'));
    expect(dto.store.get()).toMatchObject({ waypoint: OTHER, cursor: 'activate', entry: null });
  });

  it('starts an entry on the identifier shown, so only the differing characters change', async () => {
    const search = jest.fn(async (ident: string) => (ident === 'NORTH' ? [NORTH] : []));
    const { dto, send } = setup({ search });

    // The first click keeps NORTH and highlights its first character.
    send(fms('inner'));
    expect(dto.store.get().entry).toEqual({ query: 'NORTH', charIndex: 0 });
    await flush();
    expect(search).toHaveBeenLastCalledWith('NORTH');
    expect(dto.shownWaypoint(dto.store.get())).toBe(NORTH);

    // NORTH → NOS: two characters along, R → S is one click, and the rest clears.
    send(fms('outer'));
    send(fms('outer'));
    send(fms('inner'));
    expect(dto.store.get().entry?.query).toBe('NOS  ');
  });

  it('a blank field gets its first character on the first click', () => {
    const { dto, send } = setup({ defaultWaypoint: () => null });
    send(fms('inner'));
    expect(dto.store.get().entry?.query).toBe('A    ');
  });

  it('CLR backs out of an entry, then closes the window', async () => {
    const { deps, dto, send } = setup();
    send(fms('inner'));
    expect(dto.store.get().entry).not.toBeNull();
    send(key('CLR'));
    expect(dto.store.get().entry).toBeNull();
    expect(dto.store.get().waypoint).toBe(NORTH); // unchanged
    expect(deps.close).not.toHaveBeenCalled();
    send(key('CLR'));
    expect(deps.close).toHaveBeenCalled();
  });

  it('MENU offers Cancel Direct-To NAV only while a direct-to is active', () => {
    const inactive = setup();
    inactive.send(key('MENU'));
    expect(inactive.dto.store.get().list).toBe('none');

    const { deps, dto, send } = setup({ directToActive: () => true });
    send(key('MENU'));
    expect(dto.store.get().list).toBe('menu');
    send(key('ENT'));
    expect(deps.cancel).toHaveBeenCalled();
    expect(deps.close).toHaveBeenCalled();
    expect(deps.activate).not.toHaveBeenCalled();
  });

  it('keeps the FMS knob and its push from reaching the page underneath', () => {
    const { send } = setup();
    expect(send(fms('outer'))).toBe(true);
    expect(send({ type: 'knobPush', display: 'PFD', knob: 'FMS' })).toBe(true);
    expect(send(key('DIRECT'))).toBe(false); // the key that toggles the window
  });
});

describe('MFD Direct-to key', () => {
  it('toggles the Direct-to Window and lights the key', () => {
    const router = new InputRouter();
    const mfd = createMfd(router);
    router.dispatch({ type: 'key', display: 'MFD', key: 'DIRECT' });
    expect(mfd.store.get().window).toBe('DIRECT_TO');
    expect(mfd.activeKey()).toBe('DIRECT');
    router.dispatch({ type: 'key', display: 'MFD', key: 'DIRECT' });
    expect(mfd.store.get().window).toBeNull();
  });
});
