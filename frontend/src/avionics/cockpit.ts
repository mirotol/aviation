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
import { courseGuidance, createCdi, interceptHeading } from './cdi';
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
export const cdi = createCdi({ activeLeg: () => currentActiveLeg() });
export const pfd = createPfd(routers.PFD, {
  standardBaro: airData.setStandardBaro,
  toggleObs: cdi.toggleObs,
  obsActive: () => cdi.store.get().obsActive,
});
export const mfd = createMfd(routers.MFD);

export const autopilot = createAutopilot({
  currentHeading: () => telemetryStore.get().snapshot?.attitude.heading ?? null,
  hasActiveWaypoint: () => !!flightPlanStore.get().waypoints?.length,
});

// HDG/ALT/CRS/BARO knobs and AFCS keys work from either bezel. The CDI sits above air data so
// that, in OBS mode, pushing CRS/BARO syncs the course instead of setting standard pressure.
for (const router of Object.values(routers)) {
  router.push(autopilot.handle);
  router.push(airData.handle);
  router.push(cdi.handle);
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

/**
 * The heading NAV mode flies: the bearing to the active waypoint, or in OBS mode a heading that
 * joins and tracks the selected course through it.
 */
function navHeading(): number | null {
  const snapshot = telemetryStore.get().snapshot;
  const leg = currentActiveLeg();
  if (!snapshot || !leg) return null;
  const cdiState = cdi.store.get();
  if (!cdiState.obsActive) return leg.bearing;
  const guidance = courseGuidance(leg, cdiState, snapshot.position);
  return interceptHeading(guidance.course, guidance.crossTrack);
}

function syncAutopilot() {
  if (!telemetryStore.get().snapshot) return;
  const commanded = commandedTargets(autopilot.store.get(), navHeading());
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
  // OBS mode suspends automatic waypoint sequencing.
  const next = cdi.store.get().obsActive
    ? plan.activeIndex
    : sequenceActiveWaypoint(plan, snapshot.position);
  if (next !== plan.activeIndex) flightPlanStore.set({ activeIndex: next });

  // Reaching the final waypoint ends NAV guidance: hold the present heading.
  const leg = currentActiveLeg();
  const atLastWaypoint = !!plan.waypoints && next === plan.waypoints.length - 1;
  if (
    autopilot.store.get().lateralMode === 'NAV' &&
    !cdi.store.get().obsActive &&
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
cdi.store.subscribe(() => {
  pfd.softkeys.refresh(); // OBS softkey annunciator
  syncAutopilot();
});
flightPlanStore.subscribe(() => {
  // Without a plan there is nothing for NAV mode to follow, and OBS mode has no waypoint.
  if (!flightPlanStore.get().waypoints?.length) {
    cdi.cancelObs();
    if (autopilot.store.get().lateralMode === 'NAV') autopilot.store.set({ lateralMode: 'HDG' });
  }
  syncAutopilot();
});
onChannelReset(() => {
  lastSent = null;
  syncAutopilot();
});
