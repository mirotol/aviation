import { act, renderHook } from '@testing-library/react';
import { setControlsHidden, useControlsHidden, useHideControls } from '../useHideControls';

const press = (key: string, init: KeyboardEventInit = {}, target: EventTarget = window) =>
  act(() => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...init }));
  });

describe('useHideControls', () => {
  afterEach(() => act(() => setControlsHidden(false)));

  it('starts with the controls showing', () => {
    const { result } = renderHook(() => useHideControls());
    expect(result.current).toBe(false);
  });

  it('toggles with the H key, and every reader follows', () => {
    const { result } = renderHook(() => useHideControls());
    const reader = renderHook(() => useControlsHidden());
    press('h');
    expect(result.current).toBe(true);
    expect(reader.result.current).toBe(true);
    press('H');
    expect(result.current).toBe(false);
  });

  it('can be set directly, as the view switcher and the hint do', () => {
    const { result } = renderHook(() => useControlsHidden());
    act(() => setControlsHidden(true));
    expect(result.current).toBe(true);
    act(() => setControlsHidden(false));
    expect(result.current).toBe(false);
  });

  it('leaves H alone with a modifier, on key repeat, or while typing', () => {
    const { result } = renderHook(() => useHideControls());
    press('h', { ctrlKey: true });
    press('h', { repeat: true });
    const input = document.createElement('input');
    document.body.appendChild(input);
    press('h', {}, input);
    input.remove();
    expect(result.current).toBe(false);
  });
});
