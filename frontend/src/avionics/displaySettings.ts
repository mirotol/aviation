import { createStore } from './core/store';
import { DisplayId } from './core/bezel';

export type DisplayMode = 'AUTO' | 'MANUAL';

export interface DisplayBrightness {
  mode: DisplayMode;
  /** Backlight level in percent, 20–100. */
  level: number;
}

export const MIN_BRIGHTNESS = 20;
export const MAX_BRIGHTNESS = 100;

export function createDisplaySettings() {
  const store = createStore<Record<DisplayId, DisplayBrightness>>({
    PFD: { mode: 'AUTO', level: MAX_BRIGHTNESS },
    MFD: { mode: 'AUTO', level: MAX_BRIGHTNESS },
  });

  const update = (display: DisplayId, patch: Partial<DisplayBrightness>) =>
    store.set((s) => ({ [display]: { ...s[display], ...patch } }));

  return {
    store,
    toggleMode(display: DisplayId) {
      update(display, { mode: store.get()[display].mode === 'AUTO' ? 'MANUAL' : 'AUTO' });
    },
    /** Only adjusts the level in MANUAL mode, like the real setup menu. */
    adjustLevel(display: DisplayId, delta: number) {
      const current = store.get()[display];
      if (current.mode !== 'MANUAL') return;
      const level = Math.min(Math.max(current.level + delta, MIN_BRIGHTNESS), MAX_BRIGHTNESS);
      update(display, { level });
    },
  };
}

export type DisplaySettings = ReturnType<typeof createDisplaySettings>;
