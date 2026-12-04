import { createStore } from './core/store';
import { BezelEvent, isKey, isKnobPush, isKnobTurn } from './core/bezel';

/**
 * The two VHF NAV receivers (NAV1, NAV2) and their controls on the PFD/MFD bezel.
 *
 * Behaviour follows the G1000 NXi Pilot's Guide (190-02177-00), 4.3 "NAV Operation" and the
 * control descriptions of 4.1:
 * - The NAV Frequency Box shows two standby fields (left) and two active fields (right). The
 *   NAV Tuning Box (cyan) and the Frequency Transfer Arrow mark the radio being tuned.
 * - The NAV knob tunes the standby frequency in the tuning box: large ring MHz, small ring kHz.
 *   Pushing it moves the tuning box and transfer arrow between NAV1 and NAV2.
 * - The Frequency Transfer Key swaps the standby and active frequencies of that radio.
 * - The VOL/ID knob sets the volume (0–100%, shown in place of the standby frequencies for two
 *   seconds) and its push turns the Morse identifier audio on or off for the radio in the tuning
 *   box; with it on, "ID" replaces the transfer arrow.
 * - Which radio's active frequency is green is decided by the CDI softkey (see `cdi.ts`).
 *
 * Inferred, as neither the guide nor the Working Title NXi states it:
 * - The band is 108.00–117.95 MHz in 50 kHz steps (the VHF NAV band). The large ring wraps
 *   117 ↔ 108 keeping the kHz; the small ring wraps .95 ↔ .00 within the MHz, as on the other
 *   Garmin knobs.
 * - The volume steps 5% per click and starts at 50%. The starting frequencies are arbitrary.
 */

export type NavIndex = 0 | 1;

export interface NavRadio {
  /** Frequencies in kHz (113.70 MHz is 113700), so they compare exactly. */
  active: number;
  standby: number;
  /** 0–100 %. */
  volume: number;
  /** Morse identifier audio on. */
  idOn: boolean;
}

export interface NavRadiosState {
  radios: readonly [NavRadio, NavRadio];
  /** The radio with the NAV Tuning Box and the Frequency Transfer Arrow. */
  tuning: NavIndex;
  /** The radio whose volume is shown in place of the standby frequencies, or null. */
  volumeShown: NavIndex | null;
}

export const NAV_MIN_KHZ = 108_000;
export const NAV_MAX_KHZ = 117_950;
export const NAV_STEP_KHZ = 50;
export const VOLUME_STEP = 5;
/** "Volume level indication remains for two seconds after the change" (4.3). */
export const VOLUME_SHOWN_MS = 2000;

const MIN_MHZ = NAV_MIN_KHZ / 1000;
const MHZ_COUNT = Math.floor(NAV_MAX_KHZ / 1000) - MIN_MHZ + 1; // 108–117

const wrap = (value: number, count: number) => ((value % count) + count) % count;

/** One click of the large NAV ring: ±1 MHz, wrapping 117 ↔ 108 and keeping the kHz. */
export function stepMhz(khz: number, step: number): number {
  const mhz = Math.floor(khz / 1000);
  return (MIN_MHZ + wrap(mhz - MIN_MHZ + step, MHZ_COUNT)) * 1000 + (khz % 1000);
}

/** One click of the small NAV ring: ±50 kHz, wrapping .95 ↔ .00 within the MHz. */
export function stepKhz(khz: number, step: number): number {
  const mhz = Math.floor(khz / 1000);
  const channels = 1000 / NAV_STEP_KHZ;
  return mhz * 1000 + wrap((khz % 1000) / NAV_STEP_KHZ + step, channels) * NAV_STEP_KHZ;
}

/**
 * Localizer frequencies: 108.10–111.95 MHz with an odd tenths digit (108.10, 108.15, 108.30 …).
 * The rest of the band belongs to VORs. This is the ICAO Annex 10 channel plan.
 */
export function isLocalizerFrequency(khz: number): boolean {
  if (khz < 108_100 || khz > 111_950) return false;
  return Math.floor((khz % 1000) / 100) % 2 === 1;
}

/** A frequency as the G1000 shows it: "113.70". */
export const formatNavFrequency = (khz: number) => (khz / 1000).toFixed(2);

export const INITIAL_NAV_RADIOS: NavRadiosState = {
  radios: [
    { active: 110_500, standby: 108_000, volume: 50, idOn: false },
    { active: 113_700, standby: 108_000, volume: 50, idOn: false },
  ],
  tuning: 0,
  volumeShown: null,
};

export interface NavRadiosDeps {
  /** Timer for the volume indication; defaults to setTimeout/clearTimeout. */
  setTimer?(fn: () => void, ms: number): unknown;
  clearTimer?(handle: unknown): void;
}

export function createNavRadios(deps: NavRadiosDeps = {}) {
  const store = createStore<NavRadiosState>({ ...INITIAL_NAV_RADIOS });
  const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  let volumeTimer: unknown = null;

  const updateRadio = (index: NavIndex, patch: (r: NavRadio) => Partial<NavRadio>) =>
    store.set((s) => {
      const radios = [...s.radios] as [NavRadio, NavRadio];
      radios[index] = { ...radios[index], ...patch(radios[index]) };
      return { radios };
    });

  /** Moves the tuning box to a radio (the knob push, or the CDI softkey selecting NAV1/NAV2). */
  const selectForTuning = (index: NavIndex) => store.set({ tuning: index });

  const swap = (index: NavIndex) =>
    updateRadio(index, (r) => ({ active: r.standby, standby: r.active }));

  /** Puts a frequency into the standby field of the radio being tuned (MFD auto-tuning). */
  const setStandby = (khz: number) => updateRadio(store.get().tuning, () => ({ standby: khz }));

  /**
   * Auto-tunes an approach's frequency when it is loaded or activated (Pilot's Guide 4.3,
   * "Auto-tuning NAV Frequencies on Approach Activation"). With GPS the CDI source it goes to the
   * active field of the primary NAV radio, the old active frequency to standby, or the standby is
   * swapped in if the frequency is already there. With NAV1 or NAV2 the source it goes to that
   * radio's standby field. Inferred: NAV1 is the primary radio, and a frequency already active
   * stays as it is.
   */
  const autoTuneApproach = (khz: number, cdiNav: NavIndex | null) => {
    if (cdiNav !== null) {
      updateRadio(cdiNav, () => ({ standby: khz }));
      return;
    }
    // Swapping a standby frequency in and tuning a new one both leave the old active on standby.
    updateRadio(0, (r) => (r.active === khz ? {} : { active: khz, standby: r.active }));
  };

  const showVolume = (index: NavIndex) => {
    store.set({ volumeShown: index });
    if (volumeTimer !== null) clearTimer(volumeTimer);
    volumeTimer = setTimer(() => {
      volumeTimer = null;
      store.set({ volumeShown: null });
    }, VOLUME_SHOWN_MS);
  };

  const handle = (e: BezelEvent): boolean => {
    const { tuning } = store.get();
    if (isKnobTurn(e, 'NAV')) {
      const step = e.dir === 'inc' ? 1 : -1;
      const tune = e.ring === 'outer' ? stepMhz : stepKhz;
      updateRadio(tuning, (r) => ({ standby: tune(r.standby, step) }));
      return true;
    }
    if (isKnobPush(e, 'NAV')) {
      selectForTuning(tuning === 0 ? 1 : 0);
      return true;
    }
    if (isKey(e, 'NAV_SWAP')) {
      swap(tuning);
      return true;
    }
    if (isKnobTurn(e, 'NAV_VOL')) {
      const step = e.dir === 'inc' ? VOLUME_STEP : -VOLUME_STEP;
      updateRadio(tuning, (r) => ({ volume: Math.max(0, Math.min(100, r.volume + step)) }));
      showVolume(tuning);
      return true;
    }
    if (isKnobPush(e, 'NAV_VOL')) {
      updateRadio(tuning, (r) => ({ idOn: !r.idOn }));
      return true;
    }
    return false;
  };

  return { store, handle, selectForTuning, swap, setStandby, autoTuneApproach };
}

export type NavRadios = ReturnType<typeof createNavRadios>;
