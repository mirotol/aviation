/**
 * The PFD's vertical layout, in pixels of the 1024 x 768 display, measured from the top of the
 * content area: below the navigation bar and above the softkey bar, 682px tall.
 *
 * Proportions follow the NXi Pilot's Guide (190-02177-00), Figure 5-1: the airspeed and altitude
 * tapes and the attitude indicator's aircraft symbol share a reference line about a third of the
 * way down, and the tapes end where the lower corners begin, which hold the Inset Map (left) and
 * the PFD windows (right). The exact numbers are inferred from the figure. The CSS
 * (AirSpeedTape.css, AltimeterTape.css, VerticalSpeedIndicator.css, AttitudeIndicator.css,
 * PfdWindows.css) uses the same values.
 */

export const PFD_CONTENT_HEIGHT = 682;
/** The Inset Map's height (InsetMap.css): the tapes end where it begins. */
export const PFD_INSET_MAP_HEIGHT = 230;
/** The tapes and the vertical speed scale, including the tapes' 1px border. */
export const PFD_TAPE_HEIGHT = PFD_CONTENT_HEIGHT - PFD_INSET_MAP_HEIGHT;
/** The line the airspeed and altitude pointers and the aircraft symbol sit on: mid-tape. */
export const PFD_REFERENCE_Y = PFD_TAPE_HEIGHT / 2;
/** The tapes' border and header (IAS / selected altitude), above their scale window. */
const TAPE_BORDER = 1;
const TAPE_HEADER_HEIGHT = 45;
/** From the top of a tape's scale window to the pointer's centre line. */
export const TAPE_POINTER_Y = PFD_REFERENCE_Y - TAPE_BORDER - TAPE_HEADER_HEIGHT;
