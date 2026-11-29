import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { DisplayId, KeyId } from './core/bezel';
import { InputHandler } from './core/inputRouter';
import { SoftkeyMenu } from './core/softkeys';
import { useStore } from './core/store';
import { DisplayBrightness } from './displaySettings';
import { displaySettings, mfd, pfd, routers, softkeySystems } from './cockpit';
import { activeLegInfo, ActiveLegInfo, flightPlanStore } from './fms/flightPlan';
import { useFlightData } from './telemetry';

/**
 * Puts `handler` on top of the display's input stack while the component is mounted. The latest
 * handler is always used, so it can read current props and state without re-registering.
 */
export function useInputLayer(display: DisplayId, handler: InputHandler) {
  const latest = useRef(handler);
  useLayoutEffect(() => {
    latest.current = handler;
  });
  useEffect(() => routers[display].push((e) => latest.current(e)), [display]);
}

export const useSoftkeys = (display: DisplayId): SoftkeyMenu =>
  useStore(softkeySystems[display].store, (s) => s.visible);

/** Number of softkey sub-menus open on top of the root menu. */
export const useSoftkeyDepth = (display: DisplayId): number =>
  useStore(softkeySystems[display].store, (s) => s.stack.length);

export const useDisplayBrightness = (display: DisplayId): DisplayBrightness =>
  useStore(displaySettings.store, (s) => s[display]);

/** The bezel key whose window is currently open on this display, for its annunciator. */
export function useActiveKey(display: DisplayId): KeyId | null {
  const pfdKey = useStore(pfd.store, (s) => pfd.activeKey(s));
  const mfdKey = useStore(mfd.store, (s) => mfd.activeKey(s));
  return display === 'PFD' ? pfdKey : mfdKey;
}

/** Navigation data for the leg to the active waypoint, or null without a flight plan. */
export function useActiveLeg(): ActiveLegInfo | null {
  const snapshot = useFlightData();
  const plan = useStore(flightPlanStore, (s) => s);
  return useMemo(
    () =>
      snapshot ? activeLegInfo(plan, snapshot.position, snapshot.groundTrack.groundSpeed) : null,
    [snapshot, plan]
  );
}
