import { useCallback, useEffect, useState } from 'react';
import type { CockpitViewPreference } from './useCockpitCamera';

const STORAGE_KEY = 'cockpit.view';
const PREFERENCES: readonly CockpitViewPreference[] = ['auto', 'pfd', 'mfd', 'both'];

/** Keyboard shortcuts for the views, matching the order of the view switcher. */
export const VIEW_SHORTCUTS: Record<string, CockpitViewPreference> = {
  '1': 'pfd',
  '2': 'mfd',
  '3': 'both',
};

function readStored(): CockpitViewPreference {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return PREFERENCES.find((p) => p === stored) ?? 'auto';
  } catch {
    return 'auto';
  }
}

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

/**
 * The user's cockpit view choice, remembered across reloads, plus the 1/2/3 keyboard shortcuts.
 * Until the user picks a view it is 'auto', which adapts to the screen size.
 */
export function useCockpitViewPreference(): [
  CockpitViewPreference,
  (preference: CockpitViewPreference) => void,
] {
  const [preference, setPreferenceState] = useState<CockpitViewPreference>(readStored);

  const setPreference = useCallback((next: CockpitViewPreference) => {
    setPreferenceState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Storage can be unavailable (private mode); the choice then lasts for this page only.
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || isTypingTarget(e.target)) return;
      const next = VIEW_SHORTCUTS[e.key];
      if (next) setPreference(next);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setPreference]);

  return [preference, setPreference];
}
