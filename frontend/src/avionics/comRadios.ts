import { createStore } from './core/store';
import { BezelEvent, isKey, isKeyHold, isKnobPush, isKnobTurn } from './core/bezel';
import { ComIndex } from './audioPanel';

/**
 * The two VHF COM transceivers (COM1, COM2) and their controls on the PFD/MFD bezel.
 *
 * Behaviour follows the G1000 NXi Pilot's Guide (190-02177-00), 4.2 "COM Operation" (COM Tuning
 * Boxes, Fig. 4-3; Frequency Spacing; COM Transceiver Manual Tuning) and the control table of 1.1
 * (printed p. 5) and 4.1 (printed p. 93):
 * - The COM Frequency Box shows the two active frequencies on the left and the two standby
 *   frequencies on the right. The Frequency Tuning Box (cyan) and the Frequency Transfer Arrow
 *   mark the radio being tuned; its standby frequency is white, the other one gray.
 * - The COM knob tunes the standby frequency in the tuning box: large ring MHz, small ring kHz.
 *   Pushing it moves the tuning box and transfer arrow between COM1 and COM2.
 * - The Frequency Transfer Key swaps the standby and active frequencies of that radio. Held for
 *   two seconds (EMERG) it tunes 121.500 MHz into the active field.
 * - The active frequency is green for the transceiver the audio panel's COM MIC key selects (see
 *   `comTransmitting` in `audioPanel.ts`); that decision isn't repeated here.
 * - The VOL/SQ knob sets the volume (0–100 %, shown in place of the standby frequency for two
 *   seconds) and its push turns automatic squelch off and on; "SQ" replaces the transfer arrow
 *   while it is off.
 * - The radios tune 25 kHz spacing (118.000–136.975 MHz, 760 channels) or 8.33 kHz spacing
 *   (118.000–136.990 MHz, 3040 channel names including the 25 kHz ones), set on AUX - System
 *   Setup 1.
 *
 * From the sim (Working Title G1000 NXi, `Shared/NavCom/NavComUserSettings.ts`): the channel
 * spacing defaults to 8.33 kHz. Garmin doesn't give a default. The System Setup page isn't built,
 * so `setSpacing` has no control yet.
 *
 * Inferred, as neither source states it:
 * - The large ring wraps 136 ↔ 118 keeping the kHz; the small ring wraps within the MHz
 *   (.975 ↔ .000, or .990 ↔ .000 at 8.33 kHz), as on the other Garmin knobs and the NAV knob.
 * - The 8.33 kHz small ring steps through the channel names in order: .000 .005 .010 .015 .025 …
 * - EMERG tunes COM1, the radio the audio panel's fail-safe connects the pilot to (4.7 "Abnormal Operation"), leaving
 *   its standby frequency as it was.
 * - The volume and squelch act on the radio in the tuning box, like the NAV VOL/ID knob. The
 *   volume steps 5 % per click and starts at 50 %.
 *
 * Not modelled: the TX/RX indications (no transmission or reception is simulated), the stuck
 * microphone and tuning failure, the frequencies remembered across power cycles, and COM
 * auto-tuning from the NRST and WPT pages (the airport database has no COM frequencies yet).
 */

/** COM channel spacing (AUX - System Setup 1, COM Configuration box). */
export type ComSpacing = '25' | '8.33';

export interface ComRadio {
  /** Frequencies in kHz (118.600 MHz is 118600), so they compare exactly. */
  active: number;
  standby: number;
  /** 0–100 %. */
  volume: number;
  /** Automatic squelch on; off shows "SQ" (4.2, Fig. 4-3). */
  autoSquelch: boolean;
}

export interface ComRadiosState {
  radios: readonly [ComRadio, ComRadio];
  /** The radio with the Frequency Tuning Box and the Frequency Transfer Arrow. */
  tuning: ComIndex;
  /** The radio whose volume is shown in place of its standby frequency, or null. */
  volumeShown: ComIndex | null;
  spacing: ComSpacing;
}

export const COM_MIN_KHZ = 118_000;
/** The highest channel at each spacing (4.2 "Frequency Spacing"). */
export const COM_MAX_KHZ: Record<ComSpacing, number> = { '25': 136_975, '8.33': 136_990 };
/** 121.500 MHz, tuned by holding the transfer key (EMERG). */
export const EMERGENCY_KHZ = 121_500;
export const COM_VOLUME_STEP = 5;
/** "Volume level indication remains for two seconds after the change" (4.2). */
export const COM_VOLUME_SHOWN_MS = 2000;

const MIN_MHZ = COM_MIN_KHZ / 1000;
const MHZ_COUNT = 136 - MIN_MHZ + 1; // 118–136
/** 8.33 kHz channel names within each 25 kHz block: .x00 .x05 .x10 .x15. */
const NAMES_PER_BLOCK = 4;
const BLOCKS_PER_MHZ = 1000 / 25;

const wrap = (value: number, count: number) => ((value % count) + count) % count;

/** One click of the large COM ring: ±1 MHz, wrapping 136 ↔ 118 and keeping the kHz. */
export function stepComMhz(khz: number, step: number): number {
  const mhz = Math.floor(khz / 1000);
  return (MIN_MHZ + wrap(mhz - MIN_MHZ + step, MHZ_COUNT)) * 1000 + (khz % 1000);
}

/**
 * One click of the small COM ring: the next channel within the MHz, wrapping at its ends. At
 * 25 kHz a frequency between channels (an 8.33 kHz name left from the other setting) steps to the
 * 25 kHz channel on that side.
 */
export function stepComKhz(khz: number, step: number, spacing: ComSpacing): number {
  const mhz = Math.floor(khz / 1000);
  const block = Math.floor((khz % 1000) / 25);
  const name = Math.floor(((khz % 1000) % 25) / 5);
  if (spacing === '25') {
    const from = name > 0 && step < 0 ? block + 1 : block;
    return mhz * 1000 + wrap(from + step, BLOCKS_PER_MHZ) * 25;
  }
  const index = wrap(block * NAMES_PER_BLOCK + name + step, BLOCKS_PER_MHZ * NAMES_PER_BLOCK);
  return mhz * 1000 + Math.floor(index / NAMES_PER_BLOCK) * 25 + (index % NAMES_PER_BLOCK) * 5;
}

/** Whether a frequency is a channel the radios tune at a spacing. */
export function isComChannel(khz: number, spacing: ComSpacing): boolean {
  if (!Number.isInteger(khz) || khz < COM_MIN_KHZ || khz > COM_MAX_KHZ[spacing]) return false;
  const inBlock = khz % 25;
  return spacing === '25' ? inBlock === 0 : inBlock % 5 === 0 && inBlock <= 15;
}

/** A frequency as the G1000 shows it: "118.600". */
export const formatComFrequency = (khz: number) => (khz / 1000).toFixed(3);

/**
 * Starting frequencies for a flight at Helsinki-Vantaa (EFHK). The nav data has no airport
 * frequencies, so these come from public flight-sim briefings (VATSIM Scandinavia, Learn-ATC),
 * not the eAIP: COM1 Helsinki Tower 118.600 with Ground 121.800 on standby, COM2 the ATIS
 * 135.075 with the emergency frequency on standby. Plausible, not for real-world use.
 */
export const INITIAL_COM_RADIOS: ComRadiosState = {
  radios: [
    { active: 118_600, standby: 121_800, volume: 50, autoSquelch: true },
    { active: 135_075, standby: 121_500, volume: 50, autoSquelch: true },
  ],
  tuning: 0,
  volumeShown: null,
  spacing: '8.33',
};

export interface ComRadiosDeps {
  /** Timer for the volume indication; defaults to setTimeout/clearTimeout. */
  setTimer?(fn: () => void, ms: number): unknown;
  clearTimer?(handle: unknown): void;
}

export function createComRadios(deps: ComRadiosDeps = {}) {
  const store = createStore<ComRadiosState>({ ...INITIAL_COM_RADIOS });
  const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  let volumeTimer: unknown = null;

  const updateRadio = (index: ComIndex, patch: (r: ComRadio) => Partial<ComRadio>) =>
    store.set((s) => {
      const radios = [...s.radios] as [ComRadio, ComRadio];
      radios[index] = { ...radios[index], ...patch(radios[index]) };
      return { radios };
    });

  const swap = (index: ComIndex) =>
    updateRadio(index, (r) => ({ active: r.standby, standby: r.active }));

  /** EMERG: 121.500 MHz into COM1's active field. */
  const tuneEmergency = () => updateRadio(0, () => ({ active: EMERGENCY_KHZ }));

  /** The channel spacing, from AUX - System Setup 1 (no page for it yet). */
  const setSpacing = (spacing: ComSpacing) => store.set({ spacing });

  const showVolume = (index: ComIndex) => {
    store.set({ volumeShown: index });
    if (volumeTimer !== null) clearTimer(volumeTimer);
    volumeTimer = setTimer(() => {
      volumeTimer = null;
      store.set({ volumeShown: null });
    }, COM_VOLUME_SHOWN_MS);
  };

  const handle = (e: BezelEvent): boolean => {
    const { tuning, spacing } = store.get();
    if (isKnobTurn(e, 'COM')) {
      const step = e.dir === 'inc' ? 1 : -1;
      updateRadio(tuning, (r) => ({
        standby:
          e.ring === 'outer' ? stepComMhz(r.standby, step) : stepComKhz(r.standby, step, spacing),
      }));
      return true;
    }
    if (isKnobPush(e, 'COM')) {
      store.set({ tuning: tuning === 0 ? 1 : 0 });
      return true;
    }
    if (isKey(e, 'COM_SWAP')) {
      swap(tuning);
      return true;
    }
    if (isKeyHold(e, 'COM_SWAP')) {
      tuneEmergency();
      return true;
    }
    if (isKnobTurn(e, 'COM_VOL')) {
      const step = e.dir === 'inc' ? COM_VOLUME_STEP : -COM_VOLUME_STEP;
      updateRadio(tuning, (r) => ({ volume: Math.max(0, Math.min(100, r.volume + step)) }));
      showVolume(tuning);
      return true;
    }
    if (isKnobPush(e, 'COM_VOL')) {
      updateRadio(tuning, (r) => ({ autoSquelch: !r.autoSquelch }));
      return true;
    }
    return false;
  };

  return { store, handle, swap, tuneEmergency, setSpacing };
}

export type ComRadios = ReturnType<typeof createComRadios>;
