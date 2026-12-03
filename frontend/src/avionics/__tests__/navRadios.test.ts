import {
  createNavRadios,
  formatNavFrequency,
  isLocalizerFrequency,
  stepKhz,
  stepMhz,
  VOLUME_SHOWN_MS,
} from '../navRadios';
import { InputRouter } from '../core/inputRouter';
import { BezelEvent, Direction, KnobId } from '../core/bezel';

const turn = (knob: KnobId, ring: 'outer' | 'inner', dir: Direction): BezelEvent => ({
  type: 'knobTurn',
  display: 'PFD',
  knob,
  ring,
  dir,
});
const push = (knob: KnobId): BezelEvent => ({ type: 'knobPush', display: 'PFD', knob });
const swapKey: BezelEvent = { type: 'key', display: 'PFD', key: 'NAV_SWAP' };

function setup() {
  const timers: { fn: () => void; ms: number }[] = [];
  const nav = createNavRadios({
    setTimer: (fn, ms) => timers.push({ fn, ms }),
    clearTimer: (handle) => {
      timers[(handle as number) - 1] = { fn: () => undefined, ms: 0 };
    },
  });
  const router = new InputRouter();
  router.push(nav.handle);
  const radio = (i: 0 | 1) => nav.store.get().radios[i];
  return { nav, router, radio, timers };
}

describe('NAV frequency steps', () => {
  it('steps the MHz with the large ring, wrapping 117 ↔ 108 and keeping the kHz', () => {
    expect(stepMhz(113_700, 1)).toBe(114_700);
    expect(stepMhz(117_950, 1)).toBe(108_950);
    expect(stepMhz(108_050, -1)).toBe(117_050);
  });

  it('steps 50 kHz with the small ring, wrapping within the MHz', () => {
    expect(stepKhz(113_700, 1)).toBe(113_750);
    expect(stepKhz(113_950, 1)).toBe(113_000);
    expect(stepKhz(113_000, -1)).toBe(113_950);
  });

  it('tells localizer channels (108.10–111.95, odd tenths) from VOR channels', () => {
    expect(isLocalizerFrequency(108_100)).toBe(true);
    expect(isLocalizerFrequency(109_350)).toBe(true);
    expect(isLocalizerFrequency(111_950)).toBe(true);
    expect(isLocalizerFrequency(108_000)).toBe(false);
    expect(isLocalizerFrequency(108_200)).toBe(false);
    expect(isLocalizerFrequency(112_100)).toBe(false);
  });

  it('formats frequencies with two decimals', () => {
    expect(formatNavFrequency(108_000)).toBe('108.00');
    expect(formatNavFrequency(113_750)).toBe('113.75');
  });
});

describe('NAV controls', () => {
  it('tunes the standby frequency of the radio in the tuning box', () => {
    const { router, radio } = setup();
    const active = radio(0).active;
    router.dispatch(turn('NAV', 'outer', 'inc'));
    router.dispatch(turn('NAV', 'inner', 'inc'));
    expect(radio(0)).toMatchObject({ standby: 109_050, active });
    expect(radio(1).standby).toBe(108_000);
  });

  it('moves the tuning box between NAV1 and NAV2 with the NAV knob push', () => {
    const { nav, router, radio } = setup();
    router.dispatch(push('NAV'));
    expect(nav.store.get().tuning).toBe(1);
    router.dispatch(turn('NAV', 'inner', 'dec'));
    expect(radio(1).standby).toBe(108_950);
    router.dispatch(push('NAV'));
    expect(nav.store.get().tuning).toBe(0);
  });

  it('swaps standby and active of the tuned radio with the transfer key', () => {
    const { router, radio } = setup();
    const { active, standby } = radio(0);
    router.dispatch(swapKey);
    expect(radio(0)).toMatchObject({ active: standby, standby: active });
    expect(radio(1).active).toBe(113_700);
  });

  it('sets the volume 0–100% and shows it for two seconds', () => {
    const { nav, router, radio, timers } = setup();
    router.dispatch(turn('NAV_VOL', 'inner', 'inc'));
    expect(radio(0).volume).toBe(55);
    expect(nav.store.get().volumeShown).toBe(0);
    expect(timers.at(-1)?.ms).toBe(VOLUME_SHOWN_MS);
    timers.at(-1)?.fn();
    expect(nav.store.get().volumeShown).toBeNull();

    for (let i = 0; i < 30; i++) router.dispatch(turn('NAV_VOL', 'inner', 'inc'));
    expect(radio(0).volume).toBe(100);
  });

  it('turns the Morse identifier on and off for the tuned radio with the VOL/ID push', () => {
    const { router, radio } = setup();
    router.dispatch(push('NAV_VOL'));
    expect(radio(0).idOn).toBe(true);
    expect(radio(1).idOn).toBe(false);
    router.dispatch(push('NAV_VOL'));
    expect(radio(0).idOn).toBe(false);
  });

  it('loads a frequency into the standby field of the tuned radio', () => {
    const { nav, radio } = setup();
    nav.selectForTuning(1);
    nav.setStandby(115_500);
    expect(radio(1).standby).toBe(115_500);
  });
});
