import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { isTypingTarget } from './useCockpitViewPreference';

/** Keyboard shortcut that toggles full screen, next to the 1/2/3 view shortcuts. */
export const FULLSCREEN_SHORTCUT = 'f';

function subscribe(onChange: () => void) {
  document.addEventListener('fullscreenchange', onChange);
  return () => document.removeEventListener('fullscreenchange', onChange);
}

const getSnapshot = () => document.fullscreenElement !== null;
const getServerSnapshot = () => false;

/** Whether the browser can put the page in full screen at all (iPhone Safari, some iframes can't). */
export const isFullscreenSupported = () =>
  typeof document !== 'undefined' && document.fullscreenEnabled === true;

/** Enters or leaves browser full screen for the whole page. */
export function toggleFullscreen(): void {
  if (document.fullscreenElement) {
    void document.exitFullscreen().catch(() => undefined);
  } else if (isFullscreenSupported()) {
    // Rejected when not started by a user gesture or blocked by policy; the page just stays as it is.
    void document.documentElement.requestFullscreen().catch(() => undefined);
  }
}

/**
 * Whether the page is in browser full screen. The browser owns this state (Esc leaves full screen
 * without asking the page), so it is read from `document.fullscreenElement`, never kept in React.
 */
export function useIsFullscreen(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/** Full-screen state plus the F shortcut. Call it once, at the top of the app. */
export function useFullscreen(): [boolean, () => void] {
  const isFullscreen = useIsFullscreen();
  const toggle = useCallback(() => toggleFullscreen(), []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || isTypingTarget(e.target)) return;
      if (e.key.toLowerCase() === FULLSCREEN_SHORTCUT) toggleFullscreen();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return [isFullscreen, toggle];
}
