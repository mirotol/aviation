import { createStore } from './core/store';
import { AudibleNavAudio } from './audioPanel';
import { MarkerType } from './markerBeacons';

/**
 * Plays what the audio panel lets through from the navigation receivers: the marker beacon tones
 * and the Morse idents of the NAV radios and the DME. Sound is off until the pilot turns it on
 * (the simulator's control under the audio panel), so the browser never starts making noise on
 * its own.
 *
 * The tones aren't in the Pilot's Guide; they follow ICAO Annex 10 (Vol. I, 3.1.7 and 3.3.6):
 * - Outer marker 400 Hz, two dashes a second; middle marker 1,300 Hz, alternating dots and dashes
 *   at 95 pairs a minute; inner marker 3,000 Hz, six dots a second.
 * - VOR and ILS idents are Morse at 1,020 Hz, DME idents at 1,350 Hz.
 *
 * Inferred: about 10 words a minute, the ident repeated every 10 s, the NAV2 and DME idents
 * offset from NAV1's so they don't all start together; the NAV radio's volume (VOL/ID knob) sets
 * its ident's loudness.
 */

/** A stretch of tone (on) or silence (off). */
export interface ToneSegment {
  on: boolean;
  ms: number;
}

export const IDENT_HZ = 1020;
export const DME_IDENT_HZ = 1350;
/** One Morse unit (a dot): about 10 words a minute. */
export const MORSE_UNIT_MS = 120;
export const IDENT_PERIOD_MS = 10_000;

const MORSE: Record<string, string> = {
  A: '.-',
  B: '-...',
  C: '-.-.',
  D: '-..',
  E: '.',
  F: '..-.',
  G: '--.',
  H: '....',
  I: '..',
  J: '.---',
  K: '-.-',
  L: '.-..',
  M: '--',
  N: '-.',
  O: '---',
  P: '.--.',
  Q: '--.-',
  R: '.-.',
  S: '...',
  T: '-',
  U: '..-',
  V: '...-',
  W: '.--',
  X: '-..-',
  Y: '-.--',
  Z: '--..',
  '0': '-----',
  '1': '.----',
  '2': '..---',
  '3': '...--',
  '4': '....-',
  '5': '.....',
  '6': '-....',
  '7': '--...',
  '8': '---..',
  '9': '----.',
};

/**
 * An ident in Morse: a dot is one unit, a dash three, with one unit between elements and three
 * between letters. Characters without a Morse code are skipped.
 */
export function morseSegments(ident: string, unitMs = MORSE_UNIT_MS): ToneSegment[] {
  const segments: ToneSegment[] = [];
  for (const letter of ident.toUpperCase()) {
    const code = MORSE[letter];
    if (!code) continue;
    if (segments.length) segments.push({ on: false, ms: 3 * unitMs });
    [...code].forEach((element, i) => {
      if (i > 0) segments.push({ on: false, ms: unitMs });
      segments.push({ on: true, ms: (element === '-' ? 3 : 1) * unitMs });
    });
  }
  return segments;
}

/** An ident repeating every `periodMs`: the Morse, then silence. */
export function identPattern(ident: string, periodMs = IDENT_PERIOD_MS): ToneSegment[] {
  const morse = morseSegments(ident);
  const used = morse.reduce((sum, s) => sum + s.ms, 0);
  return [...morse, { on: false, ms: Math.max(periodMs - used, 3 * MORSE_UNIT_MS) }];
}

/** 95 dot-dash pairs a minute: each pair is six units (dot, gap, dash, gap). */
const MM_UNIT_MS = 60_000 / 95 / 6;

export const MARKER_TONES: Record<MarkerType, { hz: number; pattern: readonly ToneSegment[] }> = {
  OM: {
    hz: 400,
    pattern: [
      { on: true, ms: 375 },
      { on: false, ms: 125 },
    ],
  },
  MM: {
    hz: 1300,
    pattern: [
      { on: true, ms: MM_UNIT_MS },
      { on: false, ms: MM_UNIT_MS },
      { on: true, ms: 3 * MM_UNIT_MS },
      { on: false, ms: MM_UNIT_MS },
    ],
  },
  IM: {
    hz: 3000,
    pattern: [
      { on: true, ms: 1000 / 12 },
      { on: false, ms: 1000 / 12 },
    ],
  },
};

/** A switch of a tone on or off, in seconds on the pattern's clock. */
export interface ToneSwitch {
  time: number;
  on: boolean;
}

/**
 * The on/off switches of a pattern that repeats from `start` (seconds), falling in [from, to).
 * Stateless, so a player can schedule a little ahead of its clock on each tick.
 */
export function patternSwitches(
  pattern: readonly ToneSegment[],
  start: number,
  from: number,
  to: number
): ToneSwitch[] {
  const period = pattern.reduce((sum, s) => sum + s.ms, 0) / 1000;
  if (period <= 0 || to <= from) return [];
  const switches: ToneSwitch[] = [];
  let t = start + Math.max(0, Math.floor((from - start) / period)) * period;
  while (t < to) {
    for (const segment of pattern) {
      if (t >= from && t < to) switches.push({ time: t, on: segment.on });
      t += segment.ms / 1000;
    }
  }
  return switches;
}

/** One tone the player should be sounding. */
export interface ToneSpec {
  hz: number;
  pattern: readonly ToneSegment[];
  /** 0–1. */
  gain: number;
  /** Delay before the pattern starts, seconds. */
  offset: number;
}

export type NavAudioChannel = 'marker' | 'nav1' | 'nav2' | 'dme';

const MARKER_GAIN = 0.12;
const IDENT_GAIN = 0.1;

/** The tones for what the pilot hears, with each NAV radio's volume (0–100 %). */
export function toneSpecs(
  audible: AudibleNavAudio,
  navVolume: readonly [number, number]
): Record<NavAudioChannel, ToneSpec | null> {
  const ident = (id: string | null, hz: number, gain: number, offset: number) =>
    id ? { hz, pattern: identPattern(id), gain, offset } : null;
  return {
    marker: audible.marker && { ...MARKER_TONES[audible.marker], gain: MARKER_GAIN, offset: 0 },
    nav1: ident(audible.nav[0], IDENT_HZ, (IDENT_GAIN * navVolume[0]) / 100, 0),
    nav2: ident(audible.nav[1], IDENT_HZ, (IDENT_GAIN * navVolume[1]) / 100, 3.3),
    dme: ident(audible.dme, DME_IDENT_HZ, IDENT_GAIN / 2, 6.6),
  };
}

const specKey = (spec: ToneSpec | null) =>
  spec && `${spec.hz}|${spec.gain}|${spec.pattern.map((s) => `${+s.on}${s.ms}`).join(',')}`;

/** How often the player schedules, and how far ahead. */
const TICK_MS = 50;
const LOOKAHEAD_S = 0.25;
/** Time constant of each on/off ramp, so the tones don't click. */
const RAMP_S = 0.004;

interface Channel {
  oscillator: OscillatorNode;
  gain: GainNode;
  key: string | null;
  start: number;
  scheduledUntil: number;
}

export interface NavAudioDeps {
  /** The tones that should sound now. */
  specs(): Record<NavAudioChannel, ToneSpec | null>;
  /** Defaults to the browser's AudioContext. */
  createContext?(): AudioContext;
}

/** The sound switch and the Web Audio player behind it. */
export function createNavAudio(deps: NavAudioDeps) {
  const store = createStore({ enabled: false });
  let context: AudioContext | null = null;
  let channels: Record<NavAudioChannel, Channel> | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  const makeChannel = (ctx: AudioContext): Channel => {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.value = 0;
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start();
    return { oscillator, gain, key: null, start: 0, scheduledUntil: 0 };
  };

  const tick = () => {
    if (!context || !channels) return;
    const now = context.currentTime;
    const specs = deps.specs();
    for (const name of Object.keys(channels) as NavAudioChannel[]) {
      const channel = channels[name];
      const spec = specs[name];
      const key = specKey(spec);
      if (key !== channel.key) {
        channel.key = key;
        channel.gain.gain.cancelScheduledValues(now);
        channel.gain.gain.setTargetAtTime(0, now, RAMP_S);
        channel.start = now + (spec?.offset ?? 0);
        channel.scheduledUntil = now;
        if (spec) channel.oscillator.frequency.setValueAtTime(spec.hz, now);
      }
      if (!spec) continue;
      const until = now + LOOKAHEAD_S;
      for (const s of patternSwitches(spec.pattern, channel.start, channel.scheduledUntil, until)) {
        channel.gain.gain.setTargetAtTime(s.on ? spec.gain : 0, s.time, RAMP_S);
      }
      channel.scheduledUntil = until;
    }
  };

  /** Turns sound on or off. Call it from a click: browsers only start audio after a gesture. */
  const setEnabled = (enabled: boolean) => {
    if (enabled === store.get().enabled) return;
    store.set({ enabled });
    if (enabled) {
      context ??= deps.createContext?.() ?? new AudioContext();
      const ctx = context;
      void ctx.resume();
      channels ??= {
        marker: makeChannel(ctx),
        nav1: makeChannel(ctx),
        nav2: makeChannel(ctx),
        dme: makeChannel(ctx),
      };
      timer = setInterval(tick, TICK_MS);
      tick();
    } else {
      if (timer !== null) clearInterval(timer);
      timer = null;
      if (channels) {
        for (const channel of Object.values(channels)) channel.key = null;
      }
      void context?.suspend();
    }
  };

  return { store, setEnabled, toggle: () => setEnabled(!store.get().enabled) };
}

export type NavAudio = ReturnType<typeof createNavAudio>;
