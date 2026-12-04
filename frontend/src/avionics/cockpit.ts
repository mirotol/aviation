import { BezelEvent, DisplayId } from './core/bezel';
import { InputRouter } from './core/inputRouter';
import { createDisplaySettings } from './displaySettings';
import { createPfd } from './pfd/pfd';
import { createSvt } from './pfd/svt';
import { createReferences } from './pfd/references';
import { createPfdMap } from './pfd/pfdMap';
import { createMfd, currentPage } from './mfd/mfd';
import { createNearestVorPage } from './mfd/nearestVorPage';
import { createNearestAirportsPage } from './mfd/nearestAirportsPage';
import { createAirportInfoPage, isAirport } from './mfd/airportInfoPage';
import { createNearestAirportsData, fetchAirportDetails, fetchNearestAirports } from './navData';
import {
  AircraftState,
  AutopilotTargets,
  commandedTargets,
  createAutopilot,
  FlightDirectorCommand,
  flightDirectorCommand,
  glideslopeVerticalSpeed,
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
import {
  cdiIndication,
  courseGuidance,
  createCdi,
  createDriftFilter,
  gpsSteeringHeading,
  navIndexOf,
  NavSignal,
  navModeOf,
  radioSteeringHeading,
} from './cdi';
import { createNavRadios, NavRadiosState } from './navRadios';
import {
  createNavReceiver,
  fetchNearbyLocalizers,
  fetchNearbyNavaids,
  glideslopeGeometry,
  isLocalizer,
  Localizer,
  NavReceiverState,
} from './navReceiver';
import { bearingDeg } from './fms/geo';
import { fetchNearbyMarkers } from './markerBeacons';
import { createDme } from './dme';
import { createBearingPointers } from './bearingPointers';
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
export const navRadios = createNavRadios();
export const navReceiver = createNavReceiver({
  fetchNavaids: fetchNearbyNavaids,
  fetchLocalizers: fetchNearbyLocalizers,
  fetchMarkers: fetchNearbyMarkers,
});
export const dme = createDme(navRadios.store.get().radios[0].active);
export const cdi = createCdi({
  activeLeg: () => currentActiveLeg(),
  bearingToStation: (index) => {
    const station = navReceiver.store.get().received[index];
    const snapshot = telemetryStore.get().snapshot;
    return station && snapshot ? bearingDeg(snapshot.position, station) : null;
  },
});
export const svt = createSvt();
export const bearingPointers = createBearingPointers();
/** The Timer/References Window's timer, Vspeed bugs and minimums. */
export const references = createReferences();
export const pfdMap = createPfdMap();
/** Wind drift as GPS measures it, so GPS mode can hold a ground track. */
const drift = createDriftFilter();
export const pfd = createPfd(routers.PFD, {
  standardBaro: airData.setStandardBaro,
  toggleObs: cdi.toggleObs,
  cycleCdi: () => cycleCdiSource(),
  cycleBearing: bearingPointers.cycle,
  obsActive: () => cdi.store.get().obsActive,
  toggleSvtTerrain: svt.toggleTerrain,
  svtTerrainOn: () => svt.store.get().terrain,
  setMapLayout: pfdMap.setLayout,
  mapLayout: () => pfdMap.store.get().layout,
  cycleMapDetail: pfdMap.cycleDetail,
  mapDetail: () => pfdMap.store.get().detail,
  toggleDmeInfo: dme.toggleInfo,
  dmeInfoShown: () => dme.store.get().infoShown,
});
// The PFD map takes the PFD's RANGE knob while it is shown; its softkeys show its layout and
// declutter level.
routers.PFD.push(pfdMap.handle);
pfdMap.store.subscribe(() => pfd.softkeys.refresh());
dme.store.subscribe(() => pfd.softkeys.refresh());
export const eis = createEis();
export const windData = createWindData();
const livePosition = () => telemetryStore.get().snapshot?.position ?? null;

/** The airports the NRST pages list, refreshed as the aircraft moves. */
export const nearestAirportsData = createNearestAirportsData({
  fetch: (position) => fetchNearestAirports(position),
});
export const nearestAirportsPage = createNearestAirportsPage({
  airports: () => nearestAirportsData.store.get().airports,
  position: livePosition,
});
export const nearestVorPage = createNearestVorPage({
  stations: () => navReceiver.store.get().stations,
  position: livePosition,
  loadStandby: navRadios.setStandby,
});
export const airportInfoPage = createAirportInfoPage({
  search: searchWaypoints,
  fetchAirport: fetchAirportDetails,
  defaultAirport: () => defaultInfoAirport(),
});

export const mfd = createMfd(routers.MFD, {
  eisDisplay: () => eis.store.get().display,
  showEisDisplay: eis.showDisplay,
  resetFuel: eis.resetFuel,
  adjustFuelRemaining: eis.adjustFuelRemaining,
  setFuelRemaining: eis.setFuelRemaining,
  selectNearestAirport: nearestAirportsPage.selectAirportWindow,
  selectNearestRunway: nearestAirportsPage.selectRunwayWindow,
  selectNearestVor: nearestVorPage.selectVorWindow,
  selectNearestVorFrequency: nearestVorPage.selectFrequencyWindow,
});

/**
 * The Airport Information Page's default (Pilot's Guide 5.3): the active waypoint when it is an
 * airport, else the flight plan's destination airport, else the airport nearest the aircraft.
 */
async function defaultInfoAirport(): Promise<string | null> {
  const { waypoints, activeIndex, directTo: active } = flightPlanStore.get();
  const activeWaypoint = active?.target ?? waypoints?.[activeIndex];
  if (activeWaypoint && isAirport(activeWaypoint)) return activeWaypoint.ident;
  const destination = waypoints?.[waypoints.length - 1];
  if (destination && isAirport(destination)) return destination.ident;
  const position = livePosition();
  if (!position) return null;
  const [nearest] = await fetchNearestAirports(position, {
    limit: 1,
    surface: 'ANY',
    minRunwayFt: 0,
  });
  return nearest?.airport.ident ?? null;
}

// A page's cursor goes away when the page does; the Airport Information Page picks its default
// airport each time it is shown.
let shownMfdPage = currentPage(mfd.store.get()).id;
mfd.store.subscribe(() => {
  const pageId = currentPage(mfd.store.get()).id;
  if (pageId === shownMfdPage) return;
  shownMfdPage = pageId;
  nearestAirportsPage.cursorOff();
  nearestVorPage.cursorOff();
  airportInfoPage.cursorOff();
  if (pageId === 'WPT_AIRPORT') airportInfoPage.pageShown();
});
export const throttle = createThrottle({ telemetry: telemetryStore, send: sendCommand });
/** The simulator's wind setting, for the control bar. The avionics never read it. */
export const windControl = createWindControl({ telemetry: telemetryStore, send: sendCommand });

export const autopilot = createAutopilot({
  aircraft: () => aircraftState(),
  navDeviation: () => {
    const indication = currentCdi();
    if (indication.dots === null) return null;
    const loc = selectedLocalizer();
    return {
      mode: navModeOf(indication),
      dots: indication.dots,
      ...(loc && { localizer: { course: loc.courseTrue, hasGlideslope: loc.glideslope !== null } }),
    };
  },
  glideslope: () => currentGlideslope(),
});
export const flightControls = createFlightControls({ nudge: autopilot.nudgeManualAttitude });

// HDG/ALT/CRS/BARO knobs and AFCS keys work from either bezel. The CDI sits above air data so
// that pushing CRS/BARO syncs the course (STD baro is on PFD Opt).
for (const router of Object.values(routers)) {
  router.push(autopilot.handle);
  router.push(airData.handle);
  router.push(cdi.handle);
  router.push(navRadios.handle);
}

/**
 * CDI softkey: the next navigation source. A NAV source takes the NAV tuning box (4.3), and an
 * active NAV mode rolls the wings level (7.3).
 */
function cycleCdiSource() {
  cdi.cycleSource();
  const index = navIndexOf(cdi.store.get().source);
  if (index !== null) navRadios.selectForTuning(index);
  autopilot.navSourceChanged();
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

/** Each NAV radio's active frequency and the station it receives. */
export function navSignals(
  radios: NavRadiosState,
  receiver: NavReceiverState
): [NavSignal, NavSignal] {
  return [0, 1].map((i) => ({
    frequency: radios.radios[i].active,
    station: receiver.received[i],
  })) as [NavSignal, NavSignal];
}

/** What the CDI shows now, from the selected source. */
function currentCdi() {
  const snapshot = telemetryStore.get().snapshot;
  return cdiIndication(
    cdi.store.get(),
    currentActiveLeg(),
    snapshot?.position ?? null,
    navSignals(navRadios.store.get(), navReceiver.store.get())
  );
}

/** The localizer the CDI's NAV radio receives, or null (GPS, a VOR, or nothing received). */
function selectedLocalizer(): Localizer | null {
  const index = navIndexOf(cdi.store.get().source);
  const station = index === null ? null : navReceiver.store.get().received[index];
  return station && isLocalizer(station) ? station : null;
}

/**
 * The aircraft against the selected localizer's glide path, or null without one. Like the
 * Glideslope Indicator it uses the aircraft's altitude, not the altimeter's.
 */
function currentGlideslope() {
  const snapshot = telemetryStore.get().snapshot;
  const loc = selectedLocalizer();
  return snapshot && loc
    ? glideslopeGeometry(loc, snapshot.position, snapshot.altitude.altitude)
    : null;
}

/** The vertical speed GS mode flies, or null without a glideslope. */
function glideslopeVs(): number | null {
  const snapshot = telemetryStore.get().snapshot;
  const glideslope = currentGlideslope();
  return snapshot && glideslope
    ? glideslopeVerticalSpeed(glideslope, snapshot.groundTrack.groundSpeed)
    : null;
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
  if (cdi.store.get().source !== 'GPS') {
    const { course, crossTrack } = currentCdi();
    return course !== null && crossTrack !== null
      ? radioSteeringHeading(course, crossTrack, drift.get())
      : null;
  }
  const leg = currentActiveLeg();
  const guidance = gpsGuidance();
  if (!leg || !guidance) return null;
  return gpsSteeringHeading(leg, guidance, cdi.store.get().obsActive, drift.get());
}

/** The Command Bars' attitude, or null with the flight director off or no telemetry. */
export function flightDirectorCue(): FlightDirectorCommand | null {
  const aircraft = aircraftState();
  return aircraft
    ? flightDirectorCommand(autopilot.store.get(), aircraft, navHeading(), glideslopeVs())
    : null;
}

function syncAutopilot() {
  if (!telemetryStore.get().snapshot) return;
  const commanded = commandedTargets(
    autopilot.store.get(),
    navHeading(),
    aircraftState(),
    glideslopeVs()
  );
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
  references.update(
    indicatedAltitude(snapshot.altitude.altitude, airData.store.get().baroInHg),
    snapshot.airSpeed.indicated
  );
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
  const [nav1, nav2] = navRadios.store.get().radios;
  navReceiver.update(snapshot.position, snapshot.altitude.altitude, [nav1.active, nav2.active]);
  nearestAirportsData.update(snapshot.position);

  const plan = flightPlanStore.get();
  // OBS mode suspends automatic waypoint sequencing.
  const next = cdi.store.get().obsActive
    ? plan.activeIndex
    : sequenceActiveWaypoint(plan, snapshot.position);
  // Moving on from an on-route direct-to's waypoint ends the direct-to; the plan continues.
  if (next !== plan.activeIndex) flightPlanStore.set({ activeIndex: next, directTo: null });

  // Past the final waypoint GPS keeps tracking the last leg's course: sequencing simply stops,
  // as in the Working Title NXi (LNavComputer suspends on the last leg).

  autopilot.update(); // NAV, LOC, GS, ALTS and ALT captures, flashing annunciations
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
// Tuning a different VOR on the selected radio: VOR mode reverts to armed (7.3).
let lastActive = navRadios.store.get().radios.map((r) => r.active);
navRadios.store.subscribe(() => {
  const active = navRadios.store.get().radios.map((r) => r.active);
  const index = navIndexOf(cdi.store.get().source);
  if (index !== null && active[index] !== lastActive[index]) autopilot.navStationChanged();
  lastActive = active;
});
onChannelReset(() => {
  navReceiver.reset();
  nearestAirportsData.reset();
  windData.reset(); // a new provider or recording: recompute from scratch
  drift.reset();
  throttle.store.set({ pending: null });
  windControl.store.set({ pending: null });
  lastSent = null;
  syncAutopilot();
});
