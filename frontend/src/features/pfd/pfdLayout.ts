import type { CSSProperties } from 'react';

/**
 * Where the PFD's instruments sit, in pixels of the content area: the 1016 x 682 between the
 * navigation bar and the softkey bar, inside the display's 4px bezel (screen x - 4, y - 56).
 *
 * The layout follows the NXi Pilot's Guide (190-02177-00), Figure 5-1, and the sizes follow the
 * Working Title G1000 NXi, which places the same instruments on a 1024 x 768 PFD:
 * - The attitude indicator fills the display. Its aircraft symbol sits at REFERENCE, a third of
 *   the way down and a little left of centre, and the HSI is centred under it.
 * - The airspeed tape, the altimeter and the vertical speed indicator are translucent overlays
 *   around it, their pointers on the same line as the aircraft symbol. Sky and ground show to
 *   the left of the airspeed tape and to the right of the VSI (Figure 5-1).
 * - The lower corners hold the Inset Map (left) and the PFD windows (right).
 *
 * The CSS reads these through the custom properties in `pfdLayoutStyle`.
 */

export const PFD_CONTENT = { width: 1016, height: 682 } as const;

/** The aircraft symbol, and the line the airspeed, altitude and vertical speed pointers sit on. */
export const REFERENCE = { x: 456, y: 222 } as const;

/** The airspeed tape (Figure 2-3): a box for the reference speed, the tape, and the TAS box. */
export const AIRSPEED = { left: 150, top: 26, width: 87, topBox: 31, tape: 331, bottomBox: 28 };
/** The altimeter (Figure 2-9): the selected altitude box, the tape, and the barometric setting. */
export const ALTIMETER = { left: 696, top: 26, width: 108, topBox: 31, tape: 330, bottomBox: 31 };
/**
 * The Glideslope Indicator (Figure 2-12): a narrow strip just left of the altimeter, its scale
 * centred on the reference line, with the source letter above. Sizes follow the Working Title
 * G1000 NXi (`VerticalDeviation`): 24 px wide, dots 40 px apart.
 */
export const GLIDESLOPE = { width: 24, label: 24, dotSpacing: 40, scale: 200 } as const;
/**
 * The marker beacon annunciation (Figure 2-31): a small box left of the altimeter, just below the
 * selected altitude, above the Glideslope Indicator. 25 x 23 in the Working Title G1000 NXi.
 */
export const MARKER = { width: 24, height: 23, gap: 4 } as const;
/** The vertical speed scale, just right of the altimeter, centred on the reference line. */
export const VSI = { left: 804, width: 48, height: 296 } as const;

/** Knots on the airspeed tape: 60 kt viewable at a time (2.1, Airspeed Indicator). */
export const AIRSPEED_PX_PER_KT = AIRSPEED.tape / 60;
/** Feet on the altimeter: 600 ft viewable at a time (2.1, Altimeter). */
export const ALTITUDE_PX_PER_FT = ALTIMETER.tape / 600;
/** The VSI scale: ±2000 fpm (2.1, Vertical Speed Indicator) over 128px each way. */
export const VSI_PX_PER_FPM = 128 / 2000;

/** From the top of a tape's scale window to the pointer's centre line. */
export const AIRSPEED_POINTER_Y = REFERENCE.y - AIRSPEED.top - AIRSPEED.topBox;
export const ALTITUDE_POINTER_Y = REFERENCE.y - ALTIMETER.top - ALTIMETER.topBox;

/**
 * The attitude indicator's box, centred on the aircraft symbol and large enough to cover the
 * content area on every side (whatever reaches past it is clipped).
 */
const halfWidth = Math.max(REFERENCE.x, PFD_CONTENT.width - REFERENCE.x);
const halfHeight = Math.max(REFERENCE.y, PFD_CONTENT.height - REFERENCE.y);
export const ATTITUDE_BOX = {
  left: REFERENCE.x - halfWidth,
  top: REFERENCE.y - halfHeight,
  width: 2 * halfWidth,
  height: 2 * halfHeight,
};

const px = (n: number) => `${n}px`;

/** The layout as CSS custom properties, set on `.pfd-content`. */
export const pfdLayoutStyle = {
  '--pfd-ref-x': px(REFERENCE.x),
  '--pfd-ref-y': px(REFERENCE.y),
  '--att-left': px(ATTITUDE_BOX.left),
  '--att-top': px(ATTITUDE_BOX.top),
  '--att-width': px(ATTITUDE_BOX.width),
  '--att-height': px(ATTITUDE_BOX.height),
  '--asi-left': px(AIRSPEED.left),
  '--asi-top': px(AIRSPEED.top),
  '--asi-width': px(AIRSPEED.width),
  '--asi-top-box': px(AIRSPEED.topBox),
  '--asi-tape': px(AIRSPEED.tape),
  '--asi-bottom-box': px(AIRSPEED.bottomBox),
  '--alt-left': px(ALTIMETER.left),
  '--alt-top': px(ALTIMETER.top),
  '--alt-width': px(ALTIMETER.width),
  '--alt-top-box': px(ALTIMETER.topBox),
  '--alt-tape': px(ALTIMETER.tape),
  '--alt-bottom-box': px(ALTIMETER.bottomBox),
  '--gs-left': px(ALTIMETER.left - GLIDESLOPE.width - 2),
  '--gs-top': px(REFERENCE.y - GLIDESLOPE.scale / 2 - GLIDESLOPE.label),
  '--gs-width': px(GLIDESLOPE.width),
  '--gs-label': px(GLIDESLOPE.label),
  '--gs-scale': px(GLIDESLOPE.scale),
  '--mkr-left': px(ALTIMETER.left - MARKER.width - 2),
  '--mkr-top': px(ALTIMETER.top + ALTIMETER.topBox + MARKER.gap),
  '--mkr-width': px(MARKER.width),
  '--mkr-height': px(MARKER.height),
  '--vsi-left': px(VSI.left),
  '--vsi-top': px(REFERENCE.y - VSI.height / 2),
  '--vsi-width': px(VSI.width),
  '--vsi-height': px(VSI.height),
} as CSSProperties;
