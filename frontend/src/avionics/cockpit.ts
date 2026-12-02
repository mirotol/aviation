import { BezelEvent, DisplayId } from './core/bezel';
import { InputRouter } from './core/inputRouter';
import { createDisplaySettings } from './displaySettings';
import { createPfd } from './pfd/pfd';
import { createSvt } from './pfd/svt';
import { createMfd } from './mfd/mfd';
import {
  AircraftState,
  AutopilotTargets,
  commandedTargets,
  createAutopilot,
  FlightDirectorCommand,
  flightDirectorCommand,
  targetsDiffer,
} from './autopilot';
import {
  activateDirectTo,
  activeLegInfo,
  cancelDirectTo,
  flightPlanStore,
  sequenceActiveWaypoint,
} from './fms/flightPlan';
import { NavPoint } from '../providers/WebSocketContext';
import { DirectToWindowDeps } from './fms/directToWindow';
import { searchWaypoints } from './fms/waypointSearch';
import { telemetryStore } from './telemetry';
import { createAirData, indicatedAltitude, pressureAltitudeFor } from './airData';
import { courseGuidance, createCdi, createDriftFilter, gpsSteeringHeading } from './cdi';
import { createEis } from './eis';
import { createThrottle } from './throttle';
import { createWindControl } from './windControl';
import { createFlightControls } from './flightControls';
import { onChannelReset, sendCommand } from './link';
import { createWindData } from './windData';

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
export const svt = createSvt();
/** Wind drift as GPS measures it, so GPS mode can hold a ground track. */
const drift = createDriftFilter();
export const pfd = createPfd(routers.PFD, {
  standardBaro: airData.setStandardBaro,
  toggleObs: cdi.toggleObs,
  obsActive: () => cdi.store.get().obsActive,
  toggleSvtTerrain: svt.toggleTerrain,
  svtTerrainOn: () => svt.store.get().terrain,
});
export const eis = createEis();
export const windData = createWindData();
export const mfd = createMfd(routers.MFD, {
  eisDisplay: () => eis.store.get().display,
  showEisDisplay: eis.showDisplay,
  resetFuel: eis.resetFuel,
  adjustFuelRemaining: eis.adjustFuelRemaining,
  setFuelRemaining: eis.setFuelRemaining,
});
export const throttle = createThrottle({ telemetry: telemetryStore, send: sendCommand });
/** The simulator's wind setting, for the control bar. The avionics never read it. */
export const windControl = createWindControl({ telemetry: telemetryStore, send: sendCommand });

export const autopilot = createAutopilot({
  aircraft: () => aircraftState(),
  gpsCrossTrack: () => gpsGuidance()?.crossTrack ?? null,
});
export const flightControls = createFlightControls({ nudge: autopilot.nudgeManualAttitude });

// HDG/ALT/CRS/BARO knobs and AFCS keys work from either bezel. The CDI sits above air data so
// that pushing CRS/BARO syncs the course (STD baro is on PFD Opt).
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

/** Direct-to from the Direct-to Window of either display (Pilot's Guide 5.5). */
export const directTo = {
  /** Activates a direct-to from the present position; false without a GPS position. */
  activate(target: NavPoint): boolean {
    const snapshot = telemetryStore.get().snapshot;
    if (!snapshot) return false;
    // A new direct-to course replaces the OBS course (inferred: the guide doesn't say).
    cdi.cancelObs();
    flightPlanStore.set((s) => activateDirectTo(s, target, snapshot.position));
    return true;
  },
  cancel: cancelDirectTo,
};

/** What a Direct-to Window needs from the FMS; `close` closes it on its own display. */
export function directToWindowDeps(close: () => void): DirectToWindowDeps {
  return {
    plan: () => flightPlanStore.get().waypoints,
    defaultWaypoint: () => {
      const { waypoints, activeIndex, directTo: active } = flightPlanStore.get();
      return active?.target ?? waypoints?.[activeIndex] ?? null;
    },
    activePlanIndex: () =>
      flightPlanStore.get().waypoints ? flightPlanStore.get().activeIndex : -1,
    directToActive: () => flightPlanStore.get().directTo !== null,
    activate: directTo.activate,
    cancel: directTo.cancel,
    search: searchWaypoints,
    close,
  };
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

/** The aircraft as the flight director sees it: indicated altitude, airspeed and attitude. */
export function aircraftState(): AircraftState | null {
  const snapshot = telemetryStore.get().snapshot;
  if (!snapshot) return null;
  return {
    altitude: indicatedAltitude(snapshot.altitude.altitude, airData.store.get().baroInHg),
    verticalSpeed: snapshot.altitude.verticalSpeed,
    airspeed: snapshot.airSpeed.indicated,
    trueAirspeed: snapshot.airSpeed.trueAirspeed,
    pitch: snapshot.attitude.pitch,
    roll: snapshot.attitude.roll,
    heading: snapshot.attitude.heading,
  };
}

/** The GPS course the CDI shows (the FMS leg, or the OBS course), or null without one. */
function gpsGuidance() {
  const snapshot = telemetryStore.get().snapshot;
  const leg = currentActiveLeg();
  if (!snapshot || !leg) return null;
  return courseGuidance(leg, cdi.store.get(), snapshot.position);
}

/**
 * The heading GPS mode flies: a track to the active waypoint, or in OBS mode one that joins and
 * holds the selected course through it, corrected for wind drift (`gpsSteeringHeading`).
 */
export function navHeading(): number | null {
  const leg = currentActiveLeg();
  const guidance = gpsGuidance();
  if (!leg || !guidance) return null;
  return gpsSteeringHeading(leg, guidance, cdi.store.get().obsActive, drift.get());
}

/** The Command Bars' attitude, or null with the flight director off or no telemetry. */
export function flightDirectorCue(): FlightDirectorCommand | null {
  const aircraft = aircraftState();
  return aircraft ? flightDirectorCommand(autopilot.store.get(), aircraft, navHeading()) : null;
}

function syncAutopilot() {
  if (!telemetryStore.get().snapshot) return;
  const commanded = commandedTargets(autopilot.store.get(), navHeading(), aircraftState());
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
  eis.update(snapshot);
  windData.update(snapshot);
  drift.update({
    heading: snapshot.attitude.heading,
    track: snapshot.groundTrack.track,
    groundSpeed: snapshot.groundTrack.groundSpeed,
    roll: snapshot.attitude.roll,
    timestamp: snapshot.timestamp,
  });
  flightControls.update(Date.now()); // hand-flying inputs move the held attitude

  const plan = flightPlanStore.get();
  // OBS mode suspends automatic waypoint sequencing.
  const next = cdi.store.get().obsActive
    ? plan.activeIndex
    : sequenceActiveWaypoint(plan, snapshot.position);
  // Moving on from an on-route direct-to's waypoint ends the direct-to; the plan continues.
  if (next !== plan.activeIndex) flightPlanStore.set({ activeIndex: next, directTo: null });

  // Past the final waypoint GPS keeps tracking the last leg's course: sequencing simply stops,
  // as in the Working Title NXi (LNavComputer suspends on the last leg).

  autopilot.update(); // ALTS/ALT and GPS captures, flashing annunciations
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
svt.store.subscribe(() => pfd.softkeys.refresh()); // Terrain softkey annunciator
cdi.store.subscribe(() => {
  pfd.softkeys.refresh(); // OBS softkey annunciator
  syncAutopilot();
});
flightPlanStore.subscribe(() => {
  // Without a waypoint OBS mode has nothing to fly to, and GPS mode reverts to ROL
  // (autopilot.update).
  const { waypoints, directTo } = flightPlanStore.get();
  if (!waypoints?.length && !directTo) cdi.cancelObs();
  autopilot.update();
  syncAutopilot();
});
onChannelReset(() => {
  windData.reset(); // a new provider or recording: recompute from scratch
  drift.reset();
  throttle.store.set({ pending: null });
  windControl.store.set({ pending: null });
  lastSent = null;
  syncAutopilot();
});
