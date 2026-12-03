import { useEffect, useState } from 'react';

/** How long the pointer counts as active after it last moved. */
export const POINTER_IDLE_DELAY_MS = 2500;

/**
 * Marks the page's own controls around the cockpit (status strip, view switcher, playback bar,
 * simulator panel). While the pointer rests on one of them it stays active.
 */
export const CHROME_ATTRIBUTE = 'data-sim-chrome';

function isOnChrome(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(`[${CHROME_ATTRIBUTE}]`) !== null;
}

/**
 * Whether the user is using the pointer, for full screen: the controls around the cockpit and the
 * cursor fade out once it has been still for a moment, and any movement or touch brings them back.
 * It stays active while the pointer rests on one of the controls. Keys don't count, so flying with
 * the arrow keys keeps the screen clear. Always true while not `enabled`.
 */
export function usePointerActivity(enabled: boolean): boolean {
  const [active, setActive] = useState(true);

  useEffect(() => {
    if (!enabled) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const idleLater = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setActive(false), POINTER_IDLE_DELAY_MS);
    };
    const onPointer = (e: PointerEvent) => {
      setActive(true);
      if (isOnChrome(e.target)) clearTimeout(timer);
      else idleLater();
    };

    idleLater();
    window.addEventListener('pointermove', onPointer);
    window.addEventListener('pointerdown', onPointer);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('pointerdown', onPointer);
      setActive(true); // active again straight away when full screen ends
    };
  }, [enabled]);

  return !enabled || active;
}
