import { useSyncExternalStore } from 'react';

/**
 * How much the cockpit camera enlarges the displays (see useCockpitCamera), for content that draws
 * into a canvas at its own resolution. A CSS transform only stretches a canvas's pixels, so the map
 * goes soft once the displays are scaled past their native size, as in full screen on a big monitor.
 *
 * Only enlargement matters, so the value is at least 1, and it is rounded to steps of a quarter so
 * that dragging a window edge doesn't reallocate the canvas at every pixel.
 */
let scale = 1;
const listeners = new Set<() => void>();

export const DISPLAY_SCALE_STEP = 0.25;

export function quantizeDisplayScale(cameraScale: number): number {
  if (!Number.isFinite(cameraScale) || cameraScale <= 1) return 1;
  return Math.ceil(cameraScale / DISPLAY_SCALE_STEP) * DISPLAY_SCALE_STEP;
}

/** Called by the camera whenever it moves. */
export function setDisplayScale(cameraScale: number): void {
  const next = quantizeDisplayScale(cameraScale);
  if (next === scale) return;
  scale = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = () => scale;

export function useDisplayScale(): number {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
