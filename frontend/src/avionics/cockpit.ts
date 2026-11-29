import { BezelEvent, DisplayId } from './core/bezel';
import { InputRouter } from './core/inputRouter';
import { createDisplaySettings } from './displaySettings';
import { createPfd } from './pfd/pfd';
import { createMfd } from './mfd/mfd';

/**
 * The cockpit's avionics instances. Logic modules expose factories so tests can build fresh
 * instances; the running app uses these singletons.
 */
export const routers: Record<DisplayId, InputRouter> = {
  PFD: new InputRouter(),
  MFD: new InputRouter(),
};

export const displaySettings = createDisplaySettings();
export const pfd = createPfd(routers.PFD);
export const mfd = createMfd(routers.MFD);

export const softkeySystems = { PFD: pfd.softkeys, MFD: mfd.softkeys } as const;

/** Entry point for every bezel knob, key and softkey. */
export function dispatchBezelEvent(event: BezelEvent) {
  routers[event.display].dispatch(event);
}
