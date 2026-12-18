import {
  COM_VOLUME_SHOWN_MS,
  createComRadios,
  EMERGENCY_KHZ,
  formatComFrequency,
  INITIAL_COM_RADIOS,
  isComChannel,
  stepComKhz,
  stepComMhz,
} from '../comRadios';
import { InputRouter } from '../core/inputRouter';
import { BezelEvent, Direction, DisplayId, KEY_HOLD_MS, KnobId } from '../core/bezel';

const turn = (knob: KnobId, ring: 'outer' | 'inner', dir: Direction): BezelEvent => ({
  type: 'knobTurn',
  display: 'PFD',
  knob,
  ring,
  dir,
});
const push = (knob: KnobId): BezelEvent => ({ type: 'knobPush', display: 'PFD', knob });
const swapKey = (display: DisplayId = 'PFD'): BezelEvent => ({
  type: 'key',
  display,
  key: 'COM_SWAP',
});
const emergHold: BezelEvent = { type: 'keyHold', display: 'PFD', key: 'COM_SWAP' };

function setup() {
  const timers: { fn: () => void; ms: number }[] = [];
  const com = createComRadios({
    setTimer: (fn, ms) => timers.push({ fn, ms }),
    clearTimer: (handle) => {
      timers[(handle as number) - 1] = { fn: () => undefined, ms: 0 };
    },
  });
  const router = new InputRouter();
  router.push(com.handle);
  const radio = (i: 0 | 1) => com.store.get().radios[i];
  return { com, router, radio, timers };
}

describe('COM frequency steps', () => {
  it('steps the MHz with the large ring, wrapping 136 ↔ 118 and keeping the kHz', () => {
    expect(stepComMhz(118_600, 1)).toBe(119_600);
    expect(stepComMhz(136_975, 1)).toBe(118_975);
    expect(stepComMhz(118_005, -1)).toBe(136_005);
  });

  it('steps 25 kHz channels with the small ring at 25 kHz spacing, wrapping within the MHz', () => {
    expect(stepComKhz(118_600, 1, '25')).toBe(118_625);
    expect(stepComKhz(118_975, 1, '25')).toBe(118_000);
    expect(stepComKhz(118_000, -1, '25')).toBe(118_975);
  });

  it('steps a frequency between 25 kHz channels to the channel on that side', () => {
    expect(stepComKhz(118_610, 1, '25')).toBe(118_625);
    expect(stepComKhz(118_610, -1, '25')).toBe(118_600);
  });

  it('steps through the 8.33 kHz channel names in order, wrapping .990 ↔ .000', () => {
    const names: number[] = [];
    let khz = 121_975;
    for (let i = 0; i < 6; i++) names.push((khz = stepComKhz(khz, 1, '8.33')));
    expect(names).toEqual([121_980, 121_985, 121_990, 121_000, 121_005, 121_010]);
    expect(stepComKhz(121_025, -1, '8.33')).toBe(121_015);
  });

  it('has 760 channels at 25 kHz and 3040 at 8.33 kHz (4.2 "Frequency Spacing")', () => {
    const count = (spacing: '25' | '8.33') => {
      let n = 0;
      for (let khz = 118_000; khz <= 137_000; khz += 5) if (isComChannel(khz, spacing)) n++;
      return n;
    };
    expect(count('25')).toBe(760);
    expect(count('8.33')).toBe(3040);
    expect(isComChannel(136_990, '8.33')).toBe(true);
    expect(isComChannel(136_990, '25')).toBe(false);
    expect(isComChannel(118_020, '8.33')).toBe(false);
    expect(isComChannel(117_975, '25')).toBe(false);
  });

  it('formats frequencies with three decimals', () => {
    expect(formatComFrequency(118_600)).toBe('118.600');
    expect(formatComFrequency(121_005)).toBe('121.005');
  });

  it('starts on channels the radios can tune, at 8.33 kHz spacing', () => {
    expect(INITIAL_COM_RADIOS.spacing).toBe('8.33');
    for (const r of INITIAL_COM_RADIOS.radios) {
      expect(isComChannel(r.active, '8.33')).toBe(true);
      expect(isComChannel(r.standby, '8.33')).toBe(true);
    }
  });
});

describe('COM controls', () => {
  it('tunes the standby frequency of the radio in the tuning box', () => {
    const { router, radio } = setup();
    const { active, standby } = radio(0);
    router.dispatch(turn('COM', 'outer', 'inc'));
    router.dispatch(turn('COM', 'inner', 'inc'));
    expect(radio(0)).toMatchObject({ standby: stepComKhz(standby + 1000, 1, '8.33'), active });
    expect(radio(1)).toEqual(INITIAL_COM_RADIOS.radios[1]);
  });

  it('follows the channel spacing setting', () => {
    const { com, router, radio } = setup();
    com.setSpacing('25');
    router.dispatch(turn('COM', 'inner', 'inc'));
    expect(radio(0).standby).toBe(121_825);
  });

  it('moves the tuning box between COM1 and COM2 with the COM knob push', () => {
    const { com, router, radio } = setup();
    router.dispatch(push('COM'));
    expect(com.store.get().tuning).toBe(1);
    router.dispatch(turn('COM', 'inner', 'dec'));
    expect(radio(1).standby).toBe(121_490);
    router.dispatch(push('COM'));
    expect(com.store.get().tuning).toBe(0);
  });

  it('swaps standby and active of the tuned radio with the transfer key, from either bezel', () => {
    const { router, radio } = setup();
    const { active, standby } = radio(0);
    router.dispatch(swapKey('MFD'));
    expect(radio(0)).toMatchObject({ active: standby, standby: active });
    router.dispatch(swapKey());
    expect(radio(0)).toMatchObject({ active, standby });
    expect(radio(1)).toEqual(INITIAL_COM_RADIOS.radios[1]);
  });

  it('tunes 121.500 into COM1 active when the transfer key is held (EMERG)', () => {
    const { router, radio } = setup();
    expect(KEY_HOLD_MS.COM_SWAP).toBe(2000);
    router.dispatch(push('COM'));
    router.dispatch(emergHold);
    expect(radio(0)).toMatchObject({ active: EMERGENCY_KHZ, standby: 121_800 });
    expect(radio(1)).toEqual(INITIAL_COM_RADIOS.radios[1]);
  });

  it('sets the volume 0–100% of the tuned radio and shows it for two seconds', () => {
    const { com, router, radio, timers } = setup();
    router.dispatch(turn('COM_VOL', 'outer', 'dec'));
    expect(radio(0).volume).toBe(45);
    expect(com.store.get().volumeShown).toBe(0);
    expect(timers.at(-1)?.ms).toBe(COM_VOLUME_SHOWN_MS);
    timers.at(-1)?.fn();
    expect(com.store.get().volumeShown).toBeNull();

    for (let i = 0; i < 30; i++) router.dispatch(turn('COM_VOL', 'outer', 'dec'));
    expect(radio(0).volume).toBe(0);
    expect(radio(1).volume).toBe(50);
  });

  it('turns automatic squelch off and on for the tuned radio with the VOL/SQ push', () => {
    const { router, radio } = setup();
    router.dispatch(push('COM_VOL'));
    expect(radio(0).autoSquelch).toBe(false);
    expect(radio(1).autoSquelch).toBe(true);
    router.dispatch(push('COM_VOL'));
    expect(radio(0).autoSquelch).toBe(true);
  });

  it('leaves the NAV controls to the NAV radios', () => {
    const { router } = setup();
    expect(router.dispatch(turn('NAV', 'inner', 'inc'))).toBe(false);
    expect(router.dispatch({ type: 'key', display: 'PFD', key: 'NAV_SWAP' })).toBe(false);
  });
});
