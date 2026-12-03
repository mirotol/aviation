import { RefObject, useLayoutEffect, useState } from 'react';
import { setDisplayScale } from '../../../hooks/useDisplayScale';

/** What the cockpit shows: one display unit filling the screen, or both side by side. */
export type CockpitView = 'pfd' | 'mfd' | 'both';
/** The user's choice. 'auto' shows both when they fit at a readable size, else the PFD alone. */
export type CockpitViewPreference = CockpitView | 'auto';

/** Below this scale the side-by-side panel is too small to read, so 'auto' shows one unit. */
export const AUTO_SPLIT_MIN_SCALE = 0.7;

/** Space kept around a single focused unit, in panel (unscaled) pixels. */
const FOCUS_MARGIN = 16;

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Camera {
  scale: number;
  /** Translation applied before the scale, with the transform origin at the panel's top left. */
  x: number;
  y: number;
}

/**
 * The largest uniform scale at which `target` fits `available`, capped at `maxScale`, and the
 * translation that centres the target in it. `target` is in the panel's own (untransformed) pixels,
 * `available` in the container's. Falls back to the identity while any size is still unknown (zero).
 */
export function computeCamera(target: Rect, available: Rect, maxScale = 1): Camera {
  if (target.width <= 0 || target.height <= 0 || available.width <= 0 || available.height <= 0) {
    return { scale: 1, x: 0, y: 0 };
  }
  const scale = Math.min(
    available.width / target.width,
    available.height / target.height,
    maxScale
  );
  return {
    scale,
    x: available.x + available.width / 2 - (target.x + target.width / 2) * scale,
    y: available.y + available.height / 2 - (target.y + target.height / 2) * scale,
  };
}

/** The view to show for a preference, given the scale at which both units would fit. */
export function resolveView(preference: CockpitViewPreference, splitScale: number): CockpitView {
  if (preference !== 'auto') return preference;
  return splitScale >= AUTO_SPLIT_MIN_SCALE ? 'both' : 'pfd';
}

function layoutRect(el: HTMLElement, margin = 0): Rect {
  return {
    x: el.offsetLeft - margin,
    y: el.offsetTop - margin,
    width: el.offsetWidth + 2 * margin,
    height: el.offsetHeight + 2 * margin,
  };
}

/**
 * Points a "camera" at the instrument panel: scales and moves `panelRef` so that the resolved view
 * (the whole panel, or one display unit) fits the content box of `containerRef`.
 *
 * Both units stay mounted and laid out at their native pixel size; only a transform changes. That
 * keeps the instruments' fixed geometry (tape pixels per knot, SVG coordinates) intact, the browser
 * maps pointer and wheel events through the transform, and switching views keeps all display state.
 *
 * The transform is written as CSS custom properties directly on the panel, so resizing does not
 * re-render the instruments. Only the resolved view is React state, and it changes only when the
 * preference changes or 'auto' crosses its threshold.
 */
export function useCockpitCamera(
  containerRef: RefObject<HTMLElement | null>,
  panelRef: RefObject<HTMLElement | null>,
  unitRefs: Record<'pfd' | 'mfd', RefObject<HTMLElement | null>>,
  preference: CockpitViewPreference,
  maxScale = 1
): CockpitView {
  const [view, setView] = useState<CockpitView>(preference === 'auto' ? 'both' : preference);
  const { pfd: pfdRef, mfd: mfdRef } = unitRefs;

  useLayoutEffect(() => {
    const container = containerRef.current;
    const panel = panelRef.current;
    const units = { pfd: pfdRef.current, mfd: mfdRef.current };
    if (!container || !panel || !units.pfd || !units.mfd) return;

    const update = () => {
      const style = getComputedStyle(container);
      const paddingLeft = parseFloat(style.paddingLeft);
      const paddingTop = parseFloat(style.paddingTop);
      const available: Rect = {
        x: paddingLeft,
        y: paddingTop,
        width: container.clientWidth - paddingLeft - parseFloat(style.paddingRight),
        height: container.clientHeight - paddingTop - parseFloat(style.paddingBottom),
      };

      // offsetWidth/offsetLeft are layout values and ignore the transform we apply.
      const whole: Rect = { x: 0, y: 0, width: panel.offsetWidth, height: panel.offsetHeight };
      const split = computeCamera(whole, available, maxScale);
      const resolved = resolveView(preference, split.scale);
      const unit = resolved === 'both' ? null : units[resolved];
      const camera = unit
        ? computeCamera(layoutRect(unit, FOCUS_MARGIN), available, maxScale)
        : split;

      panel.style.setProperty('--camera-scale', String(camera.scale));
      panel.style.setProperty('--camera-x', `${camera.x}px`);
      panel.style.setProperty('--camera-y', `${camera.y}px`);
      setDisplayScale(camera.scale);
      setView(resolved);
    };

    update();

    // Animate later moves (view switches), but not the first placement.
    const frame = requestAnimationFrame(() => {
      panel.dataset.cameraReady = 'true';
    });

    // Observing both covers viewport changes, container padding changes and content that changes
    // its own size (e.g. once fonts load). A transform never triggers the observer, so this can't loop.
    const observer = new ResizeObserver(update);
    observer.observe(container);
    observer.observe(panel);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [containerRef, panelRef, pfdRef, mfdRef, preference, maxScale]);

  return view;
}
