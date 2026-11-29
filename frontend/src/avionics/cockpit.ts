import { BezelEvent, DisplayId } from './core/bezel';
import { InputRouter } from './core/inputRouter';
import { createDisplaySettings } from './displaySettings';
import { createPfd } from './pfd/pfd';
import { createMfd } from './mfd/mfd';
import { AutopilotTargets, commandedTargets, createAutopilot, targetsDiffer } from './autopilot';
import {
  activeLegInfo,
  flightPlanStore,
  sequenceActiveWaypoint,
  WAYPOINT_ARRIVAL_NM,
} from './fms/flightPlan';
import { telemetryStore } from './telemetry';
import { createAirData, pressureAltitudeFor } from './airData';
import { onChannelReset, sendCommand } from './link';

/**
 * The cockpit's avionics instances. Logic modules expose factories so tests can build fresh
 * instances; the running app uses these singletons.
 */
export const routers: Record<DisplayId, InputRouter> = {
  PFD: new InputRouter(),
  MFD: new InputRouter(),
};

export const displaySettings = createDisplaySettings();
export const airData = createAirData();
export const pfd = createPfd(routers.PFD, { standardBaro: airData.setStandardBaro });
export const mfd = createMfd(routers.MFD);

export const autopilot = createAutopilot({
  currentHeading: () => telemetryStore.get().snapshot?.attitude.heading ?? null,
  hasActiveWaypoint: () => !!flightPlanStore.get().waypoints?.length,
});

// HDG/ALT/BARO knobs and AFCS keys work from either bezel.
for (const router of Object.values(routers)) {
  router.push(autopilot.handle);
  router.push(airData.handle);
}

export const softkeySystems = { PFD: pfd.softkeys, MFD: mfd.softkeys } as const;

/** Entry point for every bezel knob, key and softkey. */
export function dispatchBezelEvent(event: BezelEvent) {
  routers[event.display].dispatch(event);
}

// --- Flight plan sequencing and autopilot commands, driven by telemetry --------------------

/** Resend the targets at least this often, in case a message was lost or the provider changed. */
const AUTOPILOT_RESEND_MS = 2000;
let lastSent: AutopilotTargets | null = null;
let lastSentAt = 0;
let lastBaro = 0;

function currentActiveLeg() {
  const snapshot = telemetryStore.get().snapshot;
  if (!snapshot) return null;
  return activeLegInfo(flightPlanStore.get(), snapshot.position, snapshot.groundTrack.groundSpeed);
}

function syncAutopilot() {
  if (!telemetryStore.get().snapshot) return;
  const commanded = commandedTargets(autopilot.store.get(), currentActiveLeg()?.bearing ?? null);
  // The selected altitude is what the altimeter should read; the aircraft flies pressure altitude.
  const targets = {
    ...commanded,
    altitude: pressureAltitudeFor(commanded.altitude, airData.store.get().baroInHg),
  };
  const now = Date.now();
  const due =
    !lastSent || targetsDiffer(targets, lastSent) || now - lastSentAt > AUTOPILOT_RESEND_MS;
  if (due && sendCommand('/app/autopilot', targets)) {
    lastSent = targets;
    lastSentAt = now;
  }
}

function onTelemetry() {
  const snapshot = telemetryStore.get().snapshot;
  if (!snapshot) return;
  airData.update(snapshot);

  const plan = flightPlanStore.get();
  const next = sequenceActiveWaypoint(plan, snapshot.position);
  if (next !== plan.activeIndex) flightPlanStore.set({ activeIndex: next });

  // Reaching the final waypoint ends NAV guidance: hold the present heading.
  const leg = currentActiveLeg();
  const atLastWaypoint = !!plan.waypoints && next === plan.waypoints.length - 1;
  if (
    autopilot.store.get().lateralMode === 'NAV' &&
    atLastWaypoint &&
    leg &&
    leg.distance < WAYPOINT_ARRIVAL_NM
  ) {
    autopilot.revertToHeading(snapshot.attitude.heading);
  }

  syncAutopilot();
}

telemetryStore.subscribe(onTelemetry);
autopilot.store.subscribe(syncAutopilot);
airData.store.subscribe(() => {
  // Only the altimeter setting affects the targets; the trend updates 20 times a second.
  if (airData.store.get().baroInHg !== lastBaro) {
    lastBaro = airData.store.get().baroInHg;
    syncAutopilot();
  }
});
flightPlanStore.subscribe(() => {
  // Without a plan there is nothing for NAV mode to follow.
  if (!flightPlanStore.get().waypoints?.length && autopilot.store.get().lateralMode === 'NAV') {
    autopilot.store.set({ lateralMode: 'HDG' });
  }
  syncAutopilot();
});
onChannelReset(() => {
  lastSent = null;
  syncAutopilot();
});
