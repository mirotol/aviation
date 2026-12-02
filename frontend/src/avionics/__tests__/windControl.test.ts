import { createStore } from '../core/store';
import {
  createWindControl,
  DEFAULT_CUSTOM_WIND,
  parseCustomWind,
  sameWind,
  WIND_PRESETS,
  WindSetting,
} from '../windControl';
import { FlightSnapshot } from '../../providers/WebSocketContext';

const LIGHT: WindSetting = { preset: 'LIGHT', direction: null, speed: null };

const snapshot = (wind: WindSetting | null): FlightSnapshot => ({
  timestamp: 0,
  attitude: { pitch: 0, roll: 0, heading: 40 },
  altitude: { altitude: 3000, kollsmanPressure: 29.92, verticalSpeed: 0 },
  airSpeed: { indicated: 110, trueAirspeed: 115 },
  groundTrack: { groundSpeed: 120, track: 44 },
  position: { latitude: 60, longitude: 25 },
  progress: null,
  engine: null,
  simulator: wind === null ? null : { wind },
});

const setup = (wind: WindSetting | null = LIGHT, connected = true) => {
  const telemetry = createStore<{ snapshot: FlightSnapshot | null }>({ snapshot: snapshot(wind) });
  const sent: { destination: string; body: unknown }[] = [];
  const control = createWindControl({
    telemetry,
    send: (destination, body) => {
      if (!connected) return false;
      sent.push({ destination, body });
      return true;
    },
  });
  return { telemetry, sent, control };
};

describe('wind control', () => {
  it('lists the presets in the selector order', () => {
    expect(WIND_PRESETS.map((p) => p.preset)).toEqual([
      'CALM',
      'LIGHT',
      'STRONG',
      'SHEAR',
      'CUSTOM',
    ]);
  });

  it('describes the shear layer the backend flies (WindProfile.SHEAR)', () => {
    const shear = WIND_PRESETS.find((p) => p.preset === 'SHEAR');
    expect(shear?.label).toBe('Shear');
    expect(shear?.description).toBe(
      '270° at 5 kt up to 2,700 ft, shearing to 270° at 25 kt by 3,200 ft'
    );
  });

  it('sends the shear preset without a direction or speed', () => {
    const { telemetry, sent, control } = setup();
    expect(control.selectPreset('SHEAR')).toBe(true);
    const shear: WindSetting = { preset: 'SHEAR', direction: null, speed: null };
    expect(sent).toEqual([{ destination: '/app/wind', body: shear }]);
    expect(control.active()).toEqual(shear);

    telemetry.set({ snapshot: snapshot(shear) });
    expect(control.store.get().pending).toBeNull();
    expect(control.active()).toEqual(shear);
    expect(sameWind(shear, { preset: 'SHEAR', direction: null, speed: null })).toBe(true);
    expect(sameWind(shear, LIGHT)).toBe(false);
  });

  it('leaves the shear preset for Custom with the default wind', () => {
    const { sent, control } = setup({ preset: 'SHEAR', direction: null, speed: null });
    expect(control.customFields()).toEqual({
      direction: String(DEFAULT_CUSTOM_WIND.direction),
      speed: String(DEFAULT_CUSTOM_WIND.speed),
    });
    control.selectPreset('CUSTOM');
    expect(sent.at(-1)?.body).toEqual({ preset: 'CUSTOM', ...DEFAULT_CUSTOM_WIND });
  });

  it('sends a preset and shows it until the aircraft reports it', () => {
    const { telemetry, sent, control } = setup();
    expect(control.active()).toEqual(LIGHT);

    control.selectPreset('STRONG');
    const strong = { preset: 'STRONG', direction: null, speed: null };
    expect(sent).toEqual([{ destination: '/app/wind', body: strong }]);
    expect(control.active()).toEqual(strong);

    telemetry.set({ snapshot: snapshot(LIGHT) }); // not there yet
    expect(control.store.get().pending).toEqual(strong);
    telemetry.set({ snapshot: snapshot({ preset: 'STRONG', direction: null, speed: null }) });
    expect(control.store.get().pending).toBeNull();
  });

  it('sends Custom with the default wind, and edits apply only when asked', () => {
    const { sent, control } = setup();
    expect(control.customFields()).toEqual({
      direction: String(DEFAULT_CUSTOM_WIND.direction),
      speed: String(DEFAULT_CUSTOM_WIND.speed),
    });
    control.selectPreset('CUSTOM');
    expect(sent.at(-1)?.body).toEqual({ preset: 'CUSTOM', direction: 270, speed: 20 });

    control.editCustom('direction', '90');
    control.editCustom('speed', '35');
    expect(sent).toHaveLength(1);
    expect(control.customFields()).toEqual({ direction: '90', speed: '35' });

    control.applyCustom();
    expect(sent.at(-1)?.body).toEqual({ preset: 'CUSTOM', direction: 90, speed: 35 });
    expect(control.store.get().draft).toBeNull();
    expect(control.customFields()).toEqual({ direction: '90', speed: '35' });
  });

  it('shows the custom wind the aircraft reports, as after a reload', () => {
    const { control } = setup({ preset: 'CUSTOM', direction: 180, speed: 12 });
    expect(control.active()?.preset).toBe('CUSTOM');
    expect(control.customFields()).toEqual({ direction: '180', speed: '12' });
  });

  it('flags an invalid custom field instead of sending it', () => {
    const { sent, control } = setup();
    control.editCustom('speed', '150');
    expect(control.applyCustom()).toBe(false);
    expect(sent).toHaveLength(0);
    expect(control.store.get().error?.field).toBe('speed');

    control.editCustom('speed', '15');
    expect(control.store.get().error).toBeNull();
    control.editCustom('direction', '400');
    control.selectPreset('CUSTOM');
    expect(control.store.get().error?.field).toBe('direction');
    expect(sent).toHaveLength(0);
  });

  it('does nothing for a recorded flight, which has no wind setting', () => {
    const { sent, control } = setup(null);
    expect(control.active()).toBeNull();
    expect(control.selectPreset('CALM')).toBe(false);
    expect(control.applyCustom()).toBe(false);
    expect(sent).toHaveLength(0);
  });

  it('keeps the old selection when there is no connection', () => {
    const { control } = setup(LIGHT, false);
    expect(control.selectPreset('CALM')).toBe(false);
    expect(control.active()).toEqual(LIGHT);
  });

  it('clears a pending change when the aircraft goes away', () => {
    const { telemetry, control } = setup();
    control.selectPreset('CALM');
    telemetry.set({ snapshot: snapshot(null) });
    expect(control.store.get().pending).toBeNull();
  });
});

describe('custom wind validation', () => {
  it('accepts whole degrees 0-360 and whole knots 0-99', () => {
    expect(parseCustomWind({ direction: ' 360 ', speed: '99' })).toEqual({
      ok: true,
      setting: { preset: 'CUSTOM', direction: 360, speed: 99 },
    });
    expect(parseCustomWind({ direction: '0', speed: '0' }).ok).toBe(true);
  });

  it.each([
    ['361', '10', 'direction'],
    ['', '10', 'direction'],
    ['-5', '10', 'direction'],
    ['27.5', '10', 'direction'],
    ['270', '100', 'speed'],
    ['270', 'abc', 'speed'],
    ['270', '', 'speed'],
  ])('rejects %p at %p kt (%s)', (direction, speed, field) => {
    const result = parseCustomWind({ direction, speed });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.field).toBe(field);
  });

  it('compares presets by name and custom winds by value', () => {
    expect(sameWind(LIGHT, { preset: 'LIGHT', direction: null, speed: null })).toBe(true);
    const custom = { preset: 'CUSTOM' as const, direction: 90, speed: 10 };
    expect(sameWind(custom, { ...custom })).toBe(true);
    expect(sameWind(custom, { ...custom, speed: 11 })).toBe(false);
    expect(sameWind(custom, LIGHT)).toBe(false);
  });
});
