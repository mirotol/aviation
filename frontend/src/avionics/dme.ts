import { createStore } from './core/store';
import { distanceNm, LatLon } from './fms/geo';
import { Localizer, lineOfSightNm, MAX_RANGE_NM } from './navReceiver';
import { NavPoint } from '../providers/WebSocketContext';

/**
 * The optional DME transceiver: its tuning (Pilot's Guide 190-02177-00, 4.3 "DME Tuning",
 * Figure 4-13) and the DME Information Window (2.1 "DME Information Window").
 *
 * Confirmed (Garmin):
 * - The UHF DME frequency is paired with a VHF NAV frequency, and only the VHF frequency is shown.
 * - Tuning modes: NAV1 and NAV2 pair with that radio's frequency; HOLD keeps the DME on the last
 *   frequency it was paired with.
 * - The DME Information Window, toggled by PFD Opt > DME, sits above the Bearing 1 Information
 *   Window and shows the DME label, the tuning mode, the frequency and the distance; without a
 *   valid signal the distance is dashes.
 *
 * From the sim (Working Title NXi, DMEWindow.tsx): the four lines in that order, mode and
 * frequency cyan; the distance with one decimal below 100 NM.
 *
 * Inferred:
 * - The paired frequency is the radio's active one.
 * - Starts in NAV1 mode with the information window off (the guide says the unit remembers the
 *   last mode across power cycles; the simulator starts fresh).
 * - Stations: OurAirports' VOR-DMEs, VORTACs, TACANs, DMEs and NDB-DMEs (each with its paired VHF
 *   frequency, and its own antenna position where that differs from the navaid's), and the ILS
 *   DMEs paired with localizers. Received within radio line of sight, like the VORs.
 * - The distance is the slant range less the station's bias (an ILS DME reads zero near the
 *   threshold), never below zero.
 */

export type DmeMode = 'NAV1' | 'NAV2' | 'HOLD';

/** The modes in the order of the DME Tuning Window's list (Figure 4-13). */
export const DME_MODES: readonly DmeMode[] = ['NAV1', 'NAV2', 'HOLD'];

/** A DME ground station. */
export interface DmeStation {
  ident: string;
  /** The VHF frequency it is paired with, kHz. */
  frequencyKhz: number;
  latitude: number;
  longitude: number;
  elevationFt: number;
  /** Subtracted from the slant range, NM. */
  biasNm: number;
}

/** The DME stations among the navaids and localizers fetched around the aircraft. */
export function dmeStations(
  navaids: readonly NavPoint[],
  localizers: readonly Localizer[]
): DmeStation[] {
  const stations: DmeStation[] = [];
  for (const n of navaids) {
    if (!n.dmeFrequencyKhz) continue;
    stations.push({
      ident: n.ident,
      frequencyKhz: n.dmeFrequencyKhz,
      latitude: n.dmeLatitude ?? n.latitude,
      longitude: n.dmeLongitude ?? n.longitude,
      elevationFt: n.dmeElevation ?? n.elevation ?? 0,
      biasNm: 0,
    });
  }
  for (const loc of localizers) {
    if (!loc.dme) continue;
    stations.push({
      ident: loc.ident,
      frequencyKhz: loc.frequencyKhz,
      latitude: loc.dme.latitude,
      longitude: loc.dme.longitude,
      elevationFt: loc.dme.elevationFt,
      biasNm: loc.dme.biasNm,
    });
  }
  return stations;
}

const FT_PER_NM = 6076.12;

/** The DME reading for a station: slant range less its bias, NM. */
export function dmeDistanceNm(station: DmeStation, position: LatLon, altitudeFt: number): number {
  const ground = distanceNm(station, position);
  const height = (altitudeFt - station.elevationFt) / FT_PER_NM;
  return Math.max(0, Math.hypot(ground, height) - station.biasNm);
}

/** The station the DME receives on a paired frequency, or null: the nearest one in range. */
export function receivedDme(
  stations: readonly DmeStation[],
  frequencyKhz: number,
  position: LatLon,
  altitudeFt: number
): DmeStation | null {
  let best: DmeStation | null = null;
  let bestDistance = Infinity;
  for (const station of stations) {
    if (station.frequencyKhz !== frequencyKhz) continue;
    const distance = distanceNm(station, position);
    const range = Math.min(MAX_RANGE_NM, lineOfSightNm(altitudeFt, station.elevationFt));
    if (distance <= range && distance < bestDistance) {
      best = station;
      bestDistance = distance;
    }
  }
  return best;
}

export interface DmeState {
  mode: DmeMode;
  /** The frequency HOLD keeps, kHz: the one paired when HOLD was selected. */
  heldKhz: number;
  /** Whether the DME Information Window is shown. */
  infoShown: boolean;
}

/** The VHF frequency the DME is paired with, given the NAV radios' active frequencies. */
export function pairedFrequency(state: DmeState, navActive: readonly [number, number]): number {
  switch (state.mode) {
    case 'NAV1':
      return navActive[0];
    case 'NAV2':
      return navActive[1];
    case 'HOLD':
      return state.heldKhz;
  }
}

export function createDme(initialNav1Khz: number) {
  const store = createStore<DmeState>({ mode: 'NAV1', heldKhz: initialNav1Khz, infoShown: false });

  /** Selects a tuning mode. Entering HOLD keeps the frequency paired until now. */
  const select = (mode: DmeMode, navActive: readonly [number, number]) => {
    const state = store.get();
    if (mode === state.mode) return;
    store.set({
      mode,
      ...(mode === 'HOLD' && { heldKhz: pairedFrequency(state, navActive) }),
    });
  };

  const toggleInfo = () => store.set((s) => ({ infoShown: !s.infoShown }));

  return { store, select, toggleInfo };
}

export type Dme = ReturnType<typeof createDme>;

/** What the DME Information Window shows. */
export interface DmeIndication {
  mode: DmeMode;
  frequencyKhz: number;
  /** NM, or null without a valid signal. */
  distance: number | null;
}

export function dmeIndication(
  state: DmeState,
  navActive: readonly [number, number],
  stations: readonly DmeStation[],
  position: LatLon | null,
  altitudeFt: number
): DmeIndication {
  const frequencyKhz = pairedFrequency(state, navActive);
  const station = position && receivedDme(stations, frequencyKhz, position, altitudeFt);
  return {
    mode: state.mode,
    frequencyKhz,
    distance: station && position ? dmeDistanceNm(station, position, altitudeFt) : null,
  };
}

/** The window's distance: one decimal below 100 NM, whole miles above, "-.--" without a signal. */
export const formatDmeDistance = (nm: number | null) =>
  nm === null ? '-.--' : nm < 99.95 ? nm.toFixed(1) : String(Math.round(nm));
