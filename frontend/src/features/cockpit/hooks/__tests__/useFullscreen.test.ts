import { act, renderHook } from '@testing-library/react';
import { useFullscreen } from '../useFullscreen';

/** jsdom has no Fullscreen API, so stand in for the browser's. */
function installFullscreenApi() {
  let element: Element | null = null;
  const change = () => document.dispatchEvent(new Event('fullscreenchange'));
  Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true });
  Object.defineProperty(document, 'fullscreenElement', {
    configurable: true,
    get: () => element,
  });
  const request = jest.fn(() => {
    element = document.documentElement;
    change();
    return Promise.resolve();
  });
  const exit = jest.fn(() => {
    element = null;
    change();
    return Promise.resolve();
  });
  document.documentElement.requestFullscreen = request;
  document.exitFullscreen = exit;
  return {
    request,
    exit,
    /** The user pressed Esc: the browser leaves full screen without asking the page. */
    browserExit: () => {
      element = null;
      change();
    },
  };
}

const press = (key: string, init: KeyboardEventInit = {}, target: EventTarget = window) =>
  act(() => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...init }));
  });

describe('useFullscreen', () => {
  let api: ReturnType<typeof installFullscreenApi>;
  beforeEach(() => {
    api = installFullscreenApi();
  });

  it('toggles full screen and follows the browser', () => {
    const { result } = renderHook(() => useFullscreen());
    expect(result.current[0]).toBe(false);

    act(() => result.current[1]());
    expect(api.request).toHaveBeenCalledTimes(1);
    expect(result.current[0]).toBe(true);

    act(() => api.browserExit());
    expect(result.current[0]).toBe(false);
  });

  it('toggles with the F key', () => {
    const { result } = renderHook(() => useFullscreen());
    press('f');
    expect(result.current[0]).toBe(true);
    press('F'); // with caps lock or shift
    expect(api.exit).toHaveBeenCalledTimes(1);
    expect(result.current[0]).toBe(false);
  });

  it('leaves F alone with a modifier, on key repeat, or while typing', () => {
    renderHook(() => useFullscreen());
    press('f', { metaKey: true });
    press('f', { repeat: true });
    const input = document.createElement('input');
    document.body.appendChild(input);
    press('f', {}, input);
    input.remove();
    expect(api.request).not.toHaveBeenCalled();
  });
});
