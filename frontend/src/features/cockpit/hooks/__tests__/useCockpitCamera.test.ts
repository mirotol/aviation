import { AUTO_SPLIT_MIN_SCALE, computeCamera, resolveView } from '../useCockpitCamera';

// Layout sizes of the instrument panel and of one display unit (with the focus margin).
const PANEL = { x: 0, y: 0, width: 2524, height: 887 };
const MFD = { x: 1266, y: 24, width: 1258, height: 871 };

describe('computeCamera', () => {
  it('fits the whole panel by width in a laptop window and centres it', () => {
    const available = { x: 20, y: 52, width: 1400, height: 690 };
    const camera = computeCamera(PANEL, available);
    expect(camera.scale).toBeCloseTo(1400 / 2524);
    expect(camera.x).toBeCloseTo(20);
    // Vertically centred: equal space above and below the scaled panel.
    const top = camera.y - available.y;
    const bottom = available.height - top - PANEL.height * camera.scale;
    expect(top).toBeCloseTo(bottom);
  });

  it('centres a single unit, moving the panel so the unit sits in the middle', () => {
    const available = { x: 20, y: 52, width: 1400, height: 690 };
    const camera = computeCamera(MFD, available);
    expect(camera.scale).toBeCloseTo(690 / 871);
    const centreX = (MFD.x + MFD.width / 2) * camera.scale + camera.x;
    const centreY = (MFD.y + MFD.height / 2) * camera.scale + camera.y;
    expect(centreX).toBeCloseTo(available.x + available.width / 2);
    expect(centreY).toBeCloseTo(available.y + available.height / 2);
  });

  it('does not enlarge past maxScale on a large screen', () => {
    const available = { x: 0, y: 0, width: 3800, height: 2000 };
    expect(computeCamera(PANEL, available).scale).toBe(1);
    expect(computeCamera(PANEL, available, 1.25).scale).toBe(1.25);
  });

  it('falls back to the identity while sizes are unknown', () => {
    const identity = { scale: 1, x: 0, y: 0 };
    expect(computeCamera(PANEL, { x: 0, y: 0, width: 0, height: 0 })).toEqual(identity);
    expect(computeCamera({ x: 0, y: 0, width: 0, height: 0 }, PANEL)).toEqual(identity);
  });
});

describe('resolveView', () => {
  it('shows both units in auto when they fit at a readable size', () => {
    expect(resolveView('auto', AUTO_SPLIT_MIN_SCALE)).toBe('both');
    expect(resolveView('auto', 0.9)).toBe('both');
  });

  it('shows the PFD alone in auto when the split panel would be too small', () => {
    expect(resolveView('auto', 1400 / 2524)).toBe('pfd');
  });

  it('keeps an explicit choice whatever the screen size', () => {
    expect(resolveView('both', 0.3)).toBe('both');
    expect(resolveView('mfd', 1)).toBe('mfd');
  });
});
