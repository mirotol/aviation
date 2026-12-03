import { useEffect, useSyncExternalStore } from 'react';
import { isTypingTarget } from './useCockpitViewPreference';

/** Keyboard shortcut that hides the simulator's controls, or brings them back. */
export const HIDE_CONTROLS_SHORTCUT = 'h';

/**
 * Whether the user has hidden the controls around the cockpit (status strip, view switcher,
 * playback bar) so that only the displays show. Unlike the auto-hide in full screen, moving the
 * pointer doesn't bring them back; only H or the hint at the top does. Kept for this page only, so a
 * reload never starts with the controls out of sight.
 */
let hidden = false;
const listeners = new Set<() => void>();

export function setControlsHidden(next: boolean): void {
  if (next === hidden) return;
  hidden = next;
  listeners.forEach((listener) => listener());
}

export const toggleControlsHidden = () => setControlsHidden(!hidden);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = () => hidden;

export function useControlsHidden(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** The hidden state plus the H shortcut. Call it once, at the top of the app. */
export function useHideControls(): boolean {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || isTypingTarget(e.target)) return;
      if (e.key.toLowerCase() === HIDE_CONTROLS_SHORTCUT) toggleControlsHidden();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return useControlsHidden();
}
