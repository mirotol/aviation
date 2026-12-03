import { BezelEvent, KeyId } from '../core/bezel';
import { InputRouter } from '../core/inputRouter';
import { createPfd } from '../pfd/pfd';
import {
  createReferences,
  formatTimer,
  minimumsIndication,
  RESET_ALERTER,
  stepAlerter,
  timerReading,
  vspeedTape,
} from '../pfd/references';
import { createReferencesWindow, fromDigits, toDigits } from '../pfd/referencesWindow';
import { createNearestWindow } from '../pfd/nearestWindow';
import { AirportDetails, longestRunwayFt, Runway } from '../navData';
import { LatLon } from '../fms/geo';

const key = (k: KeyId): BezelEvent => ({ type: 'key', display: 'PFD', key: k });
const ent = key('ENT');
const clr = key('CLR');
const turn = (ring: 'outer' | 'inner', dir: 'inc' | 'dec' = 'inc'): BezelEvent => ({
  type: 'knobTurn',
  display: 'PFD',
  knob: 'FMS',
  ring,
  dir,
});
const large = (dir: 'inc' | 'dec' = 'inc') => turn('outer', dir);
const small = (dir: 'inc' | 'dec' = 'inc') => turn('inner', dir);
const softkey = (index: number): BezelEvent => ({ type: 'softkey', display: 'PFD', index });

describe('PFD Tmr/Ref and Nearest softkeys', () => {
  it('Tmr/Ref (slot 9) and Nearest (slot 10) open and close their windows', () => {
    const router = new InputRouter();
    const pfd = createPfd(router);
    expect(pfd.softkeys.store.get().visible[9]).toMatchObject({ label: 'Tmr/Ref' });
    expect(pfd.softkeys.store.get().visible[10]).toMatchObject({ label: 'Nearest' });

    router.dispatch(softkey(9));
    expect(pfd.store.get().menu).toBe('TMR_REF');
    router.dispatch(softkey(10));
    expect(pfd.store.get().menu).toBe('NEAREST');
    router.dispatch(softkey(10));
    expect(pfd.store.get().menu).toBeNull();
    // No bezel key is lit for a softkey window.
    router.dispatch(softkey(9));
    expect(pfd.activeKey()).toBeNull();
  });
});

describe('generic timer', () => {
  it('counts up, stops, resets', () => {
    const refs = createReferences();
    refs.timerActionPressed(0); // Start?
    expect(timerReading(refs.store.get().timer, 65_500).seconds).toBe(65);
    refs.timerActionPressed(65_500); // Stop?
    expect(refs.store.get().timer).toMatchObject({ seconds: 65, startedAt: null, canReset: true });
    expect(timerReading(refs.store.get().timer, 999_999).seconds).toBe(65);
    refs.timerActionPressed(70_000); // Reset?
    expect(refs.store.get().timer).toMatchObject({ seconds: 0, canReset: false });
  });

  it('counting down past zero counts up from zero', () => {
    const refs = createReferences();
    refs.setTimerSeconds(10, 0);
    refs.setTimerDirection('DN', 0);
    refs.timerActionPressed(0);
    expect(timerReading(refs.store.get().timer, 4_000)).toEqual({ seconds: 6, direction: 'DN' });
    expect(timerReading(refs.store.get().timer, 13_000)).toEqual({ seconds: 3, direction: 'UP' });
  });

  it('formats HH:MM:SS and converts to and from digits', () => {
    expect(formatTimer(3725)).toBe('01:02:05');
    expect(toDigits(3725)).toEqual([1, 0, 2, 0, 5]);
    expect(fromDigits([1, 0, 2, 0, 5])).toBe(3725);
  });
});

describe('Vspeed references', () => {
  it('defaults to the 172S POH speeds, all on', () => {
    const refs = createReferences().store.get().vspeeds;
    expect(refs.map((v) => [v.label, v.bug, v.speed, v.on])).toEqual([
      ['GLIDE', 'G', 68, true],
      ['Vr', 'R', 55, true],
      ['Vx', 'X', 62, true],
      ['Vy', 'Y', 74, true],
    ]);
  });

  it('draws enabled bugs, or below 20 kt lists them highest first', () => {
    const refs = createReferences();
    refs.setVSpeedOn('VR', false);
    const { vspeeds } = refs.store.get();
    expect(vspeedTape(vspeeds, 90).bugs.map((v) => v.bug)).toEqual(['G', 'X', 'Y']);
    expect(vspeedTape(vspeeds, 90).list).toEqual([]);
    const below = vspeedTape(vspeeds, 10);
    expect(below.bugs).toEqual([]);
    expect(below.list.map((v) => v.speed)).toEqual([74, 68, 62]);
  });
});

describe('minimums alerting', () => {
  const MDA = 1000;
  const fly = (altitudes: number[], onGround = false) =>
    altitudes.reduce((a, alt) => stepAlerter(a, alt, MDA, onGround), RESET_ALERTER);

  it('arms 150 ft above, reaches at the minimums, disables 50 ft above after', () => {
    expect(fly([1100]).armed).toBe(false);
    expect(fly([1200]).armed).toBe(true);
    expect(fly([1200, 1000]).reached).toBe(true);
    expect(fly([1200, 990, 1040]).disabled).toBe(false);
    expect(fly([1200, 990, 1050]).disabled).toBe(true);
    expect(fly([1200, 990, 1050, 1300, 990])).toMatchObject({ disabled: true, armed: false });
    expect(fly([1200, 1300], true).armed).toBe(false);
  });

  it('shows within 2500 ft: cyan, white within 100 ft, amber at or below', () => {
    const armed = fly([1200]);
    expect(minimumsIndication('OFF', MDA, 1050, armed)).toBe('hidden');
    expect(minimumsIndication('BARO', MDA, 3600, armed)).toBe('hidden');
    expect(minimumsIndication('BARO', MDA, 3400, armed)).toBe('cyan');
    expect(minimumsIndication('BARO', MDA, 1100, armed)).toBe('white');
    expect(minimumsIndication('BARO', MDA, 1000, armed)).toBe('amber');
    // Inhibited (never 150 ft above): no alert colours.
    expect(minimumsIndication('BARO', MDA, 1000, RESET_ALERTER)).toBe('cyan');
  });

  it('follows the aircraft through the references store', () => {
    const refs = createReferences();
    refs.setMinimumsMode('BARO');
    refs.setMinimumsFeet(1004);
    expect(refs.store.get().minimums.feet).toBe(1000);
    refs.setMinimumsFeet(20000);
    expect(refs.store.get().minimums.feet).toBe(16000);
    refs.setMinimumsFeet(1000);
    refs.update(1500, 90);
    expect(refs.store.get().indication).toBe('cyan');
    refs.update(1080, 90);
    expect(refs.store.get().indication).toBe('white');
    refs.update(995, 90);
    expect(refs.store.get().indication).toBe('amber');
    refs.setMinimumsMode('OFF');
    expect(refs.store.get().indication).toBe('hidden');
  });
});

describe('Timer/References Window', () => {
  const setup = () => {
    const references = createReferences();
    let now = 0;
    const close = jest.fn();
    const win = createReferencesWindow({ references, now: () => now, close });
    const send = (...events: BezelEvent[]) => events.forEach((e) => win.handle(e));
    return { references, win, close, send, setNow: (t: number) => (now = t) };
  };

  it('sets a count-down time, Dn, and starts it (2.2 steps 2–8)', () => {
    const { references, win, send, setNow } = setup();
    expect(win.field()).toEqual({ kind: 'timer' });
    send(small()); // start editing at the hours
    expect(win.store.get().timerEntry).toEqual({ digits: [0, 0, 0, 0, 0], index: 0 });
    send(large(), large(), small(), small()); // minutes ones → 2
    send(large(), small(), small(), small()); // seconds tens → 3
    send(ent);
    expect(references.store.get().timer.seconds).toBe(150);
    expect(win.field()).toEqual({ kind: 'updown' });
    send(small(), ent);
    expect(references.store.get().timer.direction).toBe('DN');
    expect(win.field()).toEqual({ kind: 'action' });
    send(ent); // Start?
    setNow(30_000);
    expect(timerReading(references.store.get().timer, 30_000).seconds).toBe(120);
  });

  it('CLR cancels a timer entry, then closes the window', () => {
    const { references, win, close, send } = setup();
    send(small(), small(), clr);
    expect(win.store.get().timerEntry).toBeNull();
    expect(references.store.get().timer.seconds).toBe(0);
    expect(close).not.toHaveBeenCalled();
    send(clr);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('edits a Vspeed and its On/Off (2.1)', () => {
    const { references, win, send } = setup();
    send(large(), large(), large(), large(), large()); // Vr value
    expect(win.field()).toEqual({ kind: 'vspeed', index: 1 });
    send(small(), small(), small());
    expect(references.store.get().vspeeds[1].speed).toBe(58);
    send(ent);
    expect(win.field()).toEqual({ kind: 'vspeedOn', index: 1 });
    send(small('dec'));
    expect(references.store.get().vspeeds[1].on).toBe(false);
    send(small('inc'));
    expect(references.store.get().vspeeds[1].on).toBe(true);
  });

  it('sets BARO minimums; the altitude field exists only with MINS on (2.3)', () => {
    const { references, win, send } = setup();
    const last = () => win.fields().length - 1;
    send(...Array.from({ length: 20 }, () => large()));
    expect(win.field()).toEqual({ kind: 'minsMode' });
    expect(win.fields()[last()]).toEqual({ kind: 'minsMode' });
    send(small(), ent);
    expect(references.store.get().minimums.mode).toBe('BARO');
    expect(win.field()).toEqual({ kind: 'minsValue' });
    send(small(), small(), small());
    expect(references.store.get().minimums.feet).toBe(30);
    send(small('dec'), small('dec'), small('dec'), small('dec'));
    expect(references.store.get().minimums.feet).toBe(0);
  });

  it('page menu: all references off, restore defaults (2.1)', () => {
    const { references, win, send } = setup();
    references.setVSpeed('VX', 70);
    send(key('MENU'));
    expect(win.store.get().menu).toBe(0);
    send(small(), ent); // All References Off
    expect(win.store.get().menu).toBeNull();
    expect(references.store.get().vspeeds.every((v) => !v.on)).toBe(true);
    send(key('MENU'), large(), large(), ent); // Restore Defaults
    expect(references.store.get().vspeeds[2].speed).toBe(62);
    expect(references.store.get().vspeeds.every((v) => !v.on)).toBe(true);
    send(key('MENU'), clr);
    expect(win.store.get().menu).toBeNull();
  });
});

describe('PFD Nearest Airports Window', () => {
  const HOME: LatLon = { latitude: 39, longitude: -95 };
  const runway = (lengthFt: number, closed = false): Runway => ({
    lengthFt,
    surfaceType: 'HARD',
    closed,
  });
  const airport = (id: number, ident: string, nm: number, runways: Runway[]): AirportDetails => ({
    airport: { id, ident, type: 'small_airport', latitude: 39 + nm / 60, longitude: -95 },
    runways,
    associatedNavaids: [],
  });
  const KAAA = airport(1, 'KAAA', 12, [runway(4000), runway(6000, true)]);
  const KBBB = airport(2, 'KBBB', 3, [runway(5000)]);
  const KCCC = airport(3, 'KCCC', 25, [runway(3200)]);

  const setup = () => {
    const close = jest.fn();
    const win = createNearestWindow({
      airports: () => [KAAA, KBBB, KCCC],
      position: () => HOME,
      close,
    });
    const ident = () => win.selected()?.item.airport.ident;
    return { win, close, ident };
  };

  it('lists by distance with the first highlighted; the FMS knob scrolls', () => {
    const { win, ident } = setup();
    expect(win.list().map((r) => r.item.airport.ident)).toEqual(['KBBB', 'KAAA', 'KCCC']);
    expect(ident()).toBe('KBBB');
    win.handle(large());
    win.handle(small());
    expect(ident()).toBe('KCCC');
    win.handle(small()); // stops at the end
    expect(ident()).toBe('KCCC');
    win.handle(large('dec'));
    expect(ident()).toBe('KAAA');
  });

  it('ENT shows Airport Information; ENT or CLR returns on the next airport', () => {
    const { win, close, ident } = setup();
    win.handle(ent);
    expect(win.store.get().info).toBe(true);
    expect(ident()).toBe('KBBB');
    win.handle(small()); // the cursor stays on BACK
    expect(ident()).toBe('KBBB');
    win.handle(ent);
    expect(win.store.get().info).toBe(false);
    expect(ident()).toBe('KAAA');
    win.handle(ent);
    win.handle(clr);
    expect(win.store.get().info).toBe(false);
    expect(ident()).toBe('KCCC');
    expect(close).not.toHaveBeenCalled();
    win.handle(clr);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('shows the longest open runway', () => {
    expect(longestRunwayFt(KAAA)).toBe(4000);
    expect(longestRunwayFt(airport(4, 'KDDD', 1, []))).toBeNull();
  });

  it('is empty without a position', () => {
    const win = createNearestWindow({
      airports: () => [KAAA],
      position: () => null,
      close: jest.fn(),
    });
    expect(win.list()).toEqual([]);
    expect(win.handle(ent)).toBe(true);
    expect(win.store.get().info).toBe(false);
  });
});
