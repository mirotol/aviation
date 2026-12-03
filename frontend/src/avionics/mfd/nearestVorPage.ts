import { createStore } from '../core/store';
import { BezelEvent, isKey, isKnobPush } from '../core/bezel';
import { LatLon } from '../fms/geo';
import { NavPoint } from '../../providers/WebSocketContext';
import { indexOfKey, nearestList, pointKey, Ranged, stepIndex } from '../navData';
import { NAV_MAX_KHZ, NAV_MIN_KHZ } from '../navRadios';
import { isVor } from '../navReceiver';

/**
 * NRST – Nearest VOR Page (Pilot's Guide 190-02177-00, 5.3 "VORs", Fig. 5-36; 4.3 "Auto-tuning
 * a NAV frequency from the MFD", Fig. 4-11).
 *
 * Confirmed by the guide:
 * - Up to 25 VORs within 200 NM, nearest first, with bearing and distance. Boxes: Nearest VOR,
 *   Information, Frequency. A white arrow marks the selected VOR.
 * - The FMS knob push or the VOR softkey puts the cursor in the Nearest VOR box. Either FMS knob,
 *   or ENT, moves it through the list. The FMS push again removes the cursor.
 * - The FREQ softkey places the cursor on the selected VOR's frequency; ENT there loads it into
 *   the standby field of the NAV radio in the tuning box (then the transfer key makes it active).
 *
 * From the sim (Working Title NXi, MFDNearestVORsPage): ENT on the frequency publishes a NAV
 * standby frequency; ENT in the list only moves forward.
 *
 * Inferred:
 * - Activating the cursor highlights the first VOR, as the guide says for Nearest Airports.
 * - The cursor stops at the ends of the list rather than wrapping; knob turns on the frequency
 *   field do nothing. The cursor stays on the frequency after loading it.
 * - The list comes from the stations the NAV receivers already fetched (VOR, VOR-DME, VORTAC
 *   within 200 NM of a point at most 50 NM away), sorted by the live position.
 */
export type NearestVorCursor = 'off' | 'vor' | 'freq';

export interface NearestVorState {
  cursor: NearestVorCursor;
  /** The selected VOR's key (`pointKey`), kept while the list re-sorts. */
  selected: string | null;
}

export interface NearestVorDeps {
  stations(): readonly NavPoint[];
  position(): LatLon | null;
  /** Loads a frequency (kHz) into the standby field of the NAV radio in the tuning box. */
  loadStandby(khz: number): void;
}

export function createNearestVorPage(deps: NearestVorDeps) {
  const store = createStore<NearestVorState>({ cursor: 'off', selected: null });

  /** The list as shown now: nearest first from the live position. */
  const list = (): Ranged<NavPoint>[] => {
    const position = deps.position();
    if (!position) return [];
    return nearestList(deps.stations().filter(isVor), (p) => p, position);
  };

  const selectedIndex = (shown = list()) => indexOfKey(shown, pointKey, store.get().selected);

  /** The VOR with the white arrow, or null with an empty list. */
  const selected = (shown = list()): Ranged<NavPoint> | null => shown[selectedIndex(shown)] ?? null;

  const select = (shown: Ranged<NavPoint>[], index: number) =>
    store.set({ selected: shown[index] ? pointKey(shown[index].item) : null });

  /** VOR softkey, FMS push or page menu "Select VOR Window": cursor on the first VOR. */
  const selectVorWindow = () => {
    const shown = list();
    select(shown, 0);
    store.set({ cursor: 'vor' });
  };

  /** FREQ softkey: cursor on the selected VOR's frequency. */
  const selectFrequencyWindow = () => {
    if (selected()) store.set({ cursor: 'freq' });
  };

  const cursorOff = () => store.set({ cursor: 'off' });

  const loadFrequency = () => {
    const khz = selected()?.item.frequencyKhz;
    if (khz !== undefined && khz >= NAV_MIN_KHZ && khz <= NAV_MAX_KHZ) deps.loadStandby(khz);
  };

  const handle = (e: BezelEvent): boolean => {
    const { cursor } = store.get();
    if (isKnobPush(e, 'FMS')) {
      if (cursor === 'off') selectVorWindow();
      else cursorOff();
      return true;
    }
    if (cursor === 'off') return false;

    if (e.type === 'knobTurn' && e.knob === 'FMS') {
      if (cursor === 'vor') {
        const shown = list();
        select(shown, stepIndex(selectedIndex(shown), e.dir === 'inc' ? 1 : -1, shown.length));
      }
      return true;
    }
    if (isKey(e, 'ENT')) {
      if (cursor === 'vor') {
        const shown = list();
        select(shown, stepIndex(selectedIndex(shown), 1, shown.length));
      } else {
        loadFrequency();
      }
      return true;
    }
    return false;
  };

  return { store, list, selected, selectVorWindow, selectFrequencyWindow, cursorOff, handle };
}

export type NearestVorPage = ReturnType<typeof createNearestVorPage>;
