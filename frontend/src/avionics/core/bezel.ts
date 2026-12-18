/**
 * Bezel events: everything the pilot can do with the hardware around a display.
 *
 * Bezel components only publish these events. They never know what the current page or menu
 * does with them; that decision belongs to the display's input router.
 */

export type DisplayId = 'PFD' | 'MFD';

export type Direction = 'inc' | 'dec';

export type KnobId =
  | 'NAV_VOL'
  | 'NAV'
  | 'HDG'
  | 'ALT'
  | 'COM_VOL'
  | 'COM'
  | 'CRS_BARO'
  | 'RANGE'
  | 'FMS';

export type KeyId =
  | 'NAV_SWAP'
  | 'COM_SWAP'
  | 'DIRECT'
  | 'MENU'
  | 'FPL'
  | 'PROC'
  | 'CLR'
  | 'ENT'
  | 'AP'
  | 'FD'
  | 'AFCS_HDG'
  | 'AFCS_ALT'
  | 'AFCS_NAV'
  | 'VNV'
  | 'APR'
  | 'VS'
  | 'NOSE_UP'
  | 'FLC'
  | 'NOSE_DN';

export type BezelEvent =
  | { type: 'knobTurn'; display: DisplayId; knob: KnobId; ring: 'outer' | 'inner'; dir: Direction }
  | { type: 'knobPush'; display: DisplayId; knob: KnobId }
  | { type: 'key'; display: DisplayId; key: KeyId }
  /** A key held down for its hold time (`KEY_HOLD_MS`), published instead of the press. */
  | { type: 'keyHold'; display: DisplayId; key: KeyId }
  | { type: 'softkey'; display: DisplayId; index: number };

/**
 * The keys with a press-and-hold function and how long they must be held, in ms. A held key
 * publishes `keyHold` once the time is up and no `key` press on release.
 * - COM_SWAP: EMERG, 121.500 MHz into the active field (Pilot's Guide 190-02177-00, 4.1).
 */
export const KEY_HOLD_MS: Partial<Record<KeyId, number>> = { COM_SWAP: 2000 };

export type KnobTurnEvent = Extract<BezelEvent, { type: 'knobTurn' }>;

/**
 * The keys of the GMA 1347 audio panel between the PFD and the MFD, top to bottom and left to
 * right as in the Pilot's Guide (190-02177-00, Figure 4-2). COM3 MIC, COM3, TEL, PA and AUX are
 * fitted but "not used in Cessna Nav III aircraft".
 */
export type AudioKeyId =
  | 'COM1_MIC'
  | 'COM1'
  | 'COM2_MIC'
  | 'COM2'
  | 'COM3_MIC'
  | 'COM3'
  | 'COM_1_2'
  | 'TEL'
  | 'PA'
  | 'SPKR'
  | 'MKR_MUTE'
  | 'HI_SENS'
  | 'DME'
  | 'NAV1'
  | 'ADF'
  | 'NAV2'
  | 'AUX'
  | 'MAN_SQ'
  | 'PLAY'
  | 'PILOT'
  | 'COPLT';

/**
 * A key on the audio panel. The audio panel is its own unit, not part of either display's bezel,
 * so its events go to the audio panel rather than through a display's input router.
 */
export type AudioPanelEvent = { type: 'audioKey'; key: AudioKeyId };

/**
 * Convenience predicates used by input handlers. The predicate type is narrowed to the specific
 * knob, so a failed check doesn't rule out turns of other knobs in the `else` branch.
 */
export const isKnobTurn = <K extends KnobId>(
  e: BezelEvent,
  knob: K,
  ring?: 'outer' | 'inner'
): e is KnobTurnEvent & { knob: K } =>
  e.type === 'knobTurn' && e.knob === knob && (ring === undefined || e.ring === ring);

export const isKnobPush = (e: BezelEvent, knob: KnobId) => e.type === 'knobPush' && e.knob === knob;

export const isKey = (e: BezelEvent, key: KeyId) => e.type === 'key' && e.key === key;

export const isKeyHold = (e: BezelEvent, key: KeyId) => e.type === 'keyHold' && e.key === key;
