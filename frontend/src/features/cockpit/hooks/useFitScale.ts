import { RefObject, useLayoutEffect } from 'react';

export interface FitScaleInput {
  /** Space available for the content (container content box), in CSS pixels. */
  availableWidth: number;
  availableHeight: number;
  /** Untransformed layout size of the content, in CSS pixels. */
  naturalWidth: number;
  naturalHeight: number;
  /** Upper bound for the scale. 1 keeps the content at its native size on large screens. */
  maxScale?: number;
}

/**
 * The largest uniform scale at which the content fits the available space, preserving its aspect
 * ratio. Falls back to 1 while either size is still unknown (zero).
 */
export function computeFitScale({
  availableWidth,
  availableHeight,
  naturalWidth,
  naturalHeight,
  maxScale = 1,
}: FitScaleInput): number {
  if (naturalWidth <= 0 || naturalHeight <= 0 || availableWidth <= 0 || availableHeight <= 0) {
    return 1;
  }
  return Math.min(availableWidth / naturalWidth, availableHeight / naturalHeight, maxScale);
}

/**
 * Scales `contentRef` as one unit so it fits inside the content box of `containerRef`.
 *
 * The scale is written to the content element as the `--fit-scale` CSS custom property, which the
 * stylesheet applies as `transform: scale(...)`. A transform keeps the content's internal pixel
 * geometry untouched (tape pixels per knot/foot, SVG coordinates), and the browser maps pointer and
 * wheel events through it, so hit testing still lands on the right element.
 *
 * The property is set directly on the element rather than through React state, so resizing (and the
 * padding transition when the side panel opens) does not re-render the instruments.
 */
export function useFitScale(
  containerRef: RefObject<HTMLElement | null>,
  contentRef: RefObject<HTMLElement | null>,
  maxScale = 1
): void {
  useLayoutEffect(() => {
    const container = containerRef.current;
    const content = contentRef.current;
    if (!container || !content) return;

    const update = () => {
      const style = getComputedStyle(container);
      const availableWidth =
        container.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const availableHeight =
        container.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      // offsetWidth/offsetHeight are layout sizes and ignore the transform we apply.
      const scale = computeFitScale({
        availableWidth,
        availableHeight,
        naturalWidth: content.offsetWidth,
        naturalHeight: content.offsetHeight,
        maxScale,
      });
      content.style.setProperty('--fit-scale', String(scale));
    };

    update();

    // Observing both covers viewport changes, container padding changes and content that changes
    // its own size (e.g. once fonts load). A transform never triggers the observer, so this can't loop.
    const observer = new ResizeObserver(update);
    observer.observe(container);
    observer.observe(content);
    return () => observer.disconnect();
  }, [containerRef, contentRef, maxScale]);
}
