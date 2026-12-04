import { createStore } from '../core/store';
import type { FlightSnapshot } from '../../providers/WebSocketContext';

/**
 * Synthetic Vision Technology (SVT) on the PFD.
 *
 * Behaviour follows the NXi Pilot's Guide (190-02177-00), section 8.1:
 * - PFD Opt > SVT > Terrain turns the synthetic terrain on and off.
 * - Pathways, HDG LBL and APT Sign are only available while Terrain is on. They are shown on
 *   the softkey bar but not modelled yet.
 * - SVT is disabled while its data is missing ("loss of any of the required data ... will cause
 *   SVT to be disabled"). Here that is the terrain tiles: `reportTerrainData(false)` falls back to
 *   the blue sky and brown ground.
 * - With SVT on, the pitch scale is reduced from 20° up and down to 10° up and 7.5° down
 *   (section 2, Attitude Indicator).
 *
 * The Pilot's Guide says the softkey states survive a power cycle; this prototype does not
 * persist them yet.
 */
export interface SvtState {
  /** The Terrain softkey: the pilot wants synthetic terrain. */
  terrain: boolean;
  /** Whether terrain data is available. Without it SVT is disabled. */
  terrainData: boolean;
}

export function createSvt() {
  const store = createStore<SvtState>({ terrain: false, terrainData: true });

  return {
    store,
    toggleTerrain: () => store.set((s) => ({ terrain: !s.terrain })),
    reportTerrainData: (available: boolean) => {
      if (store.get().terrainData !== available) store.set({ terrainData: available });
    },
  };
}

export type Svt = ReturnType<typeof createSvt>;

/** Whether the synthetic terrain is drawn: selected and its data available. */
export const svtActive = (s: SvtState) => s.terrain && s.terrainData;

// --- Pitch scale -----------------------------------------------------------------------------

/** Degrees of the pitch scale shown above and below the current pitch (section 2). */
export const PITCH_SCALE = {
  normal: { up: 20, down: 20 },
  svt: { up: 10, down: 7.5 },
} as const;

/**
 * Pixels per degree of pitch. With SVT on the scale is conformal with the terrain; with it off it
 * is half as tall, so more of the pitch scale fits. The values come from the Working Title NXi
 * (a 65° field of view, halved without SVT); the guide gives no number.
 */
export const PITCH_PX_PER_DEG = { normal: 8.4, svt: 16.8 } as const;

export interface PitchMark {
  deg: number;
  /** Major marks are labelled; the guide calls the 5° and 2.5° marks minor. */
  size: 'major' | 'five' | 'twoAndHalf';
}

/**
 * The pitch scale's marks (Pilot's Guide 2.1, Attitude Indicator, Figure 2-7): major marks with
 * labels every 10° up to 90°, minor marks at the 5° steps up to 25° below and 45° above the
 * horizon, and every 2.5° between 20° below and 20° above. The horizon line is the 0° mark.
 */
export function pitchLadder(): PitchMark[] {
  const marks: PitchMark[] = [];
  for (let deg = 90; deg >= -90; deg -= 2.5) {
    if (deg === 0) continue;
    if (deg % 10 === 0) marks.push({ deg, size: 'major' });
    else if (deg % 5 === 0) {
      if (deg <= 45 && deg >= -25) marks.push({ deg, size: 'five' });
    } else if (Math.abs(deg) < 20) marks.push({ deg, size: 'twoAndHalf' });
  }
  return marks;
}

/**
 * Whether the pitch mark at `markDeg` is drawn at the current pitch. With SVT off every mark is
 * drawn (the attitude window clips them); with SVT on only those within 10° up and 7.5° down of
 * the aircraft symbol, so the ladder doesn't hide the terrain. Treating the reduced scale as a
 * window around the aircraft symbol is inferred: the guide gives only the range.
 */
export function pitchMarkVisible(markDeg: number, pitch: number, svt: boolean): boolean {
  if (!svt) return true;
  const offset = markDeg - pitch;
  return offset <= PITCH_SCALE.svt.up && offset >= -PITCH_SCALE.svt.down;
}

// --- Camera ----------------------------------------------------------------------------------

const FEET_TO_METERS = 0.3048;

/** Eye height above the reported altitude, so the camera never sits exactly on the terrain. */
const EYE_HEIGHT_M = 2;

export interface SvtCamera {
  /** Camera position, degrees. */
  lng: number;
  lat: number;
  /** Metres above sea level. */
  altitudeM: number;
  /** Degrees true. */
  bearing: number;
  /** Map-camera pitch: 0 looks straight down, 90 at the horizon, 180 straight up. */
  pitch: number;
  /** Degrees, positive with the right wing down. */
  roll: number;
}

/**
 * The SVT view: a forward-looking camera at the aircraft's GPS position and altitude, aligned
 * with its attitude and heading (section 8.1: "derived from the aircraft attitude, heading, GPS
 * three-dimensional position").
 */
export function svtCamera(snapshot: FlightSnapshot): SvtCamera {
  const { attitude, altitude, position } = snapshot;
  return {
    lng: position.longitude,
    lat: position.latitude,
    altitudeM: altitude.altitude * FEET_TO_METERS + EYE_HEIGHT_M,
    bearing: attitude.heading,
    pitch: Math.min(Math.max(90 + attitude.pitch, 0), 180),
    roll: attitude.roll,
  };
}

/**
 * The vertical field of view, degrees, that makes the terrain conformal with the pitch ladder:
 * `pxPerDeg` pixels per degree at the centre of a view `heightPx` tall.
 */
export function verticalFieldOfView(heightPx: number, pxPerDeg: number): number {
  const focalPx = (pxPerDeg * 180) / Math.PI;
  return (2 * Math.atan(heightPx / 2 / focalPx) * 180) / Math.PI;
}
