import { InputRouter } from '../core/inputRouter';
import { createPfd } from '../pfd/pfd';
import {
  createSvt,
  pitchLadder,
  pitchMarkVisible,
  svtActive,
  svtCamera,
  verticalFieldOfView,
} from '../pfd/svt';
import type { FlightSnapshot } from '../../providers/WebSocketContext';

const snapshot = (over: Partial<FlightSnapshot['attitude']> = {}): FlightSnapshot => ({
  timestamp: 0,
  attitude: { pitch: 5, roll: -15, heading: 270, ...over },
  altitude: { altitude: 3000, kollsmanPressure: 29.92, verticalSpeed: 0 },
  airSpeed: { indicated: 110, trueAirspeed: 115 },
  groundTrack: { groundSpeed: 110, track: 270 },
  position: { latitude: 60.3, longitude: 24.9 },
  progress: null,
  engine: null,
});

describe('SVT', () => {
  it('turns synthetic terrain on and off, and disables it without terrain data', () => {
    const svt = createSvt();
    expect(svtActive(svt.store.get())).toBe(false);

    svt.toggleTerrain();
    expect(svtActive(svt.store.get())).toBe(true);

    svt.reportTerrainData(false);
    expect(svt.store.get().terrain).toBe(true); // the selection is kept
    expect(svtActive(svt.store.get())).toBe(false);

    svt.reportTerrainData(true);
    svt.toggleTerrain();
    expect(svtActive(svt.store.get())).toBe(false);
  });

  it('PFD Opt > SVT > Terrain toggles terrain and lights its annunciator', () => {
    const router = new InputRouter();
    const svt = createSvt();
    const pfd = createPfd(router, {
      toggleSvtTerrain: svt.toggleTerrain,
      svtTerrainOn: () => svt.store.get().terrain,
    });
    svt.store.subscribe(() => pfd.softkeys.refresh());
    const press = (index: number) => router.dispatch({ type: 'softkey', display: 'PFD', index });
    const terrainKey = () => pfd.softkeys.store.get().visible[1];

    press(3); // PFD Opt
    press(0); // SVT
    expect(pfd.softkeys.store.get().visible.map((k) => k?.label ?? '')).toEqual([
      'Pathways',
      'Terrain',
      'HDG LBL',
      'APT Sign',
      '',
      '',
      '',
      '',
      '',
      '',
      'Back',
      'Alerts',
    ]);
    expect(terrainKey()?.on).toBe(false);

    press(1);
    expect(svt.store.get().terrain).toBe(true);
    expect(terrainKey()?.on).toBe(true); // the open sub-menu is rebuilt

    press(10); // Back to PFD Opt, then into SVT again
    press(0);
    expect(terrainKey()?.on).toBe(true);
  });

  it('reduces the pitch scale to 10° up and 7.5° down around the aircraft symbol', () => {
    expect(pitchMarkVisible(20, 0, false)).toBe(true);
    expect(pitchMarkVisible(-20, 0, false)).toBe(true);

    expect(pitchMarkVisible(10, 0, true)).toBe(true);
    expect(pitchMarkVisible(15, 0, true)).toBe(false);
    expect(pitchMarkVisible(-5, 0, true)).toBe(true);
    expect(pitchMarkVisible(-10, 0, true)).toBe(false);
    // Climbing at 10°: the window moves with the aircraft symbol.
    expect(pitchMarkVisible(20, 10, true)).toBe(true);
    expect(pitchMarkVisible(5, 10, true)).toBe(true);
    expect(pitchMarkVisible(0, 10, true)).toBe(false);
  });

  it('places the camera at the aircraft, looking along its heading and attitude', () => {
    const c = svtCamera(snapshot());
    expect(c.lng).toBe(24.9);
    expect(c.lat).toBe(60.3);
    expect(c.altitudeM).toBeCloseTo(3000 * 0.3048 + 2);
    expect(c.bearing).toBe(270);
    expect(c.pitch).toBe(95); // 90 is level
    expect(c.roll).toBe(-15);

    expect(svtCamera(snapshot({ pitch: -120 })).pitch).toBe(0);
    expect(svtCamera(snapshot({ pitch: 120 })).pitch).toBe(180);
  });

  it('chooses a field of view that matches the pitch ladder spacing', () => {
    const fov = verticalFieldOfView(768, 16);
    // At the centre, 1° spans 16 px: (h/2) / tan(fov/2) is the focal length in pixels.
    const focalPx = 384 / Math.tan(((fov / 2) * Math.PI) / 180);
    expect((focalPx * Math.PI) / 180).toBeCloseTo(16);
    expect(fov).toBeGreaterThan(40);
    expect(fov).toBeLessThan(50);
  });
});

describe('Pitch scale', () => {
  const marks = pitchLadder();
  const at = (deg: number) => marks.find((m) => m.deg === deg)?.size;

  it('labels every 10° up to 90°, with the horizon line as zero', () => {
    expect(at(90)).toBe('major');
    expect(at(-90)).toBe('major');
    expect(at(10)).toBe('major');
    expect(at(0)).toBeUndefined();
  });

  it('has 2.5° marks within 20° of the horizon and 5° marks from 25° down to 45° up', () => {
    expect(at(17.5)).toBe('twoAndHalf');
    expect(at(-2.5)).toBe('twoAndHalf');
    expect(at(22.5)).toBeUndefined();
    expect(at(45)).toBe('five');
    expect(at(-25)).toBe('five');
    expect(at(55)).toBeUndefined();
    expect(at(-35)).toBeUndefined();
  });
});
