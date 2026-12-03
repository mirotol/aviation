import { act, renderHook } from '@testing-library/react';
import { quantizeDisplayScale, setDisplayScale, useDisplayScale } from '../useDisplayScale';

describe('quantizeDisplayScale', () => {
  it('ignores shrinking: a canvas drawn smaller than native stays sharp', () => {
    expect(quantizeDisplayScale(0.55)).toBe(1);
    expect(quantizeDisplayScale(1)).toBe(1);
  });

  it('rounds enlargement up to the next quarter, so the canvas never has too few pixels', () => {
    expect(quantizeDisplayScale(1.01)).toBe(1.25);
    expect(quantizeDisplayScale(1.25)).toBe(1.25);
    expect(quantizeDisplayScale(2.4)).toBe(2.5);
  });

  it('treats an unknown scale as native', () => {
    expect(quantizeDisplayScale(Number.NaN)).toBe(1);
    expect(quantizeDisplayScale(Infinity)).toBe(1);
  });
});

describe('useDisplayScale', () => {
  afterEach(() => act(() => setDisplayScale(1)));

  it('follows the camera, re-rendering only when the rounded scale changes', () => {
    let renders = 0;
    const { result } = renderHook(() => {
      renders += 1;
      return useDisplayScale();
    });
    expect(result.current).toBe(1);

    act(() => setDisplayScale(0.7)); // still 1
    expect(renders).toBe(1);

    act(() => setDisplayScale(2.1));
    expect(result.current).toBe(2.25);
    act(() => setDisplayScale(2.2)); // same step
    expect(renders).toBe(2);
  });
});
