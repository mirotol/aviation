import { computeFitScale } from '../useFitScale';

const PANEL = { naturalWidth: 2524, naturalHeight: 887 };

describe('computeFitScale', () => {
  it('is limited by width on a wide panel in a 1280x800 window', () => {
    const scale = computeFitScale({ ...PANEL, availableWidth: 1240, availableHeight: 596 });
    expect(scale).toBeCloseTo(1240 / 2524);
  });

  it('is limited by height when the window is short', () => {
    const scale = computeFitScale({ ...PANEL, availableWidth: 2520, availableHeight: 400 });
    expect(scale).toBeCloseTo(400 / 887);
  });

  it('does not enlarge past maxScale on a large screen', () => {
    expect(computeFitScale({ ...PANEL, availableWidth: 3800, availableHeight: 2000 })).toBe(1);
    expect(
      computeFitScale({ ...PANEL, availableWidth: 3800, availableHeight: 2000, maxScale: 1.25 })
    ).toBe(1.25);
  });

  it('falls back to 1 while sizes are unknown', () => {
    expect(computeFitScale({ ...PANEL, availableWidth: 0, availableHeight: 0 })).toBe(1);
    expect(
      computeFitScale({
        naturalWidth: 0,
        naturalHeight: 0,
        availableWidth: 1280,
        availableHeight: 800,
      })
    ).toBe(1);
  });
});
