import { InputRouter } from '../core/inputRouter';
import { createStore } from '../core/store';
import { createMfd } from '../mfd/mfd';
import { createEis, TABS_FUEL_GAL, USABLE_FUEL_GAL } from '../eis';
import { createThrottle, THROTTLE_STEP } from '../throttle';
import { EIS_GAUGES, gaugeAlert, gaugeFraction } from '../aircraft';
import { EngineData, FlightSnapshot } from '../../providers/WebSocketContext';

const ENGINE: EngineData = {
  throttle: 0.6,
  running: true,
  rpm: 2300,
  fuelFlowGph: 9,
  oilPressurePsi: 66,
  oilTemperatureF: 170,
  egtF: 1200,
  vacuumInHg: 5,
  fuelLeftGal: 26.5,
  fuelRightGal: 26.5,
  engineHours: 0,
  mainBusVolts: 28,
  essentialBusVolts: 28,
  mainBatteryAmps: 2,
  standbyBatteryAmps: 0,
};

const snapshot = (timestamp: number, engine: Partial<EngineData> | null = {}): FlightSnapshot => ({
  timestamp,
  attitude: { pitch: 0, roll: 0, heading: 0 },
  altitude: { altitude: 3000, kollsmanPressure: 29.92, verticalSpeed: 0 },
  airSpeed: { indicated: 110, trueAirspeed: 115 },
  groundTrack: { groundSpeed: 115, track: 0 },
  position: { latitude: 60, longitude: 25 },
  progress: null,
  engine: engine === null ? null : { ...ENGINE, ...engine },
});

const labels = (visible: readonly ({ label: string; on?: boolean } | null)[]) =>
  visible.map((k) => k?.label ?? '');

describe('EIS fuel totalizer', () => {
  it('adds up the fuel flow over simulation time', () => {
    const eis = createEis();
    eis.update(snapshot(0, { fuelFlowGph: 10 }));
    for (let t = 1; t <= 360; t++) eis.update(snapshot(t * 1000, { fuelFlowGph: 10 }));
    expect(eis.store.get().fuelUsedGal).toBeCloseTo(1, 6); // 10 gph for six minutes
    expect(eis.store.get().fuelRemainingGal).toBeCloseTo(USABLE_FUEL_GAL - 1, 6);
  });

  it('skips pauses, seeks and recorded flights without engine data', () => {
    const eis = createEis();
    eis.update(snapshot(0));
    eis.update(snapshot(60_000)); // a minute's gap (paused): not integrated
    eis.update(snapshot(60_000)); // no time passed
    eis.update(snapshot(61_000, null));
    eis.update(snapshot(62_000));
    expect(eis.store.get().fuelUsedGal).toBe(0);
  });

  it('RST Fuel resets to full and GAL REM adjusts within limits', () => {
    const eis = createEis();
    eis.update(snapshot(0, { fuelFlowGph: 3600 }));
    eis.update(snapshot(1000, { fuelFlowGph: 3600 })); // one gallon
    eis.adjustFuelRemaining(-10);
    expect(eis.store.get().fuelRemainingGal).toBeCloseTo(USABLE_FUEL_GAL - 11, 6);

    eis.resetFuel();
    expect(eis.store.get()).toMatchObject({ fuelUsedGal: 0, fuelRemainingGal: USABLE_FUEL_GAL });

    eis.adjustFuelRemaining(10);
    expect(eis.store.get().fuelRemainingGal).toBe(USABLE_FUEL_GAL);
    eis.setFuelRemaining(TABS_FUEL_GAL);
    eis.adjustFuelRemaining(-100);
    expect(eis.store.get().fuelRemainingGal).toBe(0);
  });
});

describe('MFD Engine softkeys', () => {
  const setup = () => {
    const router = new InputRouter();
    const eis = createEis();
    const mfd = createMfd(router, {
      eisDisplay: () => eis.store.get().display,
      showEisDisplay: eis.showDisplay,
      resetFuel: eis.resetFuel,
      adjustFuelRemaining: eis.adjustFuelRemaining,
      setFuelRemaining: eis.setFuelRemaining,
    });
    const press = (index: number) => router.dispatch({ type: 'softkey', display: 'MFD', index });
    const visible = () => mfd.softkeys.store.get().visible;
    return { eis, mfd, press, visible };
  };

  it('switches between the Engine and Engine System displays, lighting the shown one', () => {
    const { eis, press, visible } = setup();
    press(0); // Engine
    expect(labels(visible()).slice(0, 3)).toEqual(['Engine', 'Lean', 'System']);
    expect(visible()[0]?.on).toBe(true);
    expect(eis.store.get().display).toBe('ENGINE');

    press(2); // System
    expect(eis.store.get().display).toBe('SYSTEM');
    expect(visible()[2]?.on).toBe(true);
    expect(labels(visible())[6]).toBe('RST Fuel');

    press(0); // Engine
    expect(eis.store.get().display).toBe('ENGINE');
    expect(labels(visible())[6]).toBe('');

    press(2);
    press(10); // Back: the Engine Display and the page's own softkeys
    expect(eis.store.get().display).toBe('ENGINE');
    expect(labels(visible())[2]).toBe('Map Opt');
  });

  it('sets the fuel remaining from the GAL REM menu and resets it with RST Fuel', () => {
    const { eis, press, visible } = setup();
    press(0);
    press(2); // System
    press(7); // GAL REM
    expect(labels(visible()).slice(3, 9)).toEqual([
      '-10 GAL',
      '-1 GAL',
      '+1 GAL',
      '+10 GAL',
      '35 GAL',
      '53 GAL',
    ]);
    press(7); // 35 GAL
    press(4); // -1 GAL
    expect(eis.store.get().fuelRemainingGal).toBe(34);

    press(10); // Back to the System menu, still on the System display
    expect(eis.store.get().display).toBe('SYSTEM');
    expect(labels(visible())[6]).toBe('RST Fuel');
    press(6);
    expect(eis.store.get().fuelRemainingGal).toBe(USABLE_FUEL_GAL);
  });

  it('reopens the System menu when the System display is still shown', () => {
    const { press, mfd, visible } = setup();
    press(0);
    press(2); // System
    mfd.softkeys.reset(); // e.g. a page change
    press(0); // Engine
    expect(visible()[2]?.on).toBe(true);
  });
});

describe('throttle', () => {
  const setup = (engine: Partial<EngineData> | null = { throttle: 0.6 }) => {
    const telemetry = createStore<{ snapshot: FlightSnapshot | null }>({
      snapshot: snapshot(0, engine),
    });
    const sent: unknown[] = [];
    const throttle = createThrottle({
      telemetry,
      send: (destination, body) => {
        sent.push({ destination, body });
        return true;
      },
    });
    return { telemetry, sent, throttle };
  };

  it('sends lever positions to the aircraft and shows them until the aircraft reports them', () => {
    const { telemetry, sent, throttle } = setup();
    throttle.set(0.75);
    expect(sent).toEqual([{ destination: '/app/controls', body: { throttle: 0.75 } }]);
    expect(throttle.position()).toBe(0.75);

    telemetry.set({ snapshot: snapshot(50, { throttle: 0.6 }) }); // not there yet
    expect(throttle.store.get().pending).toBe(0.75);
    telemetry.set({ snapshot: snapshot(100, { throttle: 0.75 }) });
    expect(throttle.store.get().pending).toBeNull();
  });

  it('steps from the latest position and clamps to idle and full', () => {
    const { sent, throttle } = setup();
    throttle.step(1);
    throttle.step(1);
    expect(throttle.position()).toBeCloseTo(0.6 + 2 * THROTTLE_STEP, 9);
    throttle.set(1.4);
    expect(throttle.position()).toBe(1);
    throttle.set(-1);
    expect(throttle.position()).toBe(0);
    expect(sent).toHaveLength(4);
  });

  it('maps F1-F4 and -/= to idle, less, more and full', () => {
    const { throttle } = setup();
    expect(throttle.handleKey('F4')).toBe(true);
    expect(throttle.position()).toBe(1);
    throttle.handleKey('F2');
    expect(throttle.position()).toBe(0.95);
    throttle.handleKey('F1');
    expect(throttle.position()).toBe(0);
    throttle.handleKey('=');
    expect(throttle.position()).toBe(THROTTLE_STEP);
    expect(throttle.handleKey('x')).toBe(false);
  });

  it('does nothing for a recorded flight, which has no throttle', () => {
    const { sent, throttle } = setup(null);
    expect(throttle.position()).toBeNull();
    throttle.handleKey('F4');
    expect(sent).toHaveLength(0);
  });
});

describe('EIS gauges', () => {
  it('places values along the scale, clamped at the ends', () => {
    expect(gaugeFraction(EIS_GAUGES.rpm, 1500)).toBe(0.5);
    expect(gaugeFraction(EIS_GAUGES.oilTemperature, 0)).toBe(0);
    expect(gaugeFraction(EIS_GAUGES.vacuum, 10)).toBe(1);
  });

  it('colours readings beyond their limits, but not exactly on them', () => {
    expect(gaugeAlert(EIS_GAUGES.rpm, 2700)).toBeNull();
    expect(gaugeAlert(EIS_GAUGES.rpm, 2750)).toBe('red');
    expect(gaugeAlert(EIS_GAUGES.rpm, 3200)).toBe('red');
    expect(gaugeAlert(EIS_GAUGES.oilPressure, 15)).toBe('red');
    expect(gaugeAlert(EIS_GAUGES.oilPressure, 20)).toBeNull();
    expect(gaugeAlert(EIS_GAUGES.oilPressure, 70)).toBeNull();
    expect(gaugeAlert(EIS_GAUGES.fuelQuantity, 3)).toBe('yellow');
    expect(gaugeAlert(EIS_GAUGES.fuelQuantity, 0.5)).toBe('red');
    expect(gaugeAlert(EIS_GAUGES.egt, 1300)).toBeNull();
  });
});
