import { NavPoint } from '../../providers/WebSocketContext';
import {
  ApproachProcedure,
  approachTitle,
  buildApproach,
  legIndexOf,
  missedIndexOf,
  roleSuffix,
} from '../fms/approach';
import {
  activateApproach,
  activateMissedApproach,
  activateVectorToFinal,
  activeApproachLeg,
  activeLegInfo,
  activeWaypoint,
  approachActive,
  approachStartIndex,
  clearFlightPlan,
  editFlightPlan,
  FlightPlanState,
  flightPlanStore,
  loadApproach,
  removeApproach,
  routeOf,
  sequenceActiveWaypoint,
  suspendedAtMissedApproachPoint,
} from '../fms/flightPlan';
import { createNavRadios } from '../navRadios';
import { approachLocalizerRadio, LocSwitchInput, locSwitchRadio } from '../locSwitch';
import { Localizer } from '../navReceiver';
import { NavSignal } from '../cdi';
import { createProceduresWindow, ProceduresWindowDeps } from '../fms/proceduresWindow';
import { ApproachLoadingDeps, createApproachLoading } from '../fms/approachLoading';
import { AircraftState, createAutopilot, NavMode } from '../autopilot';
import { BezelEvent } from '../core/bezel';

/** EFRO ILS Z 21 as the backend sends it (data/approaches.csv). */
const leg = (
  fix: string,
  role: ApproachProcedure['finalLegs'][number]['role'],
  latitude: number,
  longitude: number,
  altitudeFt: number | null = 2500
) => ({
  fix,
  role,
  latitude,
  longitude,
  altitudeFt,
  altitudeRule: altitudeFt === null ? null : ('AT_OR_ABOVE' as const),
});
const NIPAK = leg('NIPAK', 'IAF', 66.706028, 26.101492);
const EFRO_ILS: ApproachProcedure = {
  airport: 'EFRO',
  name: 'ILS Z 21',
  runway: '21',
  type: 'ILS',
  localizerIdent: 'RO',
  frequencyKhz: 111_700,
  serviceLevel: null,
  finalApproachPath: null,
  transitions: [
    { name: 'NIPAK', legs: [NIPAK] },
    {
      name: 'VEKIP',
      legs: [leg('VEKIP', 'IAF', 66.756417, 25.9346), { ...NIPAK, role: 'IF' }],
    },
  ],
  finalLegs: [
    leg('INSAR', 'FAF', 66.647681, 25.988994, 2400),
    leg('RO361', 'MAP', 66.576314, 25.852322, null),
  ],
  missedLegs: [leg('ROPOV', 'MAHP', 66.421561, 25.559406)],
};

const point = (ident: string, type: string, latitude: number, longitude: number): NavPoint => ({
  ident,
  type,
  latitude,
  longitude,
});
const EFHK = point('EFHK', 'large_airport', 60.3172, 24.9633);
const OULU = point('OUL', 'VOR-DME', 64.93, 25.35);
const EFRO = point('EFRO', 'medium_airport', 66.5648, 25.8304);

const plan = (patch: Partial<FlightPlanState> = {}): FlightPlanState => ({
  waypoints: [EFHK, OULU, EFRO],
  approach: null,
  activeIndex: 1,
  directTo: null,
  ...patch,
});

describe('a loaded approach', () => {
  it('makes an approach fix the active waypoint, for the OBS course line too', () => {
    const approach = buildApproach(EFRO_ILS, 1);
    const start = approachStartIndex(plan({ approach }));
    expect(activeWaypoint(plan({ approach, activeIndex: start + 2 }))?.ident).toBe('INSAR');
  });

  it('lists the transition, the final approach and the missed approach, each fix once', () => {
    const vekip = buildApproach(EFRO_ILS, 1);
    expect(vekip.transition).toBe('VEKIP');
    expect(vekip.legs.map((l) => l.fix.ident)).toEqual([
      'VEKIP',
      'NIPAK',
      'INSAR',
      'RO361',
      'ROPOV',
    ]);
    expect(vekip.legs.map((l) => l.missed)).toEqual([false, false, false, false, true]);
    expect(legIndexOf(vekip, 'FAF')).toBe(2);
    expect(missedIndexOf(vekip)).toBe(4);
    expect(buildApproach(EFRO_ILS, 0).legs.map((l) => l.fix.ident)).toEqual([
      'NIPAK',
      'INSAR',
      'RO361',
      'ROPOV',
    ]);
    expect(approachTitle(vekip)).toBe('EFRO-ILS Z 21');
    expect(vekip.legs.map((l) => roleSuffix(l.role))).toEqual(['iaf', '', 'faf', 'map', 'mahp']);
  });

  it('is flown after the enroute waypoints, in place of the destination airport', () => {
    const approach = buildApproach(EFRO_ILS, 0);
    const state = plan({ approach });
    const route = routeOf(state);
    expect(route.map((p) => p.ident)).toEqual(['EFHK', 'OUL', 'NIPAK', 'INSAR', 'RO361', 'ROPOV']);
    expect(approachStartIndex(state)).toBe(2);
    // The same array while nothing changes, so a store selector can return it.
    expect(routeOf({ ...state })).toBe(route);
    // A plan ending elsewhere keeps its destination before the approach.
    const elsewhere = routeOf(plan({ waypoints: [EFHK, OULU], approach }));
    expect(elsewhere.map((p) => p.ident).slice(0, 3)).toEqual(['EFHK', 'OUL', 'NIPAK']);
    // An approach can be loaded without a flight plan.
    expect(routeOf(plan({ waypoints: null, approach })).length).toBe(4);
    expect(routeOf(plan())).toEqual([EFHK, OULU, EFRO]);
  });

  it('is active once its waypoints are navigated', () => {
    const approach = buildApproach(EFRO_ILS, 0);
    const loaded = plan({ approach });
    expect(approachActive(loaded)).toBe(false);
    expect(activeApproachLeg(loaded)).toBeNull();

    const activated = { ...loaded, ...activateApproach(loaded, OULU) };
    expect(activated.activeIndex).toBe(2);
    expect(activated.directTo).toEqual({ target: routeOf(loaded)[2], origin: OULU, onRoute: true });
    expect(approachActive(activated)).toBe(true);
    expect(activeApproachLeg(activated)?.fix.ident).toBe('NIPAK');
    // Guidance from the present position to the first approach waypoint.
    expect(activeLegInfo(activated, OULU, 100)?.to.ident).toBe('NIPAK');
  });

  it('flies vectors to final on the inbound course to the FAF', () => {
    const approach = buildApproach(EFRO_ILS, 0);
    const vtf = { ...plan({ approach }), ...activateVectorToFinal(plan({ approach })) };
    expect(activeApproachLeg(vtf)?.role).toBe('FAF');
    const info = activeLegInfo(vtf, OULU, 100);
    expect(info?.from?.ident).toBe('NIPAK');
    expect(info?.direct).toBe(false);
    expect(activateVectorToFinal(plan())).toEqual({});
  });

  it('stops sequencing at the missed approach point until the missed approach is activated', () => {
    const approach = buildApproach(EFRO_ILS, 0);
    const atMap = plan({ approach, activeIndex: 4 });
    expect(activeApproachLeg(atMap)?.role).toBe('MAP');
    const overMap = { latitude: 66.576314, longitude: 25.852322 };
    expect(sequenceActiveWaypoint(atMap, overMap)).toBe(4);

    expect(activateMissedApproach(atMap)).toEqual({ activeIndex: 5, directTo: null });
    // Not before the approach is active.
    expect(activateMissedApproach(plan({ approach }))).toEqual({});
    // The FAF still sequences to the MAP.
    const atFaf = plan({ approach, activeIndex: 3 });
    expect(sequenceActiveWaypoint(atFaf, { latitude: 66.647681, longitude: 25.988994 })).toBe(4);
  });

  it('suspends sequencing (SUSP) once the aircraft crosses the missed approach point', () => {
    const approach = buildApproach(EFRO_ILS, 0);
    const atMap = plan({ approach, activeIndex: 4 });
    // On final between INSAR and RO361, then a little past RO361 on the final course.
    const onFinal = { latitude: 66.612, longitude: 25.9207 };
    const pastMap = { latitude: 66.56204, longitude: 25.82499 };
    expect(suspendedAtMissedApproachPoint(atMap, onFinal)).toBe(false);
    expect(suspendedAtMissedApproachPoint(atMap, pastMap)).toBe(true);
    // Only with the MAP the active waypoint: not on the way to the FAF, nor in the missed approach.
    expect(suspendedAtMissedApproachPoint(plan({ approach, activeIndex: 3 }), pastMap)).toBe(false);
    const missed = { ...atMap, ...activateMissedApproach(atMap) };
    expect(suspendedAtMissedApproachPoint(missed, pastMap)).toBe(false);
    // A direct-to the MAP has its own course line, from where it was activated.
    const direct = {
      ...atMap,
      directTo: { target: routeOf(atMap)[4], origin: onFinal, onRoute: true },
    };
    expect(suspendedAtMissedApproachPoint(direct, pastMap)).toBe(true);
  });
});

describe('the flight plan store with an approach', () => {
  // The store is a singleton: start each test from an empty plan.
  beforeEach(() => {
    flightPlanStore.set({ waypoints: null, approach: null, activeIndex: 0, directTo: null });
  });

  it('keeps the active waypoint active when an approach is loaded or removed', () => {
    editFlightPlan([EFHK, OULU, EFRO]);
    expect(flightPlanStore.get().activeIndex).toBe(1);
    loadApproach(buildApproach(EFRO_ILS, 0));
    expect(routeOf(flightPlanStore.get())[flightPlanStore.get().activeIndex]).toBe(OULU);
    removeApproach();
    expect(flightPlanStore.get().approach).toBeNull();
    expect(flightPlanStore.get().activeIndex).toBe(1);
  });

  it('replaces a loaded approach, and deleting the plan removes it', () => {
    editFlightPlan([EFHK, OULU, EFRO]);
    loadApproach(buildApproach(EFRO_ILS, 0));
    const vekip = buildApproach(EFRO_ILS, 1);
    loadApproach(vekip);
    expect(flightPlanStore.get().approach).toBe(vekip);
    clearFlightPlan();
    expect(flightPlanStore.get().approach).toBeNull();
  });

  it('ends an on-route direct-to to a fix of a replaced approach', () => {
    editFlightPlan([EFHK, OULU, EFRO]);
    loadApproach(buildApproach(EFRO_ILS, 0));
    flightPlanStore.set((s) => activateApproach(s, OULU));
    expect(flightPlanStore.get().directTo?.target.ident).toBe('NIPAK');
    loadApproach(buildApproach(EFRO_ILS, 1));
    expect(flightPlanStore.get().directTo).toBeNull();
  });
});

describe('auto-tuning the approach frequency (Pilot’s Guide 4.3)', () => {
  const radios = () => createNavRadios();

  it('with GPS the CDI source: into NAV1 active, the old active to standby', () => {
    const nav = radios();
    nav.autoTuneApproach(111_700, null);
    expect(nav.store.get().radios[0]).toMatchObject({ active: 111_700, standby: 110_500 });
  });

  it('with GPS the CDI source: swaps NAV1 standby in when it already holds the frequency', () => {
    const nav = radios();
    nav.store.set((s) => ({ radios: [{ ...s.radios[0], standby: 111_700 }, s.radios[1]] }));
    nav.autoTuneApproach(111_700, null);
    expect(nav.store.get().radios[0]).toMatchObject({ active: 111_700, standby: 110_500 });
    nav.autoTuneApproach(111_700, null); // already active: unchanged
    expect(nav.store.get().radios[0]).toMatchObject({ active: 111_700, standby: 110_500 });
  });

  it('with a NAV radio the CDI source: into that radio’s standby', () => {
    const nav = radios();
    nav.autoTuneApproach(111_700, 1);
    expect(nav.store.get().radios[1]).toMatchObject({ active: 113_700, standby: 111_700 });
    expect(nav.store.get().radios[0].active).toBe(110_500);
  });
});

describe('the automatic GPS→LOC switch (Pilot’s Guide 2.1)', () => {
  const RO: Localizer = {
    airport: 'EFRO',
    runway: '21',
    ident: 'RO',
    name: 'ILS-cat-II',
    frequencyKhz: 111_700,
    latitude: 66.551536,
    longitude: 25.805108,
    elevationFt: 632,
    courseTrue: 217.135,
    courseWidthDeg: 3.65,
    glideslope: { latitude: 66.574461, longitude: 25.845394, elevationFt: 611, angleDeg: 3 },
  };
  const approach = buildApproach(EFRO_ILS, 0);
  const tuned: [NavSignal, NavSignal] = [
    { frequency: 111_700, station: RO },
    { frequency: 113_700, station: null },
  ];
  /** Inbound to INSAR from NIPAK, 4 NM out, on course. */
  const input = (patch: Partial<LocSwitchInput> = {}): LocSwitchInput => ({
    source: 'GPS',
    approach,
    activeLeg: approach.legs[1],
    distanceNm: 4,
    bearing: 217,
    track: 215,
    gpsDots: 0.3,
    nav: tuned,
    ...patch,
  });

  it('switches to the NAV radio receiving the localizer when every condition holds', () => {
    expect(locSwitchRadio(input())).toBe(0);
    const onNav2: [NavSignal, NavSignal] = [tuned[1], tuned[0]];
    expect(locSwitchRadio(input({ nav: onNav2 }))).toBe(1);
  });

  it('needs the FAF to be the active leg, less than 15 NM away, and approached', () => {
    expect(locSwitchRadio(input({ activeLeg: approach.legs[0] }))).toBeNull(); // to the IAF
    expect(locSwitchRadio(input({ activeLeg: null }))).toBeNull();
    expect(locSwitchRadio(input({ distanceNm: 15 }))).toBeNull();
    expect(locSwitchRadio(input({ distanceNm: 14.9 }))).toBe(0);
    expect(locSwitchRadio(input({ track: 37 }))).toBeNull(); // flying away
  });

  it('needs the localizer tuned and received, and GPS within 1.2 times full scale', () => {
    const untuned: [NavSignal, NavSignal] = [{ frequency: 110_300, station: null }, tuned[1]];
    expect(locSwitchRadio(input({ nav: untuned }))).toBeNull();
    const silent: [NavSignal, NavSignal] = [{ frequency: 111_700, station: null }, tuned[1]];
    expect(locSwitchRadio(input({ nav: silent }))).toBeNull();
    expect(locSwitchRadio(input({ gpsDots: -2.39 }))).toBe(0);
    expect(locSwitchRadio(input({ gpsDots: 2.4 }))).toBeNull();
    expect(locSwitchRadio(input({ gpsDots: null }))).toBeNull();
  });

  it('happens only from GPS, and only on a loaded localizer approach', () => {
    expect(locSwitchRadio(input({ source: 'NAV1' }))).toBeNull();
    expect(locSwitchRadio(input({ approach: null }))).toBeNull();
    expect(approachLocalizerRadio(approach, tuned)?.localizer).toBe(RO);
  });
});

describe('the Procedures Window (Fig. 5-76)', () => {
  const key = (k: 'ENT' | 'CLR'): BezelEvent => ({ type: 'key', display: 'MFD', key: k });
  const fms = (dir: 'inc' | 'dec'): BezelEvent => ({
    type: 'knobTurn',
    display: 'MFD',
    knob: 'FMS',
    ring: 'inner',
    dir,
  });
  const setup = (env: { loaded: boolean; active: boolean }, pfd = false) => {
    const calls: string[] = [];
    const deps: ProceduresWindowDeps = {
      approachLoaded: () => env.loaded,
      approachActive: () => env.active,
      vectorToFinalAvailable: () => env.loaded,
      activateVectorToFinal: () => calls.push('vtf'),
      activateApproach: () => calls.push('activate'),
      activateMissedApproach: () => calls.push('missed'),
      selectApproach: () => calls.push('select approach'),
      ...(pfd ? {} : { selectArrival: () => calls.push('arrival') }),
      close: () => calls.push('close'),
    };
    return { win: createProceduresWindow(deps), calls };
  };

  it('opens on Activate Approach with an approach loaded, else on Select Approach', () => {
    expect(setup({ loaded: true, active: false }).win.store.get().selected).toBe(
      'Activate Approach'
    );
    expect(setup({ loaded: false, active: false }).win.store.get().selected).toBe(
      'Select Approach'
    );
    expect(setup({ loaded: true, active: true }).win.store.get().selected).toBe('Select Approach');
  });

  it('moves over the available options only, and ENT runs one after closing the window', () => {
    const { win, calls } = setup({ loaded: false, active: false });
    win.handle(fms('dec'));
    expect(win.store.get().selected).toBe('Select Approach'); // nothing available above
    win.handle(fms('inc'));
    expect(win.store.get().selected).toBe('Select Arrival');
    win.handle(fms('inc')); // Select Departure has no action here
    expect(win.store.get().selected).toBe('Select Arrival');
    win.handle(key('ENT'));
    expect(calls).toEqual(['close', 'arrival']);
  });

  it('activates the approach, or the missed approach once it is active; CLR closes', () => {
    const loaded = setup({ loaded: true, active: false });
    loaded.win.handle(key('ENT'));
    expect(loaded.calls).toEqual(['close', 'activate']);

    const active = setup({ loaded: true, active: true });
    expect(active.win.available('Activate Approach')).toBe(false);
    active.win.handle(fms('dec'));
    expect(active.win.store.get().selected).toBe('Activate Missed Approach');
    active.win.handle(key('ENT'));
    expect(active.calls).toEqual(['close', 'missed']);

    const pfd = setup({ loaded: false, active: false }, true);
    expect(pfd.win.available('Select Arrival')).toBe(false);
    pfd.win.handle(key('CLR'));
    expect(pfd.calls).toEqual(['close']);
  });
});

describe('approach loading (Fig. 5-77)', () => {
  const ev = {
    ent: { type: 'key', display: 'MFD', key: 'ENT' } as BezelEvent,
    clr: { type: 'key', display: 'MFD', key: 'CLR' } as BezelEvent,
    knob: (ring: 'inner' | 'outer', dir: 'inc' | 'dec'): BezelEvent => ({
      type: 'knobTurn',
      display: 'MFD',
      knob: 'FMS',
      ring,
      dir,
    }),
  };
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

  const setup = (defaultAirport: string | null = 'EFRO') => {
    const calls: { kind: string; approach?: string }[] = [];
    const deps: ApproachLoadingDeps = {
      defaultAirport: () => defaultAirport,
      search: async () => [OULU, EFRO], // the VOR is no airport
      fetchApproaches: async (airport) => (airport === 'EFRO' ? [EFRO_ILS] : []),
      load: (a) => calls.push({ kind: 'load', approach: `${a.procedure.name} ${a.transition}` }),
      activate: (a) =>
        calls.push({ kind: 'activate', approach: `${a.procedure.name} ${a.transition}` }),
      close: () => calls.push({ kind: 'close' }),
    };
    return { loading: createApproachLoading(deps), calls };
  };

  it('opens on the destination with its approach list, then the transition, then Load?', async () => {
    const { loading, calls } = setup();
    await flush();
    expect(loading.store.get()).toMatchObject({ cursor: 'approach', list: 'approach' });

    loading.handle(ev.ent); // ILS Z 21
    expect(loading.store.get()).toMatchObject({ cursor: 'transition', list: 'transition' });
    loading.handle(ev.knob('inner', 'inc'));
    loading.handle(ev.ent); // VEKIP
    expect(loading.store.get()).toMatchObject({ cursor: 'load', list: 'none' });
    expect(loading.selected()?.legs[0].fix.ident).toBe('VEKIP');

    loading.handle(ev.ent);
    expect(calls).toEqual([{ kind: 'load', approach: 'ILS Z 21 VEKIP' }]);
  });

  it('activates from Activate?, one turn of the large knob past Load?', async () => {
    const { loading, calls } = setup();
    await flush();
    loading.handle(ev.ent);
    loading.handle(ev.ent); // NIPAK
    loading.handle(ev.knob('outer', 'inc'));
    expect(loading.store.get().cursor).toBe('activate');
    loading.handle(ev.ent);
    expect(calls).toEqual([{ kind: 'activate', approach: 'ILS Z 21 NIPAK' }]);
  });

  it('starts on the airport without a destination, and takes an entered identifier', async () => {
    const { loading } = setup(null);
    expect(loading.store.get().cursor).toBe('airport');
    for (let i = 0; i < 5; i++) loading.handle(ev.knob('inner', 'inc')); // " " → "E"
    expect(loading.store.get().entry?.query.trim()).toBe('E');
    await flush();
    expect(loading.shownAirport()).toBe('EFRO'); // the first matching airport
    loading.handle(ev.ent);
    await flush();
    expect(loading.store.get()).toMatchObject({ airport: 'EFRO', list: 'approach' });
  });

  it('says so when an airport has no approaches; CLR closes a list, then the page', async () => {
    const { loading, calls } = setup('EFHK');
    await flush();
    expect(loading.store.get()).toMatchObject({
      airport: 'EFHK',
      approaches: [],
      cursor: 'airport',
    });
    loading.handle(ev.knob('outer', 'inc')); // nothing to move to
    expect(loading.store.get().cursor).toBe('airport');

    const efro = setup();
    await flush();
    efro.loading.handle(ev.clr);
    expect(efro.loading.store.get().list).toBe('none');
    efro.loading.handle(ev.clr);
    expect(efro.calls).toEqual([{ kind: 'close' }]);
    expect(calls).toEqual([]);
  });
});

describe('APR with GPS the source and an ILS loaded (Pilot’s Guide 7.3)', () => {
  const LEVEL: AircraftState = {
    altitude: 2500,
    verticalSpeed: 0,
    airspeed: 100,
    trueAirspeed: 105,
    pitch: 2,
    roll: 0,
    heading: 217,
  };
  const setup = () => {
    const env = {
      mode: 'GPS' as NavMode,
      dots: 0.2,
      localizer: { course: 217.1, hasGlideslope: true } as {
        course: number;
        hasGlideslope: boolean;
      } | null,
    };
    const ap = createAutopilot({
      aircraft: () => LEVEL,
      navDeviation: () => ({
        mode: env.mode,
        dots: env.dots,
        ...(env.mode === 'LOC' && env.localizer ? { localizer: env.localizer } : {}),
      }),
      glideslope: () => null,
      approachLocalizer: () => env.localizer,
      now: () => 0,
    });
    const press = (key: 'APR' | 'AFCS_NAV') => ap.handle({ type: 'key', display: 'MFD', key });
    return { ap, env, press };
  };

  it('arms LOC and GS while GPS steers, and captures only once the CDI is on LOC', () => {
    const { ap, env, press } = setup();
    press('AFCS_NAV');
    expect(ap.store.get().lateralMode).toBe('GPS');
    press('APR');
    expect(ap.store.get()).toMatchObject({
      lateralMode: 'GPS',
      lateralArmed: 'LOC',
      approach: true,
      glideslopeArmed: true,
    });
    ap.update(); // GPS within a dot: still not LOC
    expect(ap.store.get()).toMatchObject({ lateralMode: 'GPS', lateralArmed: 'LOC' });

    env.mode = 'LOC'; // the CDI switched
    env.dots = 1.5;
    ap.update();
    expect(ap.store.get()).toMatchObject({ lateralMode: 'GPS', lateralArmed: 'LOC' });
    env.dots = 0.8;
    ap.update();
    expect(ap.store.get()).toMatchObject({
      lateralMode: 'LOC',
      lateralArmed: null,
      approach: true,
    });
  });

  it('only turns the flight director on without the approach localizer', () => {
    const { ap, env, press } = setup();
    env.localizer = null;
    press('APR');
    expect(ap.store.get()).toMatchObject({ fdActive: true, lateralArmed: null, approach: false });
  });

  it('reverts GPS to ROL with the armed modes kept (the FAF crossed after the switch)', () => {
    const { ap, press } = setup();
    press('AFCS_NAV');
    press('APR');
    ap.revertToRollHold();
    expect(ap.store.get()).toMatchObject({
      lateralMode: 'ROL',
      lateralArmed: 'LOC',
      rollReference: 0,
    });
  });
});
