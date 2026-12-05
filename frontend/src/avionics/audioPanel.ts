import { createStore } from './core/store';
import { AudioKeyId, AudioPanelEvent } from './core/bezel';
import { MarkerBeacon, MarkerSensitivity, MarkerType } from './markerBeacons';

/**
 * The GMA 1347 audio panel between the PFD and the MFD: microphone and receiver audio selection,
 * the marker beacon audio and sensitivity, and the intercom keys. Pilot's Guide 190-02177-00:
 * 4.1 "Audio Panel Controls" (Figure 4-2), 4.2 "COM Tuning Boxes", 4.3 "Marker Beacon Receiver",
 * 4.5 "Additional Audio Panel Functions" (Speaker, Intercom, Table 4-1, Split COM).
 *
 * Confirmed (Garmin):
 * - A selected key lights the triangular annunciator above it.
 * - COM1 MIC / COM2 MIC selects that transmitter and also selects its receiver; the other COM's
 *   receiver can be added with its COM key. The active frequency of the transmitter selected here
 *   is green in the COM Frequency Box.
 * - COM 1/2 selects Split COM: the pilot transmits on COM1, the copilot on COM2, both active COM
 *   frequencies are green and the COM 1/2 annunciator is lit. Pressing it again cancels it.
 * - NAV1, NAV2, DME (and the optional ADF) turn that receiver's audio on and off.
 * - Marker beacon audio has three states: on, muted and deselected. MKR/MUTE selects and
 *   deselects it. During marker reception it mutes the tone instead, leaving the annunciator lit;
 *   the audio returns with the next marker. Pressed again while muted during reception, it
 *   deselects the audio and the annunciator goes out. The PFD's O/M/I annunciations don't depend
 *   on any of this.
 * - HI SENS toggles high and low marker receiver sensitivity: high (annunciator lit) gives an
 *   earlier indication approaching a marker, low a narrower dwell over it.
 * - SPKR selects and deselects the cabin speaker; the speaker and intercom are always selected at
 *   power-up, the rest is restored from before shutdown.
 * - PILOT and COPLT select intercom isolation (Table 4-1); MAN SQ enables manual intercom squelch.
 * - COM3 MIC, COM3, TEL and AUX aren't used in the Cessna Nav III; PA is for other Cessnas only.
 *
 * Inferred (the guide doesn't say):
 * - The transmitting COM's receiver can't be deselected: its COM key does nothing.
 * - Moving the MIC to the other COM leaves the first COM's receiver as it was.
 * - Pressing the selected MIC key again does nothing (with no PA there is always a transmitter).
 * - MKR/MUTE pressed while muted between markers deselects the audio too. The tone comes back for
 *   a different marker, not for the one that was muted drifting in and out at the cone's edge.
 * - The simulator starts fresh instead of restoring settings: COM1 MIC with COM1 receive,
 *   speaker on, marker audio on at low sensitivity, NAV and DME audio off, no isolation.
 *
 * Not modelled: the PILOT/PASS knob (intercom volume and squelch), the clearance recorder (PLAY),
 * the ADF (not fitted here), music inputs and the DISPLAY BACKUP button (reversionary mode).
 */

export type ComIndex = 0 | 1;

/** Marker beacon audio: on, muted until the next marker, or deselected (4.3). */
export type MarkerAudio = 'ON' | 'MUTED' | 'OFF';

export interface AudioPanelState {
  /** The COM transmitter the pilot's microphone keys (COM1 MIC / COM2 MIC). */
  mic: ComIndex;
  /** COM1 and COM2 receiver audio. */
  comReceive: readonly [boolean, boolean];
  /** Split COM (COM 1/2): pilot on COM1, copilot on COM2. */
  splitCom: boolean;
  /** NAV1 and NAV2 receiver audio. */
  navReceive: readonly [boolean, boolean];
  /** DME receiver audio. */
  dme: boolean;
  markerAudio: MarkerAudio;
  markerSensitivity: MarkerSensitivity;
  speaker: boolean;
  manualSquelch: boolean;
  pilotIsolation: boolean;
  copilotIsolation: boolean;
}

export const INITIAL_AUDIO_PANEL: AudioPanelState = {
  mic: 0,
  comReceive: [true, false],
  splitCom: false,
  navReceive: [false, false],
  dme: false,
  markerAudio: 'ON',
  markerSensitivity: 'LO',
  speaker: true,
  manualSquelch: false,
  pilotIsolation: false,
  copilotIsolation: false,
};

/** Whether the annunciator above a key is lit. */
export function annunciatorLit(state: AudioPanelState, key: AudioKeyId): boolean {
  switch (key) {
    case 'COM1_MIC':
      return state.mic === 0;
    case 'COM2_MIC':
      return state.mic === 1;
    case 'COM1':
      return state.comReceive[0];
    case 'COM2':
      return state.comReceive[1];
    case 'COM_1_2':
      return state.splitCom;
    case 'NAV1':
      return state.navReceive[0];
    case 'NAV2':
      return state.navReceive[1];
    case 'DME':
      return state.dme;
    case 'MKR_MUTE':
      return state.markerAudio !== 'OFF';
    case 'HI_SENS':
      return state.markerSensitivity === 'HI';
    case 'SPKR':
      return state.speaker;
    case 'MAN_SQ':
      return state.manualSquelch;
    case 'PILOT':
      return state.pilotIsolation;
    case 'COPLT':
      return state.copilotIsolation;
    default:
      return false;
  }
}

/** Whether a COM radio's active frequency is green: it transmits (4.2, Split COM in 4.5). */
export const comTransmitting = (state: AudioPanelState, index: ComIndex) =>
  state.splitCom || state.mic === index;

const toggleAt = (pair: readonly [boolean, boolean], index: ComIndex): [boolean, boolean] =>
  index === 0 ? [!pair[0], pair[1]] : [pair[0], !pair[1]];

/** The state after a key press, given whether a marker is being received now. */
export function pressAudioKey(
  state: AudioPanelState,
  key: AudioKeyId,
  receivingMarker: boolean
): Partial<AudioPanelState> {
  switch (key) {
    case 'COM1_MIC':
    case 'COM2_MIC': {
      const mic: ComIndex = key === 'COM1_MIC' ? 0 : 1;
      const comReceive: [boolean, boolean] = [...state.comReceive];
      comReceive[mic] = true;
      return { mic, comReceive };
    }
    case 'COM1':
    case 'COM2': {
      const index: ComIndex = key === 'COM1' ? 0 : 1;
      if (state.mic === index) return {}; // the transmitting radio is always heard
      return { comReceive: toggleAt(state.comReceive, index) };
    }
    case 'COM_1_2':
      return { splitCom: !state.splitCom };
    case 'NAV1':
      return { navReceive: toggleAt(state.navReceive, 0) };
    case 'NAV2':
      return { navReceive: toggleAt(state.navReceive, 1) };
    case 'DME':
      return { dme: !state.dme };
    case 'MKR_MUTE':
      if (state.markerAudio === 'OFF') return { markerAudio: 'ON' };
      if (state.markerAudio === 'ON' && receivingMarker) return { markerAudio: 'MUTED' };
      return { markerAudio: 'OFF' };
    case 'HI_SENS':
      return { markerSensitivity: state.markerSensitivity === 'HI' ? 'LO' : 'HI' };
    case 'SPKR':
      return { speaker: !state.speaker };
    case 'MAN_SQ':
      return { manualSquelch: !state.manualSquelch };
    case 'PILOT':
      return { pilotIsolation: !state.pilotIsolation };
    case 'COPLT':
      return { copilotIsolation: !state.copilotIsolation };
    default:
      // COM3 MIC, COM3, TEL, PA, AUX: not used in the 172S. ADF: not fitted. PLAY: no recorder.
      return {};
  }
}

/** What the receivers are picking up now, for working out what the pilot hears. */
export interface ReceivedAudio {
  /** The marker received now, or null. */
  marker: MarkerType | null;
  /** The ident of the station each NAV radio receives, or null. */
  nav: readonly [string | null, string | null];
  /** Each NAV radio's Morse ID setting (the VOL/ID knob push, 4.1). */
  navId: readonly [boolean, boolean];
  /** The ident of the DME station received, or null. */
  dme: string | null;
}

/** The tones the pilot hears from the navigation receivers; null where nothing is heard. */
export interface AudibleNavAudio {
  marker: MarkerType | null;
  /** The Morse ident heard from NAV1 and NAV2. */
  nav: readonly [string | null, string | null];
  /** The Morse ident heard from the DME. */
  dme: string | null;
}

/**
 * What the pilot hears: the marker tone while marker audio is on (not muted or deselected), and
 * the Morse ident of each received station whose audio is selected here. A NAV radio's ident is
 * heard only with its ID turned on (the NAV VOL/ID knob, 4.1); the DME has no ID filter.
 */
export function audibleNavAudio(state: AudioPanelState, received: ReceivedAudio): AudibleNavAudio {
  const nav = (i: ComIndex) => (state.navReceive[i] && received.navId[i] ? received.nav[i] : null);
  return {
    marker: state.markerAudio === 'ON' ? received.marker : null,
    nav: [nav(0), nav(1)],
    dme: state.dme ? received.dme : null,
  };
}

export function createAudioPanel() {
  const store = createStore<AudioPanelState>({ ...INITIAL_AUDIO_PANEL });
  /** The marker received now, and the one whose tone MKR/MUTE silenced. */
  let current: MarkerBeacon | null = null;
  let muted: MarkerBeacon | null = null;

  const handle = (e: AudioPanelEvent) => {
    if (e.key === 'MKR_MUTE' && store.get().markerAudio === 'ON' && current) muted = current;
    store.set((s) => pressAudioKey(s, e.key, current !== null));
  };

  /** Run whenever the marker receiver's output may have changed. */
  const markerReceived = (marker: MarkerBeacon | null) => {
    if (marker === current) return;
    current = marker;
    // "The audio returns when the next marker beacon signal is received" (4.3).
    if (marker && marker !== muted && store.get().markerAudio === 'MUTED') {
      muted = null;
      store.set({ markerAudio: 'ON' });
    }
  };

  return { store, handle, markerReceived };
}

export type AudioPanel = ReturnType<typeof createAudioPanel>;
