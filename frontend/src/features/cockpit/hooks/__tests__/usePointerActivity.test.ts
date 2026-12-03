import { act, renderHook } from '@testing-library/react';
import { CHROME_ATTRIBUTE, POINTER_IDLE_DELAY_MS, usePointerActivity } from '../usePointerActivity';

function movePointerOver(target: EventTarget) {
  // jsdom has no PointerEvent; a MouseEvent with the pointer event's name reaches the same listener.
  target.dispatchEvent(new MouseEvent('pointermove', { bubbles: true }));
}

describe('usePointerActivity', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    document.body.innerHTML = '';
  });

  it('is always active outside full screen', () => {
    const { result } = renderHook(() => usePointerActivity(false));
    act(() => jest.advanceTimersByTime(POINTER_IDLE_DELAY_MS * 2));
    expect(result.current).toBe(true);
  });

  it('goes idle once the pointer is still, and active again when it moves', () => {
    const { result } = renderHook(() => usePointerActivity(true));
    expect(result.current).toBe(true);

    act(() => jest.advanceTimersByTime(POINTER_IDLE_DELAY_MS));
    expect(result.current).toBe(false);

    act(() => movePointerOver(document.body));
    expect(result.current).toBe(true);
    act(() => jest.advanceTimersByTime(POINTER_IDLE_DELAY_MS));
    expect(result.current).toBe(false);
  });

  it('stays active while the pointer rests on one of the controls', () => {
    const bar = document.createElement('div');
    bar.setAttribute(CHROME_ATTRIBUTE, '');
    const button = document.createElement('button');
    bar.appendChild(button);
    document.body.appendChild(bar);

    const { result } = renderHook(() => usePointerActivity(true));
    act(() => movePointerOver(button));
    act(() => jest.advanceTimersByTime(POINTER_IDLE_DELAY_MS * 3));
    expect(result.current).toBe(true);
  });

  it('is active again straight away when full screen ends', () => {
    const { result, rerender } = renderHook(({ on }) => usePointerActivity(on), {
      initialProps: { on: true },
    });
    act(() => jest.advanceTimersByTime(POINTER_IDLE_DELAY_MS));
    expect(result.current).toBe(false);
    rerender({ on: false });
    expect(result.current).toBe(true);
    rerender({ on: true }); // and re-entering starts active
    expect(result.current).toBe(true);
  });
});
