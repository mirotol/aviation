import { AudioPanelEvent, BezelEvent, DisplayId } from './core/bezel';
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
import { createFlightPlanCatalogPage } from './mfd/flightPlanCatalogPage';
import { createActiveFlightPlanPageMenu } from './mfd/activeFlightPlanPageMenu';
import { createFlightPlanEditor } from './fms/flightPlanEditor';
import { CatalogStorage, createFlightPlanCatalog } from './fms/flightPlanCatalog';
import { FLIGHT_PLAN_PRESETS } from './fms/flightPlanPresets';
import { createNearestAirportsData, fetchAirportDetails, fetchNearestAirports } from './navData';
import {
  AircraftState,
  AutopilotTargets,
  commandedTargets,
  createAutopilot,
  FlightDirectorCommand,
  flightDirectorCommand,
  glideslopeVerticalSpeed,
  glidepathVerticalSpeed,
  targetsDiffer,
} from './autopilot';
import {
  activateApproach,
  activateDirectTo,
  activateLeg,
  activateMissedApproach,
  activateVectorToFinal,
  activeApproachLeg,
  activeLegInfo,
  approachActive,
  cancelDirectTo,
  clearFlightPlan,
  editFlightPlan,
  flightPlanStore,
  insertFlightPlanWaypoint,
  loadApproach,
  routeOf,
  sequenceActiveWaypoint,
  suspendedAtMissedApproachPoint,
} from './fms/flightPlan';
import { createStore } from './core/store';
import { isLocalizerApproach, legIndexOf, LoadedApproach } from './fms/approach';
import {
  glidepathDeviation,
  gpsCdiScale,
  GpsCdiScale,
  ENROUTE_SCALE_NM,
  loadedGpsApproach,
} from './gpsApproach';
import { approachLocalizerRadio, locSwitchRadio } from './locSwitch';
import { NavPoint } from '../providers/WebSocketContext';
import { DirectToWindowDeps } from './fms/directToWindow';
import { ProceduresWindowDeps } from './fms/proceduresWindow';
import { ApproachLoadingDeps } from './fms/approachLoading';
import { fetchApproaches } from './fms/approach';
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
import { createComRadios } from './comRadios';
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
import { createDme, dmeStations, pairedFrequency, receivedDme } from './dme';
import { audibleNavAudio, createAudioPanel } from './audioPanel';
import { createNavAudio, toneSpecs } from './navAudio';
import { createBearingPointers } from './bearingPointers';
import { createEis } from './eis';
import { createThrottle } from './throttle';
import { createWindControl } from './windControl';
import { createFlightControls } from './flightControls';
import { createBrakes } from './brakes';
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
export const comRadios = createComRadios();
/** The GMA 1347 audio panel between the displays. */
export const audioPanel = createAudioPanel();
export const navReceiver = createNavReceiver({
  fetchNavaids: fetchNearbyNavaids,
  fetchLocalizers: fetchNearbyLocalizers,
  fetchMarkers: fetchNearbyMarkers,
  markerSensitivity: () => audioPanel.store.get().markerSensitivity,
});
// A muted marker tone comes back with the next marker (4.3).
navReceiver.store.subscribe(() => audioPanel.markerReceived(navReceiver.store.get().marker));
export const dme = createDme(navRadios.store.get().radios[0].active);
/** The marker tones and Morse idents the audio panel lets through; silent until switched on. */
export const navAudio = createNavAudio({ specs: () => currentToneSpecs() });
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
/**
 * Automatic sequencing suspended at the missed approach point (SUSP on the HSI and the softkey,
 * 2.1 "OBS Mode"), updated with each snapshot.
 */
export const sequencingStore = createStore({ suspendedAtMap: false });
export const pfd = createPfd(routers.PFD, {
  standardBaro: airData.setStandardBaro,
  toggleObs: cdi.toggleObs,
  cycleCdi: () => cycleCdiSource(),
  cycleBearing: bearingPointers.cycle,
  obsActive: () => cdi.store.get().obsActive,
  suspendedAtMap: () => sequencingStore.get().suspendedAtMap,
  resumeSequencing: () => procedures.activateMissedApproach(),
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

/** Browser storage for the flight plan catalog, where there is one. */
const browserStorage = (): CatalogStorage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

/**
 * The stored flight plans, kept across reloads. On first run they are the Simulator panel's
 * preset plans, so the Flight Plan Catalog isn't empty.
 */
export const flightPlanCatalog = createFlightPlanCatalog({
  storage: browserStorage(),
  seed: Object.values(FLIGHT_PLAN_PRESETS),
});

/**
 * Ground speed above which the aircraft counts as in flight for the catalog's 'Delete All'
 * (inferred: the guide doesn't say how the system decides).
 */
const IN_FLIGHT_GROUND_SPEED_KT = 30;

export const flightPlanCatalogPage = createFlightPlanCatalogPage({
  catalog: flightPlanCatalog,
  // Activating a stored plan erases the active flight plan and replaces it (Pilot's Guide 5.6).
  activate: (waypoints) => {
    clearFlightPlan();
    editFlightPlan(waypoints);
  },
  search: searchWaypoints,
  inFlight: () =>
    (telemetryStore.get().snapshot?.groundTrack.groundSpeed ?? 0) > IN_FLIGHT_GROUND_SPEED_KT,
});

/** The Active Flight Plan Page's cursor and waypoint entry. */
export const activeFlightPlanEditor = createFlightPlanEditor({
  getPlan: () => flightPlanStore.get().waypoints,
  editPlan: editFlightPlan,
  insertWaypoint: insertFlightPlanWaypoint,
  search: searchWaypoints,
  closePage: () => mfd.toggleFpl(),
});

/**
 * The Active Flight Plan Page's Page Menu (Activate Leg, Store Flight Plan, Delete Flight Plan)
 * and the ACT Leg softkey's window.
 */
export const activeFlightPlanPageMenu = createActiveFlightPlanPageMenu({
  catalog: flightPlanCatalog,
  flightPlan: () => flightPlanStore.get(),
  selectedPlanIndex: activeFlightPlanEditor.selectedPlanIndex,
  activateLeg: (index) => flightPlanStore.set((s) => activateLeg(s, index)),
  clearPlan: clearFlightPlan,
});

export const mfd = createMfd(
  routers.MFD,
  {
    eisDisplay: () => eis.store.get().display,
    showEisDisplay: eis.showDisplay,
    resetFuel: eis.resetFuel,
    adjustFuelRemaining: eis.adjustFuelRemaining,
    setFuelRemaining: eis.setFuelRemaining,
    selectNearestAirport: nearestAirportsPage.selectAirportWindow,
    selectNearestRunway: nearestAirportsPage.selectRunwayWindow,
    selectNearestVor: nearestVorPage.selectVorWindow,
    selectNearestVorFrequency: nearestVorPage.selectFrequencyWindow,
    newFlightPlan: flightPlanCatalogPage.newPlan,
    activateStoredFlightPlan: flightPlanCatalogPage.askActivate,
    invertStoredFlightPlan: flightPlanCatalogPage.askInvert,
    editStoredFlightPlan: flightPlanCatalogPage.edit,
    copyStoredFlightPlan: flightPlanCatalogPage.askCopy,
    deleteStoredFlightPlan: flightPlanCatalogPage.askDelete,
    activateLeg: activeFlightPlanPageMenu.askActivateLeg,
  },
  {
    menuFor: (page) =>
      page.id === 'FPL_CATALOG' && flightPlanCatalogPage.store.get().editing
        ? 'storedFlightPlan'
        : page.menu,
  }
);
// The catalog's softkeys change to the Stored Flight Plan Page's while a plan is open.
let catalogEditing = flightPlanCatalogPage.store.get().editing;
flightPlanCatalogPage.store.subscribe(() => {
  const { editing } = flightPlanCatalogPage.store.get();
  if (editing === catalogEditing) return;
  catalogEditing = editing;
  mfd.softkeys.reset();
});

/**
 * The Airport Information Page's default (Pilot's Guide 5.3): the active waypoint when it is an
 * airport, else the flight plan's destination airport, else the airport nearest the aircraft.
 */
async function defaultInfoAirport(): Promise<string | null> {
  const plan = flightPlanStore.get();
  const { waypoints, directTo: active } = plan;
  const activeWaypoint = active?.target ?? routeOf(plan)[plan.activeIndex];
  if (activeWaypoint && isAirport(activeWaypoint)) return activeWaypoint.ident;
  if (plan.approach) return plan.approach.procedure.airport;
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
  flightPlanCatalogPage.pageHidden();
  activeFlightPlanEditor.reset();
  activeFlightPlanPageMenu.close();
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
  approachLocalizer: () => {
    const found = approachLocalizerRadio(
      flightPlanStore.get().approach,
      navSignals(navRadios.store.get(), navReceiver.store.get())
    );
    return found
      ? { course: found.localizer.courseTrue, hasGlideslope: found.localizer.glideslope !== null }
      : null;
  },
  gpsApproach: () => loadedGpsApproach(flightPlanStore.get()),
  glidepath: () => currentGlidepath(),
});
export const flightControls = createFlightControls({ nudge: autopilot.nudgeManualAttitude });
export const brakes = createBrakes({ send: sendCommand });

/**
 * The simulator restarted at a chosen start position (the Simulator panel's Scenario tab): a new
 * aircraft, so the autopilot goes back to its power-up state.
 */
export function newFlight() {
  autopilot.reset();
}

// HDG/ALT/CRS/BARO, NAV and COM knobs and AFCS keys work from either bezel. The CDI sits above air data so
// that pushing CRS/BARO syncs the course (STD baro is on PFD Opt).
for (const router of Object.values(routers)) {
  router.push(autopilot.handle);
  router.push(airData.handle);
  router.push(cdi.handle);
  router.push(navRadios.handle);
  router.push(comRadios.handle);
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

/**
 * The GA switch above the throttle (7.1 "AFCS Controls", Table 7-1): on the ground Takeoff on the
 * flight director; in the air Go Around, the autopilot disengaged. A go-around with an approach in
 * the flight plan also activates the missed approach, when the selected navigation source is GPS,
 * or a NAV radio with a valid frequency tuned. Inferred: valid means the radio receives a station,
 * and the approach must be active, as for Activate Missed Approach on the PROC key.
 */
export function pressGaSwitch() {
  if (autopilot.pressGaSwitch() === 'TO') return;
  const index = navIndexOf(cdi.store.get().source);
  const validSource = index === null || navReceiver.store.get().received[index] !== null;
  if (validSource) procedures.activateMissedApproach();
}

export const softkeySystems = { PFD: pfd.softkeys, MFD: mfd.softkeys } as const;

/** Entry point for every bezel knob, key and softkey, and the audio panel's keys. */
export function dispatchBezelEvent(event: BezelEvent | AudioPanelEvent) {
  if (event.type === 'audioKey') audioPanel.handle(event);
  else routers[event.display].dispatch(event);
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
    plan: () => {
      const route = routeOf(flightPlanStore.get());
      return route.length ? route : null;
    },
    defaultWaypoint: () => {
      const plan = flightPlanStore.get();
      return plan.directTo?.target ?? routeOf(plan)[plan.activeIndex] ?? null;
    },
    activePlanIndex: () =>
      routeOf(flightPlanStore.get()).length ? flightPlanStore.get().activeIndex : -1,
    directToActive: () => flightPlanStore.get().directTo !== null,
    activate: directTo.activate,
    cancel: directTo.cancel,
    search: searchWaypoints,
    close,
  };
}

// --- Approaches: PROC options, auto-tuning, and the GPS→LOC switch ---------------------------

/** The approach the GPS→LOC switch has already happened for (it switches once per activation). */
let locSwitchDoneFor: LoadedApproach | null = null;

/**
 * Auto-tunes the approach frequency on loading or activation (4.3; see navRadios.ts). A GPS
 * approach has no frequency to tune.
 */
function autoTuneApproach(approach: LoadedApproach | null) {
  const frequency = approach?.procedure.frequencyKhz ?? null;
  if (frequency === null) return;
  navRadios.autoTuneApproach(frequency, navIndexOf(cdi.store.get().source));
}

/** The actions of the PROC key's window and the Approach Loading page (5.8). */
export const procedures = {
  /** Loads an approach without navigating it. */
  load(approach: LoadedApproach) {
    loadApproach(approach);
    autoTuneApproach(approach);
  },
  /** Activates the loaded approach, or loads and activates `approach`. */
  activate(approach?: LoadedApproach) {
    if (approach) loadApproach(approach);
    const snapshot = telemetryStore.get().snapshot;
    if (!snapshot || !flightPlanStore.get().approach) return;
    cdi.cancelObs();
    locSwitchDoneFor = null;
    flightPlanStore.set((s) => activateApproach(s, snapshot.position));
    autoTuneApproach(flightPlanStore.get().approach);
  },
  /**
   * Vector-to-Final: the final approach course becomes the active leg and the CDI switches to LOC
   * with no more GPS steering (2.1). An active Approach Mode reverts to ROL (7.3), and so does GPS
   * mode, having nothing left to steer by (inferred).
   */
  activateVectorToFinal() {
    const { approach } = flightPlanStore.get();
    if (!approach) return;
    cdi.cancelObs();
    flightPlanStore.set(activateVectorToFinal);
    autoTuneApproach(approach);
    // On a GPS approach GPS steering goes on along the final course; only Approach Mode reverts.
    const ap = autopilot.store.get();
    const localizerFinal = isLocalizerApproach(approach.procedure);
    if (ap.approach || (ap.lateralMode === 'GPS' && localizerFinal)) autopilot.revertToRollHold();
    if (!localizerFinal) return;
    const signals = navSignals(navRadios.store.get(), navReceiver.store.get());
    const tuned = ([0, 1] as const).find(
      (i) => signals[i].frequency === approach.procedure.frequencyKhz
    );
    if (tuned !== undefined) {
      const received = approachLocalizerRadio(approach, signals);
      const course =
        received?.index === tuned
          ? received.localizer.courseTrue
          : cdi.store.get().navCourses[tuned];
      cdi.switchToLocalizer(tuned, course);
      navRadios.selectForTuning(tuned);
    }
    locSwitchDoneFor = approach;
  },
  /**
   * Activate Missed Approach (PROC, the SUSP softkey or the GA switch): sequences to the missed
   * approach (5.8). Inferred: OBS mode ends, as with the other activations.
   */
  activateMissedApproach() {
    if (!approachActive(flightPlanStore.get())) return;
    cdi.cancelObs();
    flightPlanStore.set(activateMissedApproach);
  },
  approachLoaded: () => flightPlanStore.get().approach !== null,
  approachActive: () => approachActive(flightPlanStore.get()),
  vectorToFinalAvailable: () => {
    const { approach } = flightPlanStore.get();
    return approach !== null && legIndexOf(approach, 'FAF') > 0;
  },
  /** The Approach Loading default: the plan's approach airport, else its destination airport. */
  defaultAirport(): string | null {
    const { approach, waypoints } = flightPlanStore.get();
    if (approach) return approach.procedure.airport;
    const destination = waypoints && waypoints.length >= 2 ? waypoints[waypoints.length - 1] : null;
    return destination && isAirport(destination) ? destination.ident : null;
  },
};

/** What the PROC key's Procedures Window needs on a display (5.8, Fig. 5-76). */
export function proceduresWindowDeps(display: DisplayId): ProceduresWindowDeps {
  const common = {
    approachLoaded: procedures.approachLoaded,
    approachActive: procedures.approachActive,
    vectorToFinalAvailable: procedures.vectorToFinalAvailable,
    activateVectorToFinal: procedures.activateVectorToFinal,
    activateApproach: () => procedures.activate(),
    activateMissedApproach: procedures.activateMissedApproach,
  };
  if (display === 'PFD') {
    return {
      ...common,
      selectApproach: () => pfd.toggleMenu('PROC_APP'),
      close: pfd.closeMenu,
    };
  }
  return {
    ...common,
    selectApproach: () => mfd.openProcedurePage('PROC_APP'),
    selectArrival: () => mfd.openProcedurePage('PROC_ARR'),
    selectDeparture: () => mfd.openProcedurePage('PROC_DEP'),
    close: mfd.closeWindow,
  };
}

/**
 * What approach loading needs on a display. Once loaded the MFD shows the Active Flight Plan
 * with the approach in it (Fig. 5-77); the PFD's window closes.
 */
export function approachLoadingDeps(display: DisplayId): ApproachLoadingDeps {
  const done = display === 'PFD' ? pfd.closeMenu : mfd.showActiveFlightPlan;
  return {
    defaultAirport: procedures.defaultAirport,
    search: searchWaypoints,
    fetchApproaches,
    load: (approach) => {
      procedures.load(approach);
      done();
    },
    activate: (approach) => {
      procedures.activate(approach);
      done();
    },
    close: display === 'PFD' ? pfd.closeMenu : mfd.closeProc,
  };
}

/** The CDI changes from GPS to LOC by itself on the final approach (locSwitch.ts). */
function checkLocSwitch() {
  const snapshot = telemetryStore.get().snapshot;
  const plan = flightPlanStore.get();
  if (!snapshot || !plan.approach || locSwitchDoneFor === plan.approach) return;
  const leg = currentActiveLeg();
  if (!leg) return;
  const nav = navSignals(navRadios.store.get(), navReceiver.store.get());
  const index = locSwitchRadio({
    source: cdi.store.get().source,
    approach: plan.approach,
    activeLeg: activeApproachLeg(plan),
    distanceNm: leg.distance,
    bearing: leg.bearing,
    track: snapshot.groundTrack.track,
    gpsDots: currentCdi().dots,
    nav,
  });
  const localizer = approachLocalizerRadio(plan.approach, nav);
  if (index === null || !localizer) return;
  locSwitchDoneFor = plan.approach;
  cdi.switchToLocalizer(index, localizer.localizer.courseTrue);
  navRadios.selectForTuning(index);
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
    onGround: snapshot.onGround ?? false,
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

/** The tones the pilot should hear now, from what the receivers pick up and the audio panel. */
function currentToneSpecs() {
  const snapshot = telemetryStore.get().snapshot;
  const { radios } = navRadios.store.get();
  const receiver = navReceiver.store.get();
  const active = [radios[0].active, radios[1].active] as const;
  const dmeStation = snapshot
    ? receivedDme(
        dmeStations(receiver.navaids, receiver.localizers),
        pairedFrequency(dme.store.get(), active),
        snapshot.position,
        snapshot.altitude.altitude
      )
    : null;
  const audible = audibleNavAudio(audioPanel.store.get(), {
    marker: receiver.marker?.type ?? null,
    nav: [receiver.received[0]?.ident ?? null, receiver.received[1]?.ident ?? null],
    navId: [radios[0].idOn, radios[1].idOn],
    dme: dmeStation?.ident ?? null,
  });
  return toneSpecs(audible, [radios[0].volume, radios[1].volume]);
}

/** The flight phase and GPS CDI scale now (gpsApproach.ts). */
function currentGpsScale(): GpsCdiScale {
  const snapshot = telemetryStore.get().snapshot;
  return snapshot
    ? gpsCdiScale(flightPlanStore.get(), snapshot.position, snapshot.groundTrack.track)
    : { phase: 'ENR', fullScaleNm: ENROUTE_SCALE_NM };
}

/** What the CDI shows now, from the selected source. */
function currentCdi() {
  const snapshot = telemetryStore.get().snapshot;
  return cdiIndication(
    cdi.store.get(),
    currentActiveLeg(),
    snapshot?.position ?? null,
    navSignals(navRadios.store.get(), navReceiver.store.get()),
    currentGpsScale().fullScaleNm
  );
}

/** The aircraft against the GPS approach's glidepath, for GP mode, or null while invalid. */
function currentGlidepath() {
  const snapshot = telemetryStore.get().snapshot;
  if (!snapshot) return null;
  const { source, obsActive } = cdi.store.get();
  return glidepathDeviation({
    plan: flightPlanStore.get(),
    gpsSource: source === 'GPS',
    position: snapshot.position,
    altitudeFt: snapshot.altitude.altitude,
    cdiDots: currentCdi().dots,
    // OBS, or crossing the MAP, suspends sequencing
    suspended: obsActive || sequencingStore.get().suspendedAtMap,
  });
}

/** The vertical speed the active GS or GP mode flies, or null outside them or without a path. */
function approachVs(): number | null {
  const snapshot = telemetryStore.get().snapshot;
  if (!snapshot) return null;
  switch (autopilot.store.get().verticalMode) {
    case 'GS':
      return glideslopeVs();
    case 'GP': {
      const glidepath = currentGlidepath();
      return glidepath ? glidepathVerticalSpeed(glidepath, snapshot.groundTrack.groundSpeed) : null;
    }
    default:
      return null;
  }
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
 * holds the selected course through it, corrected for wind drift (`gpsSteeringHeading`). On a
 * GPS approach's legs it joins and holds each leg's course, as the narrow approach CDI needs
 * (inferred: GPS Approach Mode "acquires and tracks" the course, 7.3). After the automatic
 * GPS→LOC switch GPS mode goes on steering until LOC captures (2.1).
 */
export function navHeading(): number | null {
  const gpsSteering = autopilot.store.get().lateralMode === 'GPS';
  if (cdi.store.get().source !== 'GPS' && !gpsSteering) {
    const { course, crossTrack } = currentCdi();
    return course !== null && crossTrack !== null
      ? radioSteeringHeading(course, crossTrack, drift.get())
      : null;
  }
  const leg = currentActiveLeg();
  const guidance = gpsGuidance();
  if (!leg || !guidance) return null;
  const plan = flightPlanStore.get();
  const onGpsApproach = activeApproachLeg(plan) !== null && loadedGpsApproach(plan) !== null;
  return gpsSteeringHeading(leg, guidance, cdi.store.get().obsActive || onGpsApproach, drift.get());
}

/** The Command Bars' attitude, or null with the flight director off or no telemetry. */
export function flightDirectorCue(): FlightDirectorCommand | null {
  const aircraft = aircraftState();
  return aircraft
    ? flightDirectorCommand(autopilot.store.get(), aircraft, navHeading(), approachVs())
    : null;
}

function syncAutopilot() {
  if (!telemetryStore.get().snapshot) return;
  const commanded = commandedTargets(
    autopilot.store.get(),
    navHeading(),
    aircraftState(),
    approachVs()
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
  if (next !== plan.activeIndex) {
    const crossedFaf = activeApproachLeg(plan)?.role === 'FAF';
    flightPlanStore.set({ activeIndex: next, directTo: null });
    // GPS steering after the GPS→LOC switch lasts up to the FAF (2.1, 7.3).
    if (
      crossedFaf &&
      cdi.store.get().source !== 'GPS' &&
      autopilot.store.get().lateralMode === 'GPS'
    ) {
      autopilot.revertToRollHold();
    }
  }
  checkLocSwitch();
  const suspendedAtMap =
    !cdi.store.get().obsActive &&
    suspendedAtMissedApproachPoint(flightPlanStore.get(), snapshot.position);
  if (suspendedAtMap !== sequencingStore.get().suspendedAtMap) {
    sequencingStore.set({ suspendedAtMap });
  }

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
sequencingStore.subscribe(() => pfd.softkeys.refresh()); // OBS ↔ SUSP softkey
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
  autopilot.resetManualAttitude();
  brakes.reset();
  navReceiver.reset();
  nearestAirportsData.reset();
  windData.reset(); // a new provider or recording: recompute from scratch
  drift.reset();
  throttle.store.set({ pending: null });
  windControl.store.set({ pending: null });
  lastSent = null;
  syncAutopilot();
});
