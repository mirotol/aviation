import {
  annunciatorLit,
  AudioPanelState,
  audibleNavAudio,
  comTransmitting,
  createAudioPanel,
  INITIAL_AUDIO_PANEL,
  pressAudioKey,
  ReceivedAudio,
} from '../audioPanel';
import { AudioKeyId } from '../core/bezel';
import { MarkerBeacon, markerRadiusNm, receivedMarker } from '../markerBeacons';
import { createNavReceiver } from '../navReceiver';
import {
  createNavAudio,
  identPattern,
  IDENT_PERIOD_MS,
  MARKER_TONES,
  morseSegments,
  MORSE_UNIT_MS,
  patternSwitches,
  toneSpecs,
} from '../navAudio';
import { LatLon } from '../fms/geo';

/** A point `nm` from 60N 25E on a bearing. */
const from = (bearing: number, nm: number): LatLon => {
  const rad = (bearing * Math.PI) / 180;
  return {
    latitude: 60 + (nm * Math.cos(rad)) / 60,
    longitude: 25 + (nm * Math.sin(rad)) / (60 * Math.cos((60 * Math.PI) / 180)),
  };
};

const marker = (type: MarkerBeacon['type'], at: LatLon): MarkerBeacon => ({
  type,
  airport: 'TEST',
  runway: '09',
  ...at,
  elevationFt: 100,
  courseTrue: 90,
});

const press = (state: AudioPanelState, ...keys: AudioKeyId[]) =>
  keys.reduce((s, key) => ({ ...s, ...pressAudioKey(s, key, false) }), state);

describe('Audio panel keys', () => {
  it('starts on COM1 MIC with COM1 receive, speaker and marker audio, low sensitivity', () => {
    const lit = (key: AudioKeyId) => annunciatorLit(INITIAL_AUDIO_PANEL, key);
    expect((['COM1_MIC', 'COM1', 'SPKR', 'MKR_MUTE'] as AudioKeyId[]).every(lit)).toBe(true);
    expect(
      (['COM2_MIC', 'COM2', 'NAV1', 'NAV2', 'DME', 'HI_SENS', 'PILOT'] as AudioKeyId[]).some(lit)
    ).toBe(false);
  });

  it('selects the transmitter with its receiver and lets the other COM be added', () => {
    const s = press(INITIAL_AUDIO_PANEL, 'COM2_MIC');
    expect(s.mic).toBe(1);
    expect(s.comReceive).toEqual([true, true]); // COM1 receive stays as it was
    expect(press(s, 'COM1').comReceive).toEqual([false, true]);
    expect(press(s, 'COM1', 'COM1').comReceive).toEqual([true, true]);
  });

  it("doesn't deselect the transmitting COM's receiver", () => {
    expect(press(INITIAL_AUDIO_PANEL, 'COM1').comReceive).toEqual([true, false]);
    expect(press(INITIAL_AUDIO_PANEL, 'COM1_MIC')).toEqual(INITIAL_AUDIO_PANEL);
  });

  it('shows the transmitting COM green, both with Split COM', () => {
    expect(comTransmitting(INITIAL_AUDIO_PANEL, 0)).toBe(true);
    expect(comTransmitting(INITIAL_AUDIO_PANEL, 1)).toBe(false);
    const split = press(INITIAL_AUDIO_PANEL, 'COM_1_2');
    expect(annunciatorLit(split, 'COM_1_2')).toBe(true);
    expect(comTransmitting(split, 1)).toBe(true);
    expect(press(split, 'COM_1_2').splitCom).toBe(false);
  });

  it('toggles NAV1, NAV2, DME, HI SENS and the intercom keys', () => {
    const s = press(INITIAL_AUDIO_PANEL, 'NAV1', 'NAV2', 'DME', 'HI_SENS', 'PILOT', 'MAN_SQ');
    for (const key of ['NAV1', 'NAV2', 'DME', 'HI_SENS', 'PILOT', 'MAN_SQ'] as AudioKeyId[]) {
      expect(annunciatorLit(s, key)).toBe(true);
      expect(annunciatorLit(press(s, key), key)).toBe(false);
    }
    expect(s.markerSensitivity).toBe('HI');
  });

  it('ignores the keys a 172S does not use', () => {
    const s = press(INITIAL_AUDIO_PANEL, 'COM3_MIC', 'COM3', 'TEL', 'PA', 'AUX', 'ADF', 'PLAY');
    expect(s).toEqual(INITIAL_AUDIO_PANEL);
  });
});

describe('MKR/MUTE', () => {
  const OM = marker('OM', from(270, 4));
  const MM = marker('MM', from(270, 0.5));

  it('selects and deselects marker audio away from a marker', () => {
    const panel = createAudioPanel();
    panel.handle({ type: 'audioKey', key: 'MKR_MUTE' });
    expect(panel.store.get().markerAudio).toBe('OFF');
    expect(annunciatorLit(panel.store.get(), 'MKR_MUTE')).toBe(false);
    panel.handle({ type: 'audioKey', key: 'MKR_MUTE' });
    expect(panel.store.get().markerAudio).toBe('ON');
  });

  it('mutes the tone over a marker, and the next marker brings it back', () => {
    const panel = createAudioPanel();
    panel.markerReceived(OM);
    panel.handle({ type: 'audioKey', key: 'MKR_MUTE' });
    expect(panel.store.get().markerAudio).toBe('MUTED');
    expect(annunciatorLit(panel.store.get(), 'MKR_MUTE')).toBe(true);
    panel.markerReceived(null);
    panel.markerReceived(OM); // the muted marker at the edge of its cone: still muted
    expect(panel.store.get().markerAudio).toBe('MUTED');
    panel.markerReceived(null);
    panel.markerReceived(MM);
    expect(panel.store.get().markerAudio).toBe('ON');
  });

  it('deselects the audio when pressed again while muted', () => {
    const panel = createAudioPanel();
    panel.markerReceived(OM);
    panel.handle({ type: 'audioKey', key: 'MKR_MUTE' });
    panel.handle({ type: 'audioKey', key: 'MKR_MUTE' });
    expect(panel.store.get().markerAudio).toBe('OFF');
    panel.markerReceived(MM); // deselected stays deselected
    expect(panel.store.get().markerAudio).toBe('OFF');
  });
});

describe('HI SENS', () => {
  const OM = marker('OM', from(270, 4));

  it('doubles the reception radius', () => {
    expect(markerRadiusNm('OM', 1300, 'HI')).toBeCloseTo(2 * markerRadiusNm('OM', 1300, 'LO'));
    // 0.3 NM short of the outer marker at 1,400 ft: outside the low-sensitivity cone (0.18 NM).
    expect(receivedMarker([OM], from(270, 4.3), 1400, 'LO')).toBeNull();
    expect(receivedMarker([OM], from(270, 4.3), 1400, 'HI')).toBe(OM);
  });

  it("reaches the marker receiver through the audio panel's key", async () => {
    const panel = createAudioPanel();
    const receiver = createNavReceiver({
      fetchNavaids: async () => [],
      fetchLocalizers: async () => [],
      fetchMarkers: async () => [OM],
      markerSensitivity: () => panel.store.get().markerSensitivity,
    });
    receiver.update(from(270, 4.3), 1400, [110_500, 113_700]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(receiver.store.get().marker).toBeNull();
    panel.handle({ type: 'audioKey', key: 'HI_SENS' });
    receiver.update(from(270, 4.3), 1400, [110_500, 113_700]);
    expect(receiver.store.get().marker).toBe(OM);
  });
});

describe('What the pilot hears', () => {
  const received: ReceivedAudio = {
    marker: 'MM',
    nav: ['IHEK', 'HEL'],
    navId: [true, false],
    dme: 'IHEK',
  };

  it('passes the marker tone only while marker audio is on', () => {
    expect(audibleNavAudio(INITIAL_AUDIO_PANEL, received).marker).toBe('MM');
    const muted = { ...INITIAL_AUDIO_PANEL, markerAudio: 'MUTED' as const };
    expect(audibleNavAudio(muted, received).marker).toBeNull();
  });

  it('passes a NAV ident with its key selected and its ID on, and the DME ident with DME', () => {
    expect(audibleNavAudio(INITIAL_AUDIO_PANEL, received)).toMatchObject({
      nav: [null, null],
      dme: null,
    });
    const s = press(INITIAL_AUDIO_PANEL, 'NAV1', 'NAV2', 'DME');
    expect(audibleNavAudio(s, received)).toMatchObject({ nav: ['IHEK', null], dme: 'IHEK' });
  });
});

describe('Tones', () => {
  it('keys Morse in dots, dashes and gaps', () => {
    const u = MORSE_UNIT_MS;
    expect(morseSegments('AN')).toEqual([
      { on: true, ms: u },
      { on: false, ms: u },
      { on: true, ms: 3 * u },
      { on: false, ms: 3 * u },
      { on: true, ms: 3 * u },
      { on: false, ms: u },
      { on: true, ms: u },
    ]);
    const period = identPattern('HEL').reduce((sum, s) => sum + s.ms, 0);
    expect(period).toBe(IDENT_PERIOD_MS);
  });

  it('gives the outer marker two dashes a second and the inner six dots', () => {
    const on = (type: 'OM' | 'IM') =>
      patternSwitches(MARKER_TONES[type].pattern, 0, 0, 1).filter((s) => s.on).length;
    expect(on('OM')).toBe(2);
    expect(on('IM')).toBe(6);
  });

  it('schedules only the switches inside the window, continuing the pattern', () => {
    const pattern = MARKER_TONES.OM.pattern; // on 0.375 s, off 0.125 s
    expect(patternSwitches(pattern, 0, 1.2, 1.6)).toEqual([
      { time: 1.375, on: false },
      { time: 1.5, on: true },
    ]);
    expect(patternSwitches(pattern, 2, 0, 1)).toEqual([]); // not started yet
  });

  it('scales each ident with its NAV volume', () => {
    const specs = toneSpecs({ marker: null, nav: ['HEL', null], dme: 'HEL' }, [50, 100]);
    expect(specs.marker).toBeNull();
    expect(specs.nav2).toBeNull();
    expect(specs.nav1?.gain).toBeCloseTo(0.05);
    expect(specs.dme?.hz).toBe(1350);
  });
});

describe('Sound', () => {
  /** Just enough of an AudioContext to see what gets scheduled. */
  function fakeContext() {
    const ramps: { value: number; time: number }[] = [];
    const param = () => ({
      value: 0,
      cancelScheduledValues: jest.fn(),
      setValueAtTime: jest.fn(),
      setTargetAtTime: (value: number, time: number) => ramps.push({ value, time }),
    });
    const ctx = {
      currentTime: 0,
      destination: {},
      resume: jest.fn(async () => undefined),
      suspend: jest.fn(async () => undefined),
      createOscillator: () => ({
        frequency: param(),
        start: jest.fn(),
        connect: (next: unknown) => next,
      }),
      createGain: () => ({ gain: param(), connect: (next: unknown) => next }),
    };
    return { ctx, ramps };
  }

  afterEach(() => jest.useRealTimers());

  it('is silent until switched on, then plays the marker tone', () => {
    jest.useFakeTimers();
    const { ctx, ramps } = fakeContext();
    const create = jest.fn(() => ctx as unknown as AudioContext);
    const audio = createNavAudio({
      createContext: create,
      specs: () => toneSpecs({ marker: 'OM', nav: [null, null], dme: null }, [50, 50]),
    });
    jest.advanceTimersByTime(500);
    expect(create).not.toHaveBeenCalled();

    audio.toggle();
    expect(audio.store.get().enabled).toBe(true);
    expect(ramps.some((r) => r.value > 0)).toBe(true);

    audio.toggle();
    expect(ctx.suspend).toHaveBeenCalled();
    const count = ramps.length;
    jest.advanceTimersByTime(500);
    expect(ramps.length).toBe(count);
  });
});
