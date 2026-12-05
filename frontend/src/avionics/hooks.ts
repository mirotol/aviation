import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DisplayId, KeyId } from './core/bezel';
import { InputHandler } from './core/inputRouter';
import { SoftkeyMenu } from './core/softkeys';
import { useStore } from './core/store';
import { DisplayBrightness } from './displaySettings';
import {
  audioPanel,
  bearingPointers,
  cdi,
  displaySettings,
  dme,
  mfd,
  navAudio,
  navRadios,
  navReceiver,
  navSignals,
  pfd,
  references,
  routers,
  softkeySystems,
} from './cockpit';
import { CdiIndication, cdiIndication } from './cdi';
import { GlideslopeIndication, glideslopeIndication } from './glideslope';
import { GlidepathIndication, glidepathIndication, GpsCdiScale, gpsCdiScale } from './gpsApproach';
import { BearingIndication, bearingIndication, BearingNavSignal } from './bearingPointers';
import { activeLegInfo, ActiveLegInfo, activeWaypoint, flightPlanStore } from './fms/flightPlan';
import { obsCourseLine, ObsCourseLine } from './fms/obsCourseLine';
import { useFlightData } from './telemetry';
import { TimerDirection, timerReading } from './pfd/references';
import { DmeIndication, dmeIndication, dmeStations } from './dme';
import { MarkerType } from './markerBeacons';
import { AudioPanelState } from './audioPanel';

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

/** The flight phase and GPS CDI scale (gpsApproach.ts), for the HSI's annunciation. */
export function useGpsCdiScale(): GpsCdiScale | null {
  const snapshot = useFlightData();
  const plan = useStore(flightPlanStore, (s) => s);
  return useMemo(
    () => (snapshot ? gpsCdiScale(plan, snapshot.position, snapshot.groundTrack.track) : null),
    [snapshot, plan]
  );
}

/** The GPS OBS course line through the active waypoint, or null outside OBS mode. */
export function useObsCourseLine(): ObsCourseLine | null {
  const obsActive = useStore(cdi.store, (s) => s.obsActive);
  const selectedCourse = useStore(cdi.store, (s) => s.selectedCourse);
  const waypoint = useStore(flightPlanStore, activeWaypoint);
  return useMemo(
    () => obsCourseLine({ obsActive, selectedCourse }, waypoint),
    [obsActive, selectedCourse, waypoint]
  );
}

/** What the HSI's CDI shows, from the source the CDI softkey selected. */
export function useCdiIndication(): CdiIndication {
  const snapshot = useFlightData();
  const leg = useActiveLeg();
  const scale = useGpsCdiScale();
  const cdiState = useStore(cdi.store, (s) => s);
  const radios = useStore(navRadios.store, (s) => s);
  const receiver = useStore(navReceiver.store, (s) => s);
  return useMemo(
    () =>
      cdiIndication(
        cdiState,
        leg,
        snapshot?.position ?? null,
        navSignals(radios, receiver),
        scale?.fullScaleNm
      ),
    [cdiState, leg, snapshot, radios, receiver, scale]
  );
}

/** What the Glidepath Indicator shows, or null while it isn't shown. */
export function useGlidepathIndication(): GlidepathIndication | null {
  const snapshot = useFlightData();
  const plan = useStore(flightPlanStore, (s) => s);
  const gpsSource = useStore(cdi.store, (s) => s.source === 'GPS');
  return useMemo(
    () =>
      glidepathIndication({
        plan,
        gpsSource,
        position: snapshot?.position ?? null,
        altitudeFt: snapshot?.altitude.altitude ?? 0,
      }),
    [plan, gpsSource, snapshot]
  );
}

/** What the Glideslope Indicator shows, or null while it isn't shown. */
export function useGlideslopeIndication(): GlideslopeIndication | null {
  const snapshot = useFlightData();
  const { source, navCourses } = useStore(cdi.store, (s) => s);
  const radios = useStore(navRadios.store, (s) => s);
  const receiver = useStore(navReceiver.store, (s) => s);
  return useMemo(
    () =>
      glideslopeIndication({
        source,
        navCourses,
        nav: navSignals(radios, receiver),
        position: snapshot?.position ?? null,
        altitudeFt: snapshot?.altitude.altitude ?? 0,
        headingDeg: snapshot?.attitude.heading ?? 0,
      }),
    [source, navCourses, radios, receiver, snapshot]
  );
}

/** The marker beacon received now, or null: for the annunciation left of the altimeter. */
export const useMarkerBeacon = (): MarkerType | null =>
  useStore(navReceiver.store, (s) => s.marker?.type ?? null);

/** What the DME Information Window shows, or null while it is off. */
export function useDmeIndication(): DmeIndication | null {
  const snapshot = useFlightData();
  const state = useStore(dme.store, (s) => s);
  const radios = useStore(navRadios.store, (s) => s.radios);
  const navaids = useStore(navReceiver.store, (s) => s.navaids);
  const localizers = useStore(navReceiver.store, (s) => s.localizers);
  const stations = useMemo(() => dmeStations(navaids, localizers), [navaids, localizers]);
  return useMemo(
    () =>
      state.infoShown
        ? dmeIndication(
            state,
            [radios[0].active, radios[1].active],
            stations,
            snapshot?.position ?? null,
            snapshot?.altitude.altitude ?? 0
          )
        : null,
    [state, radios, stations, snapshot]
  );
}

/** What the two bearing pointers (BRG1, BRG2) and their information windows show. */
export function useBearingIndications(): readonly [
  BearingIndication | null,
  BearingIndication | null,
] {
  const snapshot = useFlightData();
  const leg = useActiveLeg();
  const sources = useStore(bearingPointers.store, (s) => s.sources);
  const radios = useStore(navRadios.store, (s) => s.radios);
  const received = useStore(navReceiver.store, (s) => s.received);
  return useMemo(() => {
    const nav = [0, 1].map((i) => ({ frequency: radios[i].active, station: received[i] })) as [
      BearingNavSignal,
      BearingNavSignal,
    ];
    const position = snapshot?.position ?? null;
    return [
      bearingIndication(sources[0], position, leg, nav),
      bearingIndication(sources[1], position, leg, nav),
    ] as const;
  }, [sources, snapshot, leg, radios, received]);
}

/** The generic timer's reading, re-read a few times a second while it runs. */
export function useTimerReading(): { seconds: number; direction: TimerDirection } {
  const timer = useStore(references.store, (s) => s.timer);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (timer.startedAt === null) return undefined;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [timer.startedAt]);
  // Just started: no tick yet, so nothing has elapsed.
  return timerReading(timer, Math.max(now, timer.startedAt ?? 0));
}

/** The audio panel's selections, for its annunciators and the COM Frequency Box. */
export const useAudioPanel = (): AudioPanelState => useStore(audioPanel.store, (s) => s);

/** Whether the simulator plays the marker tones and idents. */
export const useNavAudioEnabled = (): boolean => useStore(navAudio.store, (s) => s.enabled);
