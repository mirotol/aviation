import {
  afcsAnnunciation,
  AircraftState,
  altsCaptureDue,
  AP_DISCONNECT_FLASH_MS,
  AutopilotTargets,
  commandedTargets,
  createAutopilot,
  flightDirectorCommand,
  GA_PITCH_DEG,
  GlideslopeDeviation,
  glideslopeVerticalSpeed,
  GlidepathDeviation,
  glidepathVerticalSpeed,
  INITIAL_AUTOPILOT,
  rollHoldReference,
  targetsDiffer,
  NavMode,
  TO_PITCH_DEG,
  TRANSITION_FLASH_MS,
} from '../autopilot';
import { BezelEvent, KeyId } from '../core/bezel';

const LEVEL: AircraftState = {
  altitude: 3000,
  verticalSpeed: 0,
  airspeed: 110,
  trueAirspeed: 117,
  pitch: 2,
  roll: 0,
  heading: 123.6,
};

/**
 * An autopilot wired to a fake aircraft, CDI and clock the test can change. `crossTrack` is the
 * deviation in dots (1 NM per dot on the en-route GPS scale), from the `navMode` source.
 */
function setup(aircraft: AircraftState | null = { ...LEVEL }, crossTrack: number | null = null) {
  const env = {
    aircraft,
    crossTrack,
    navMode: 'GPS' as NavMode,
    /** With LOC as the source: the localizer received. */
    localizer: undefined as { course: number; hasGlideslope: boolean } | undefined,
    glideslope: null as GlideslopeDeviation | null,
    /** A GPS approach loaded in the active flight plan, for APR with GPS the source. */
    gpsApproach: null as { hasGlidepath: boolean } | null,
    glidepath: null as GlidepathDeviation | null,
    now: 1_000,
  };
  const ap = createAutopilot({
    aircraft: () => env.aircraft,
    navDeviation: () =>
      env.crossTrack === null
        ? null
        : { mode: env.navMode, dots: env.crossTrack, localizer: env.localizer },
    glideslope: () => env.glideslope,
    gpsApproach: () => env.gpsApproach,
    glidepath: () => env.glidepath,
    now: () => env.now,
  });
  const press = (key: KeyId, display: 'PFD' | 'MFD' = 'MFD') =>
    ap.handle({ type: 'key', display, key });
  const fly = (patch: Partial<AircraftState>) => {
    env.aircraft = { ...(env.aircraft ?? LEVEL), ...patch };
    ap.update();
  };
  const state = () => ap.store.get();
  const annunciation = () => afcsAnnunciation(state());
  return { ap, env, press, fly, state, annunciation };
}

const turn = (knob: 'HDG' | 'ALT', ring: 'outer' | 'inner', dir: 'inc' | 'dec'): BezelEvent => ({
  type: 'knobTurn',
  display: 'MFD',
  knob,
  ring,
  dir,
});

describe('autopilot knobs', () => {
  it('turns the heading bug one degree per click and wraps through north', () => {
    const { ap, state } = setup();
    ap.store.set({ selectedHeading: 359 });
    ap.handle(turn('HDG', 'outer', 'inc'));
    expect(state().selectedHeading).toBe(0);
    ap.handle(turn('HDG', 'inner', 'dec'));
    expect(state().selectedHeading).toBe(359);
  });

  it('syncs the heading bug to the current heading when HDG is pushed', () => {
    const { ap, state } = setup();
    ap.handle({ type: 'knobPush', display: 'MFD', knob: 'HDG' });
    expect(state().selectedHeading).toBe(124);
  });

  it('sets altitude in thousands with the large knob and hundreds with the small one', () => {
    const { ap, state } = setup();
    ap.handle(turn('ALT', 'outer', 'inc'));
    ap.handle(turn('ALT', 'inner', 'inc'));
    expect(state().selectedAltitude).toBe(INITIAL_AUTOPILOT.selectedAltitude + 1100);
    for (let i = 0; i < 10; i++) ap.handle(turn('ALT', 'outer', 'dec'));
    expect(state().selectedAltitude).toBe(0);
  });
});

describe('flight director and autopilot engagement', () => {
  it('starts with the autopilot and flight director off and an empty status box', () => {
    const { state, annunciation } = setup();
    expect(state().apEngaged).toBe(false);
    expect(state().fdActive).toBe(false);
    expect(annunciation()).toMatchObject({
      lateralActive: null,
      verticalActive: null,
      autopilot: null,
    });
  });

  it('FD turns the flight director on in ROL/PIT with ALTS armed, and off again', () => {
    const { press, state, annunciation } = setup({ ...LEVEL, pitch: 3.2 });
    press('FD');
    expect(state().fdActive).toBe(true);
    expect(state().pitchReference).toBe(3);
    expect(annunciation()).toMatchObject({
      lateralActive: 'ROL',
      verticalActive: 'PIT',
      verticalArmed: 'ALTS',
      autopilot: null,
    });
    press('FD', 'PFD');
    expect(state().fdActive).toBe(false);
    expect(annunciation().verticalActive).toBeNull();
  });

  it('AP engages with the flight director in ROL/PIT if it was off', () => {
    const { press, state, annunciation } = setup();
    press('AP');
    expect(state()).toMatchObject({ apEngaged: true, fdActive: true });
    expect(annunciation()).toMatchObject({
      lateralActive: 'ROL',
      verticalActive: 'PIT',
      autopilot: 'engaged',
    });
  });

  it('AP engages in the flight director modes already selected', () => {
    const { press, state } = setup();
    press('AFCS_HDG');
    press('AFCS_ALT');
    press('AP');
    expect(state()).toMatchObject({ lateralMode: 'HDG', verticalMode: 'ALT', apEngaged: true });
  });

  it('the FD key does nothing while the autopilot is engaged', () => {
    const { press, state } = setup();
    press('AP');
    press('FD');
    expect(state().fdActive).toBe(true);
  });

  it('AP disconnect flashes a yellow AP for five seconds and leaves the flight director on', () => {
    const { press, env, fly, state, annunciation } = setup();
    press('AP');
    fly({ pitch: 4 });
    press('AP');
    expect(state()).toMatchObject({ apEngaged: false, fdActive: true, manualPitch: 4 });
    expect(annunciation().autopilot).toBe('disconnected');

    env.now += AP_DISCONNECT_FLASH_MS - 1;
    fly({});
    expect(annunciation().autopilot).toBe('disconnected');
    env.now += 1;
    fly({});
    expect(annunciation().autopilot).toBeNull();
  });
});

describe('lateral modes', () => {
  it('HDG selects heading mode (turning the flight director on in PIT) and deselects to ROL', () => {
    const { press, fly, state } = setup();
    press('AFCS_HDG');
    expect(state()).toMatchObject({ fdActive: true, lateralMode: 'HDG', verticalMode: 'PIT' });
    fly({ roll: 15 });
    press('AFCS_HDG');
    expect(state()).toMatchObject({ lateralMode: 'ROL', rollReference: 15 });
  });

  it('ROL rolls wings level under 6° of bank and limits the bank to 22°', () => {
    expect(rollHoldReference(5)).toBe(0);
    expect(rollHoldReference(-12)).toBe(-12);
    expect(rollHoldReference(30)).toBe(22);
  });

  it('NAV needs an active GPS course', () => {
    const { press, state } = setup(LEVEL, null);
    press('AFCS_NAV');
    expect(state().fdActive).toBe(false);
  });

  it('NAV captures GPS within one dot, and pressing it again reverts to ROL', () => {
    const { press, state, annunciation } = setup(LEVEL, 0.4);
    press('AFCS_NAV');
    expect(annunciation()).toMatchObject({ lateralActive: 'GPS', verticalActive: 'PIT' });
    press('AFCS_NAV');
    expect(state().lateralMode).toBe('ROL');
  });

  it('NAV arms GPS more than a dot off course and captures it with a flash', () => {
    const { press, env, fly, state, annunciation } = setup(LEVEL, 3);
    press('AFCS_HDG');
    press('AFCS_NAV');
    expect(annunciation()).toMatchObject({ lateralArmed: 'GPS', lateralActive: 'HDG' });

    env.crossTrack = 0.9;
    fly({});
    expect(annunciation()).toMatchObject({
      lateralArmed: null,
      lateralActive: 'GPS',
      lateralFlashing: true,
    });
    env.now += TRANSITION_FLASH_MS;
    fly({});
    expect(state().lateralFlashUntil).toBe(0);
  });

  it('pressing NAV while GPS is armed disarms it', () => {
    const { press, state } = setup(LEVEL, 3);
    press('AFCS_NAV');
    expect(state().lateralArmed).toBe('GPS');
    press('AFCS_NAV');
    expect(state()).toMatchObject({ lateralArmed: null, lateralMode: 'ROL' });
  });

  it('NAV flies the CDI source: VOR arms beyond a dot and captures within one', () => {
    const { press, env, fly, annunciation } = setup(LEVEL, 1.5);
    env.navMode = 'VOR';
    press('AFCS_NAV');
    expect(annunciation()).toMatchObject({ lateralArmed: 'VOR', lateralActive: 'ROL' });
    env.crossTrack = -0.5;
    fly({});
    expect(annunciation()).toMatchObject({ lateralArmed: null, lateralActive: 'VOR' });
  });

  it('NAV does nothing without a valid signal, but still disarms an armed mode', () => {
    const { press, env, state } = setup(LEVEL, null);
    env.navMode = 'VOR';
    press('AFCS_NAV');
    expect(state().fdActive).toBe(false);
    env.crossTrack = 3;
    press('AFCS_NAV');
    expect(state().lateralArmed).toBe('VOR');
    env.crossTrack = null;
    press('AFCS_NAV');
    expect(state().lateralArmed).toBeNull();
  });

  it('switching the CDI source rolls an active NAV mode to wings-level ROL, flashing', () => {
    const { ap, press, state, annunciation } = setup({ ...LEVEL, roll: 15 }, 0);
    press('AFCS_NAV');
    expect(state().lateralMode).toBe('GPS');
    ap.navSourceChanged();
    expect(state()).toMatchObject({ lateralMode: 'ROL', rollReference: 0, lateralArmed: null });
    expect(annunciation().lateralFlashing).toBe(true);
  });

  it('switching the CDI source cancels an armed NAV mode', () => {
    const { ap, press, state } = setup(LEVEL, 3);
    press('AFCS_HDG');
    press('AFCS_NAV');
    ap.navSourceChanged();
    expect(state()).toMatchObject({ lateralMode: 'HDG', lateralArmed: null });
  });

  it('tuning a different VOR in VOR mode reverts to ROL with VOR armed', () => {
    const { ap, press, env, fly, state } = setup(LEVEL, 0);
    env.navMode = 'VOR';
    press('AFCS_NAV');
    expect(state().lateralMode).toBe('VOR');
    ap.navStationChanged();
    expect(state()).toMatchObject({ lateralMode: 'ROL', lateralArmed: 'VOR' });
    // The new station arrives on course: VOR captures again.
    fly({});
    expect(state()).toMatchObject({ lateralMode: 'VOR', lateralArmed: null });
  });

  it('losing the VOR signal in VOR mode reverts to ROL and waits with VOR armed', () => {
    const { press, env, fly, state } = setup(LEVEL, 0);
    env.navMode = 'VOR';
    press('AFCS_NAV');
    env.crossTrack = null;
    fly({});
    expect(state()).toMatchObject({ lateralMode: 'ROL', rollReference: 0, lateralArmed: 'VOR' });
  });

  it('APR on GPS only turns the flight director on: there is no approach to arm', () => {
    const { press, state, annunciation } = setup(LEVEL, 0);
    press('APR');
    expect(state()).toMatchObject({ fdActive: true, lateralMode: 'ROL', lateralArmed: null });
    press('AFCS_HDG');
    press('APR'); // leaves the selected modes alone
    expect(annunciation()).toMatchObject({ lateralActive: 'HDG', lateralArmed: null });
  });

  it('losing the GPS course reverts GPS to ROL with the wings level', () => {
    const { press, env, fly, state } = setup({ ...LEVEL, roll: 15 }, 0);
    press('AFCS_NAV');
    env.crossTrack = null;
    fly({});
    expect(state()).toMatchObject({ lateralMode: 'ROL', rollReference: 0 });
  });
});

describe('vertical modes', () => {
  it('ALT holds the current altitude to the nearest 10 ft and deselects to PIT', () => {
    const { press, state, annunciation } = setup({ ...LEVEL, altitude: 3456 });
    press('AFCS_ALT');
    expect(annunciation()).toMatchObject({
      lateralActive: 'ROL',
      verticalActive: 'ALT',
      verticalReference: '3460FT',
      verticalArmed: null,
    });
    press('AFCS_ALT');
    expect(state().verticalMode).toBe('PIT');
  });

  it('VS holds the current vertical speed to the nearest 100 fpm; NOSE UP/DN step 100 fpm', () => {
    const { press, state, annunciation } = setup({ ...LEVEL, verticalSpeed: 460 });
    press('VS');
    expect(annunciation()).toMatchObject({
      verticalActive: 'VS',
      verticalReference: '↑500FPM',
      verticalArmed: 'ALTS',
    });
    press('NOSE_UP');
    expect(state().verticalSpeedReference).toBe(600);
    for (let i = 0; i < 12; i++) press('NOSE_DN');
    expect(annunciation().verticalReference).toBe('↓600FPM');
    for (let i = 0; i < 30; i++) press('NOSE_UP');
    expect(state().verticalSpeedReference).toBe(1500);
  });

  it('FLC holds the current airspeed; NOSE UP slows it and NOSE DN speeds it up by 1 kt', () => {
    const { press, state, annunciation } = setup({ ...LEVEL, airspeed: 96.4 });
    press('FLC');
    expect(annunciation()).toMatchObject({ verticalActive: 'FLC', verticalReference: '96KT' });
    press('NOSE_UP');
    expect(state()).toMatchObject({ airspeedReference: 95 });
    press('NOSE_DN');
    press('NOSE_DN');
    expect(state().airspeedReference).toBe(97);
  });

  it('NOSE UP/DN change the pitch reference by 0.5° within +20°/-15° in PIT', () => {
    const { press, state } = setup();
    press('FD');
    press('NOSE_UP');
    expect(state().pitchReference).toBe(2.5);
    for (let i = 0; i < 60; i++) press('NOSE_UP');
    expect(state().pitchReference).toBe(20);
    for (let i = 0; i < 100; i++) press('NOSE_DN');
    expect(state().pitchReference).toBe(-15);
  });

  it('NOSE UP/DN do nothing with the flight director off', () => {
    const { press, state } = setup();
    press('NOSE_UP');
    expect(state()).toEqual(INITIAL_AUTOPILOT);
  });

  it('captures the selected altitude: ALTS armed, then ALTS active with ALT armed, then ALT', () => {
    const { ap, press, env, fly, state, annunciation } = setup({ ...LEVEL, verticalSpeed: 500 });
    ap.store.set({ selectedAltitude: 5000 });
    press('VS');
    fly({ altitude: 4000 });
    expect(state().verticalMode).toBe('VS');

    fly({ altitude: 4900 }); // 100 ft to go at 500 fpm: not yet (|VS| / 6 = 83 ft)
    expect(state().verticalMode).toBe('VS');

    fly({ altitude: 4920 }); // 80 ft to go: start the level-off
    expect(annunciation()).toMatchObject({
      verticalActive: 'ALTS',
      verticalReference: '5000FT',
      verticalArmed: 'ALT',
      verticalFlashing: true,
    });

    env.now += 2_000;
    fly({ altitude: 4970, verticalSpeed: 90 }); // 30 ft to go: still capturing
    expect(state().verticalMode).toBe('ALTS');

    fly({ altitude: 4985, verticalSpeed: 45 }); // within 20 ft: ALT takes over
    expect(annunciation()).toMatchObject({
      verticalActive: 'ALT',
      verticalReference: '5000FT',
      verticalArmed: null,
      verticalFlashing: true,
    });
    expect(state().altitudeReference).toBe(5000);
  });

  it('starts the capture within |VS| / 6 ft, and only when moving toward the altitude', () => {
    expect(altsCaptureDue(400, -800)).toBe(false); // moving away
    expect(altsCaptureDue(-200, -700)).toBe(false); // 200 ft > 117 ft
    expect(altsCaptureDue(-100, -700)).toBe(true);
    expect(altsCaptureDue(40, 0)).toBe(false);
    expect(altsCaptureDue(15, 0)).toBe(true); // within the 20 ft ALT band
  });

  it('turning the ALT knob during ALTS reverts to PIT with ALTS armed for the new altitude', () => {
    const { ap, press, fly, state, annunciation } = setup({ ...LEVEL, verticalSpeed: 500 });
    ap.store.set({ selectedAltitude: 4000 });
    press('VS');
    fly({ altitude: 3920, pitch: 4 });
    expect(state().verticalMode).toBe('ALTS');
    ap.handle(turn('ALT', 'outer', 'inc'));
    expect(annunciation()).toMatchObject({ verticalActive: 'PIT', verticalArmed: 'ALTS' });
    expect(state().pitchReference).toBe(4);
  });

  it('turning the ALT knob in ALT changes only the selected altitude', () => {
    const { ap, press, state } = setup();
    press('AFCS_ALT');
    ap.handle(turn('ALT', 'outer', 'inc'));
    expect(state()).toMatchObject({
      verticalMode: 'ALT',
      altitudeReference: 3000,
      selectedAltitude: 4000,
    });
  });

  it('NOSE UP/DN do nothing in ALT (Table 7-2 lists them for PIT, VS and FLC only)', () => {
    const { press, state } = setup();
    press('AFCS_ALT');
    press('NOSE_UP');
    press('NOSE_DN');
    press('NOSE_DN');
    expect(state()).toMatchObject({ verticalMode: 'ALT', altitudeReference: 3000 });
  });

  it('VNV does nothing: there are no vertical profiles to fly', () => {
    const { press, state } = setup();
    expect(press('VNV')).toBe(false);
    expect(state().fdActive).toBe(false);
  });
});

describe('approach mode on a localizer (APR)', () => {
  /** Heading 123.6 on the LOC 124 course: a glideslope `errorDeg` above the 3° path, 5 NM out. */
  const gs = (errorDeg: number): GlideslopeDeviation => {
    const distanceFt = 5 * 6076.12;
    const heightFt = distanceFt * Math.tan(((3 + errorDeg) * Math.PI) / 180);
    return { errorDeg, angleDeg: 3, distanceFt, heightFt };
  };
  const ils = (dots: number) => {
    const t = setup(LEVEL, dots);
    t.env.navMode = 'LOC';
    t.env.localizer = { course: 124, hasGlideslope: true };
    t.env.glideslope = gs(-0.5); // below the path, as when joining it from below
    return t;
  };

  it('arms LOC and GS beyond one dot, and captures LOC within one dot', () => {
    const { press, env, fly, state, annunciation } = ils(2);
    press('AFCS_HDG');
    press('APR');
    expect(annunciation()).toMatchObject({
      lateralArmed: 'LOC',
      lateralActive: 'HDG',
      verticalActive: 'PIT',
      verticalArmed: 'ALTS',
      verticalApproachArmed: 'GS',
    });
    env.crossTrack = 0.5;
    fly({});
    expect(state()).toMatchObject({ lateralMode: 'LOC', lateralArmed: null, approach: true });
    expect(annunciation().lateralFlashing).toBe(true);
  });

  it('captures LOC at once within a dot, and arms no GS for a localizer without one', () => {
    const { press, env, annunciation } = ils(0.4);
    env.localizer = { course: 124, hasGlideslope: false };
    press('APR');
    expect(annunciation()).toMatchObject({
      lateralActive: 'LOC',
      lateralArmed: null,
      verticalApproachArmed: null,
    });
  });

  it("doesn't capture LOC with the heading more than 105° off the localizer course", () => {
    const { press, env, fly, state } = ils(0.4);
    env.localizer = { course: 124 + 110, hasGlideslope: true };
    press('APR');
    expect(state()).toMatchObject({ lateralMode: 'ROL', lateralArmed: 'LOC' });
    fly({ heading: 200 }); // turned to within 105°
    expect(state().lateralMode).toBe('LOC');
  });

  it('captures GS within 0.1° of the path once LOC is active, from ALT, with ALTS off', () => {
    const { press, env, fly, state, annunciation } = ils(2);
    press('AFCS_ALT');
    press('APR');
    env.glideslope = gs(-0.05);
    fly({});
    expect(state().verticalMode).toBe('ALT'); // LOC is still only armed
    env.crossTrack = 0;
    fly({});
    expect(annunciation()).toMatchObject({
      lateralActive: 'LOC',
      verticalActive: 'GS',
      verticalFlashing: true,
      verticalArmed: null,
      verticalApproachArmed: null,
      verticalReference: null,
    });
  });

  it('reverts GS to PIT when the glideslope is lost', () => {
    const { press, env, fly, state, annunciation } = ils(0);
    press('APR');
    env.glideslope = gs(0);
    fly({});
    expect(state().verticalMode).toBe('GS');
    env.glideslope = null;
    fly({ pitch: -2.4 });
    expect(state()).toMatchObject({ verticalMode: 'PIT', pitchReference: -2.5 });
    expect(annunciation().verticalFlashing).toBe(true);
  });

  it('APR again, or NAV, cancels LOC and GS; HDG ends an active approach', () => {
    const t = ils(0);
    t.press('APR');
    t.env.glideslope = gs(0);
    t.fly({});
    t.press('APR');
    expect(t.state()).toMatchObject({
      lateralMode: 'ROL',
      verticalMode: 'PIT',
      approach: false,
      glideslopeArmed: false,
    });

    const armed = ils(2);
    armed.press('APR');
    armed.press('AFCS_NAV');
    expect(armed.annunciation()).toMatchObject({ lateralArmed: null, verticalApproachArmed: null });

    const hdg = ils(0);
    hdg.press('APR');
    hdg.env.glideslope = gs(0);
    hdg.fly({});
    hdg.press('AFCS_HDG');
    expect(hdg.state()).toMatchObject({ lateralMode: 'HDG', verticalMode: 'PIT', approach: false });
  });

  it('switching the CDI source ends the approach', () => {
    const { ap, press, env, fly, state } = ils(0);
    press('APR');
    env.glideslope = gs(0);
    fly({});
    ap.navSourceChanged();
    expect(state()).toMatchObject({ lateralMode: 'ROL', verticalMode: 'PIT', approach: false });
  });

  it('GS flies the vertical speed of the glide path and the command bars pitch for it', () => {
    const state = {
      ...INITIAL_AUTOPILOT,
      apEngaged: true,
      fdActive: true,
      lateralMode: 'LOC' as const,
      verticalMode: 'GS' as const,
    };
    expect(commandedTargets(state, 124, LEVEL, -480)).toMatchObject({
      heading: 124,
      vertical: 'VERTICAL_SPEED',
      verticalSpeed: -480,
    });
    expect(flightDirectorCommand(state, LEVEL, 124, -480)!.pitch).toBeLessThan(LEVEL.pitch - 2);
  });
});

describe('glide path vertical speed', () => {
  const at = (errorDeg: number, nm = 5) => {
    const distanceFt = nm * 6076.12;
    const heightFt = distanceFt * Math.tan(((3 + errorDeg) * Math.PI) / 180);
    return { errorDeg, angleDeg: 3, distanceFt, heightFt };
  };

  it('on the path, descends at ground speed × tan 3° (about 5 × ground speed)', () => {
    expect(glideslopeVerticalSpeed(at(0), 90)).toBeCloseTo(-480, -1);
    expect(glideslopeVerticalSpeed(at(0), 120)).toBeCloseTo(-640, -1);
  });

  it('descends faster above the path and slower below it, within the VS limits', () => {
    expect(glideslopeVerticalSpeed(at(0.35), 90)).toBeLessThan(-600);
    expect(glideslopeVerticalSpeed(at(-0.35), 90)).toBeGreaterThan(-400);
    expect(glideslopeVerticalSpeed(at(5, 0.2), 200)).toBe(-2000);
  });
});

describe('commanded targets', () => {
  const engaged = { ...INITIAL_AUTOPILOT, apEngaged: true, fdActive: true };

  it('with the autopilot off, keeps the wings level and the pitch it had', () => {
    const off = { ...INITIAL_AUTOPILOT, manualPitch: 3 };
    expect(commandedTargets(off, 75, LEVEL)).toMatchObject({
      bank: 0,
      vertical: 'PITCH',
      pitch: 3,
    });
  });

  it('flies the lateral mode: ROL bank, HDG bug, GPS navigation heading', () => {
    const rol = { ...engaged, lateralMode: 'ROL' as const, rollReference: 12 };
    expect(commandedTargets(rol, 75, LEVEL).bank).toBe(12);
    const hdg = { ...engaged, lateralMode: 'HDG' as const };
    expect(commandedTargets(hdg, 75, LEVEL)).toMatchObject({ heading: 40, bank: null });
    const gps = { ...engaged, lateralMode: 'GPS' as const };
    expect(commandedTargets(gps, 75, LEVEL).heading).toBe(75);
    expect(commandedTargets(gps, null, LEVEL).heading).toBe(40);
  });

  it('flies the vertical mode', () => {
    const at = (patch: Partial<typeof engaged>) =>
      commandedTargets({ ...engaged, ...patch }, null, LEVEL);
    expect(at({ verticalMode: 'PIT', pitchReference: 5 })).toMatchObject({
      vertical: 'PITCH',
      pitch: 5,
    });
    expect(at({ verticalMode: 'VS', verticalSpeedReference: -700 })).toMatchObject({
      vertical: 'VERTICAL_SPEED',
      verticalSpeed: -700,
    });
    expect(
      at({ verticalMode: 'FLC', airspeedReference: 80, selectedAltitude: 6000 })
    ).toMatchObject({ vertical: 'FLIGHT_LEVEL_CHANGE', airspeed: 80, altitude: 6000 });
    expect(at({ verticalMode: 'ALTS', selectedAltitude: 6000 })).toMatchObject({
      vertical: 'ALTITUDE',
      altitude: 6000,
    });
    expect(at({ verticalMode: 'ALT', altitudeReference: 3460 })).toMatchObject({
      vertical: 'ALTITUDE',
      altitude: 3460,
    });
  });

  it('ignores heading changes under half a degree when deciding to resend', () => {
    const base: AutopilotTargets = {
      heading: 359.9,
      altitude: 3000,
      airspeed: 110,
      bank: null,
      vertical: 'ALTITUDE',
      verticalSpeed: null,
      pitch: null,
    };
    expect(targetsDiffer(base, { ...base, heading: 0.2 })).toBe(false);
    expect(targetsDiffer(base, { ...base, heading: 1 })).toBe(true);
    expect(targetsDiffer(base, { ...base, altitude: 3100 })).toBe(true);
    expect(targetsDiffer(base, { ...base, vertical: 'PITCH', pitch: 2 })).toBe(true);
  });
});

describe('command bars', () => {
  const fd = { ...INITIAL_AUTOPILOT, fdActive: true };

  it('are hidden with the flight director off', () => {
    expect(flightDirectorCommand(INITIAL_AUTOPILOT, LEVEL, null)).toBeNull();
  });

  it('bank toward the heading bug within 22° and pitch to the pitch reference', () => {
    const hdg = { ...fd, lateralMode: 'HDG' as const, selectedHeading: 180, pitchReference: 5 };
    expect(flightDirectorCommand(hdg, LEVEL, null)).toEqual({ pitch: 5, roll: 22 });
    const nearly = { ...hdg, selectedHeading: 126 };
    expect(flightDirectorCommand(nearly, LEVEL, null)!.roll).toBeCloseTo(3.6, 5);
  });

  it('pitch up for a climb in VS and down when faster than the FLC reference', () => {
    const vs = { ...fd, verticalMode: 'VS' as const, verticalSpeedReference: 500 };
    expect(flightDirectorCommand(vs, LEVEL, null)!.pitch).toBeGreaterThan(LEVEL.pitch + 1);
    const flc = { ...fd, verticalMode: 'FLC' as const, airspeedReference: 100 };
    expect(flightDirectorCommand(flc, LEVEL, null)!.pitch).toBeGreaterThan(LEVEL.pitch);
    const fast = { ...flc, airspeedReference: 120 };
    expect(flightDirectorCommand(fast, LEVEL, null)!.pitch).toBeLessThan(LEVEL.pitch);
  });
});

describe('GPS Approach Mode and Glidepath Mode (APR, 7.3)', () => {
  const onPath = (deviationFt: number, capturable = true): GlidepathDeviation => ({
    deviationFt,
    angleDeg: 3,
    capturable,
  });

  it('arms GPS and GP beyond one dot, and captures GPS within one dot', () => {
    const { env, press, fly, state, annunciation } = setup({ ...LEVEL }, 1.5);
    env.gpsApproach = { hasGlidepath: true };
    press('APR');
    expect(state()).toMatchObject({ lateralArmed: 'GPS', approach: true, glidepathArmed: true });
    expect(annunciation()).toMatchObject({ lateralArmed: 'GPS', verticalApproachArmed: 'GP' });
    env.crossTrack = 0.5;
    fly({});
    expect(state()).toMatchObject({ lateralMode: 'GPS', lateralArmed: null, approach: true });
  });

  it('captures GPS at once within a dot, and arms no GP without a glidepath', () => {
    const { env, press, state } = setup({ ...LEVEL }, 0.2);
    env.gpsApproach = { hasGlidepath: false };
    press('APR');
    expect(state()).toMatchObject({ lateralMode: 'GPS', approach: true, glidepathArmed: false });
  });

  it('only turns the flight director on without a GPS approach loaded', () => {
    const { press, state } = setup({ ...LEVEL }, 0.2);
    press('APR');
    expect(state()).toMatchObject({ fdActive: true, approach: false, lateralMode: 'ROL' });
  });

  it('captures GP between 15 ft above and 100 ft below the path, once capturable', () => {
    const { env, press, fly, state } = setup({ ...LEVEL }, 0.1);
    env.gpsApproach = { hasGlidepath: true };
    press('APR');
    env.glidepath = onPath(50, false); // before the FAF
    fly({});
    expect(state().verticalMode).not.toBe('GP');
    env.glidepath = onPath(150); // path too far above
    fly({});
    expect(state().verticalMode).not.toBe('GP');
    env.glidepath = onPath(-20); // aircraft too far above the path
    fly({});
    expect(state().verticalMode).not.toBe('GP');
    env.glidepath = onPath(80);
    fly({});
    expect(state()).toMatchObject({ verticalMode: 'GP', glidepathArmed: false });
    expect(state().verticalFlashUntil).toBe(env.now + TRANSITION_FLASH_MS);
  });

  it('reverts GP to PIT when the glidepath goes invalid, and arms no ALTS in GP', () => {
    const { env, press, fly, state, annunciation } = setup({ ...LEVEL, altitude: 2500 }, 0.1);
    env.gpsApproach = { hasGlidepath: true };
    press('APR');
    env.glidepath = onPath(0);
    fly({});
    expect(state().verticalMode).toBe('GP');
    expect(annunciation().verticalArmed).toBeNull();
    env.glidepath = null;
    fly({});
    expect(state().verticalMode).toBe('PIT');
  });

  it('ends the GPS approach with HDG, and APR again deselects it to ROL', () => {
    const { env, press, fly, state } = setup({ ...LEVEL }, 0.1);
    env.gpsApproach = { hasGlidepath: true };
    press('APR');
    env.glidepath = onPath(0);
    fly({});
    press('AFCS_HDG');
    expect(state()).toMatchObject({ lateralMode: 'HDG', approach: false });
    expect(state().verticalMode).not.toBe('GP');

    press('APR');
    expect(state()).toMatchObject({ lateralMode: 'GPS', approach: true });
    press('APR');
    expect(state()).toMatchObject({ lateralMode: 'ROL', approach: false, glidepathArmed: false });
  });

  it('flies the path angle on the path, level 100 ft below it, steeper above it', () => {
    // 90 kt over the ground on a 3° path: about 480 fpm down.
    expect(glidepathVerticalSpeed(onPath(0), 90)).toBe(-480);
    expect(glidepathVerticalSpeed(onPath(100), 90)).toBe(0);
    expect(glidepathVerticalSpeed(onPath(150), 90)).toBe(0); // never climbs to the path
    expect(glidepathVerticalSpeed(onPath(-50), 90)).toBeLessThan(-480);
  });

  it('commands the approach vertical speed in GP', () => {
    const s = {
      ...INITIAL_AUTOPILOT,
      apEngaged: true,
      fdActive: true,
      verticalMode: 'GP' as const,
    };
    expect(commandedTargets(s, null, LEVEL, -480)).toMatchObject({
      vertical: 'VERTICAL_SPEED',
      verticalSpeed: -480,
    });
  });
});

describe('Go Around (GA switch, 7.2)', () => {
  it('disengages the autopilot and flies wings level at 7° nose up with ALTS armed', () => {
    const { ap, env, press, state, annunciation } = setup({ ...LEVEL, pitch: -3, roll: 4 }, 0);
    env.gpsApproach = { hasGlidepath: true };
    press('APR');
    press('AP');
    ap.store.set({ verticalMode: 'GP', glidepathArmed: false });
    expect(state()).toMatchObject({ apEngaged: true, approach: true, lateralMode: 'GPS' });

    ap.goAround();
    expect(state()).toMatchObject({
      apEngaged: false,
      apDisconnectUntil: env.now + AP_DISCONNECT_FLASH_MS,
      fdActive: true,
      lateralMode: 'GA',
      verticalMode: 'GA',
      pitchReference: GA_PITCH_DEG,
      rollReference: 0,
      approach: false,
      glidepathArmed: false,
      lateralArmed: null,
    });
    // The hand-flown aircraft holds its attitude until the pilot follows the Command Bars.
    expect(state().manualPitch).toBe(-3);
    expect(annunciation()).toMatchObject({
      lateralActive: 'GA',
      verticalActive: 'GA',
      verticalArmed: 'ALTS',
      verticalReference: null,
      autopilot: 'disconnected',
      lateralFlashing: false,
      verticalFlashing: false,
    });
    const aircraft = env.aircraft ?? LEVEL;
    expect(flightDirectorCommand(state(), aircraft, null)).toEqual({
      pitch: GA_PITCH_DEG,
      roll: 0,
    });
  });

  it('turns the flight director on, and the autopilot may fly GA once engaged again', () => {
    const { ap, press, state } = setup();
    ap.goAround();
    expect(state()).toMatchObject({ fdActive: true, apEngaged: false, apDisconnectUntil: 0 });
    press('AP');
    expect(state()).toMatchObject({ apEngaged: true, lateralMode: 'GA', verticalMode: 'GA' });
    expect(commandedTargets(state(), null, LEVEL)).toMatchObject({
      bank: 0,
      vertical: 'PITCH',
      pitch: GA_PITCH_DEG,
    });
  });

  it('reverts to Pitch and Roll Hold on NOSE UP or NOSE DN', () => {
    const { ap, fly, press, state } = setup();
    ap.goAround();
    fly({ pitch: 6.2, roll: 8 });
    press('NOSE_UP');
    expect(state()).toMatchObject({
      lateralMode: 'ROL',
      rollReference: 8,
      verticalMode: 'PIT',
      pitchReference: 6,
    });
  });

  it('leaves GA one axis at a time as the pilot selects other modes', () => {
    const { ap, press, state } = setup();
    ap.goAround();
    press('AFCS_HDG');
    expect(state()).toMatchObject({ lateralMode: 'HDG', verticalMode: 'GA' });
    press('VS');
    expect(state()).toMatchObject({ lateralMode: 'HDG', verticalMode: 'VS' });
  });

  it('captures the selected altitude from the climb', () => {
    const { ap, fly, state } = setup({ ...LEVEL, altitude: 1500 });
    ap.store.set({ selectedAltitude: 3000 });
    ap.goAround();
    fly({ altitude: 2900, verticalSpeed: 700 });
    expect(state().verticalMode).toBe('ALTS');
  });
});

describe('Takeoff (GA switch on the ground, Table 7-1)', () => {
  /** Standing on the runway: on the wheels, nose on the ground, no speed. */
  const ON_RUNWAY: AircraftState = {
    altitude: 179,
    verticalSpeed: 0,
    airspeed: 0,
    trueAirspeed: 0,
    pitch: 0,
    roll: 0,
    heading: 47.5,
    onGround: true,
  };

  it('selects TO on both axes on the ground: wings level, 10° nose up, ALTS armed', () => {
    const { ap, state, annunciation } = setup({ ...ON_RUNWAY });
    expect(ap.pressGaSwitch()).toBe('TO');
    expect(state()).toMatchObject({
      fdActive: true,
      apEngaged: false,
      lateralMode: 'TO',
      verticalMode: 'TO',
      pitchReference: TO_PITCH_DEG,
      rollReference: 0,
      apDisconnectUntil: 0,
    });
    expect(annunciation()).toMatchObject({
      lateralActive: 'TO',
      verticalActive: 'TO',
      verticalArmed: 'ALTS',
      verticalReference: null,
      autopilot: null,
    });
    expect(flightDirectorCommand(state(), ON_RUNWAY, null)).toEqual({
      pitch: TO_PITCH_DEG,
      roll: 0,
    });
  });

  it('selects GA in the air, and with no ground flag the aircraft counts as airborne', () => {
    const { ap, fly, state } = setup({ ...ON_RUNWAY });
    fly({ onGround: false, altitude: 600, airspeed: 70 });
    expect(ap.pressGaSwitch()).toBe('GA');
    expect(state()).toMatchObject({ lateralMode: 'GA', verticalMode: 'GA' });
    expect(setup().ap.pressGaSwitch()).toBe('GA');
  });

  it('stays in TO after lift-off until the pilot selects other modes, one axis at a time', () => {
    const { ap, fly, press, state } = setup({ ...ON_RUNWAY });
    ap.pressGaSwitch();
    fly({ onGround: false, altitude: 400, verticalSpeed: 700, airspeed: 68, pitch: 9 });
    expect(state()).toMatchObject({ lateralMode: 'TO', verticalMode: 'TO' });
    press('AFCS_HDG');
    expect(state()).toMatchObject({ lateralMode: 'HDG', verticalMode: 'TO' });
    press('FLC');
    expect(state()).toMatchObject({
      lateralMode: 'HDG',
      verticalMode: 'FLC',
      airspeedReference: 68,
    });
  });

  it('reverts to Pitch and Roll Hold on NOSE UP or NOSE DN', () => {
    const { ap, fly, press, state } = setup({ ...ON_RUNWAY });
    ap.pressGaSwitch();
    fly({ onGround: false, pitch: 8.2, roll: 7 });
    press('NOSE_DN');
    expect(state()).toMatchObject({
      lateralMode: 'ROL',
      rollReference: 7,
      verticalMode: 'PIT',
      pitchReference: 8,
    });
  });

  it('lets the autopilot be engaged afterwards to fly TO, and disengages it on the switch', () => {
    const { ap, env, fly, press, state } = setup({ ...ON_RUNWAY });
    ap.pressGaSwitch();
    fly({ onGround: false, altitude: 800, pitch: 10 });
    press('AP');
    expect(state()).toMatchObject({ apEngaged: true, lateralMode: 'TO', verticalMode: 'TO' });
    expect(commandedTargets(state(), null, env.aircraft)).toMatchObject({
      bank: 0,
      vertical: 'PITCH',
      pitch: TO_PITCH_DEG,
    });

    // Back on the ground (say after landing) the switch selects TO again, the AP disengaged
    fly({ onGround: true });
    ap.pressGaSwitch();
    expect(state()).toMatchObject({
      apEngaged: false,
      apDisconnectUntil: env.now + AP_DISCONNECT_FLASH_MS,
      lateralMode: 'TO',
    });
  });

  it('captures the selected altitude from the climb-out', () => {
    const { ap, fly, state } = setup({ ...ON_RUNWAY });
    ap.store.set({ selectedAltitude: 3000 });
    ap.pressGaSwitch();
    fly({ onGround: false, altitude: 2920, verticalSpeed: 700 });
    expect(state()).toMatchObject({ verticalMode: 'ALTS', lateralMode: 'TO' });
  });

  it('a new flight resets the autopilot, and a new aircraft the held attitude', () => {
    const { ap, press, state } = setup({ ...ON_RUNWAY });
    ap.pressGaSwitch();
    press('AP');
    ap.reset();
    expect(state()).toEqual(INITIAL_AUTOPILOT);

    ap.store.set({ manualPitch: 6, manualBank: 12 });
    ap.resetManualAttitude();
    expect(state()).toMatchObject({ manualPitch: null, manualBank: 0 });
  });
});
