import { MarkerBeacon, markerRadiusNm, receivedMarker } from '../markerBeacons';
import {
  createDme,
  dmeDistanceNm,
  dmeIndication,
  dmeStations,
  formatDmeDistance,
  pairedFrequency,
  receivedDme,
} from '../dme';
import { createDmeWindow } from '../pfd/dmeWindow';
import { createNavReceiver, Localizer } from '../navReceiver';
import { BezelEvent } from '../core/bezel';
import { InputRouter } from '../core/inputRouter';
import { createPfd } from '../pfd/pfd';
import { LatLon } from '../fms/geo';
import { NavPoint } from '../../providers/WebSocketContext';

const FT_PER_NM = 6076.12;

/** A point `nm` from 60N 25E on a bearing. */
const from = (bearing: number, nm: number): LatLon => {
  const rad = (bearing * Math.PI) / 180;
  return {
    latitude: 60 + (nm * Math.cos(rad)) / 60,
    longitude: 25 + (nm * Math.sin(rad)) / (60 * Math.cos((60 * Math.PI) / 180)),
  };
};

const marker = (type: MarkerBeacon['type'], at: LatLon): MarkerBeacon => ({
  type,
  airport: 'TEST',
  runway: '09',
  ...at,
  elevationFt: 100,
  courseTrue: 90,
});

describe('Marker beacons', () => {
  const OM = marker('OM', from(270, 4));
  const MM = marker('MM', from(270, 0.5));

  it('receives a marker in a cone above it, wider for the middle and inner markers', () => {
    // 1,300 ft above the outer marker: about 330 m each way, as ICAO's 600 m coverage.
    expect(markerRadiusNm('OM', 1300) * 1852).toBeGreaterThan(250);
    expect(markerRadiusNm('OM', 1300) * 1852).toBeLessThan(400);
    // 200 ft above the middle marker: about 130 m each way (300 m coverage).
    expect(markerRadiusNm('MM', 200) * 1852).toBeGreaterThan(100);
    expect(markerRadiusNm('MM', 200) * 1852).toBeLessThan(200);
    expect(markerRadiusNm('IM', 0)).toBe(0);
  });

  it('picks up the marker overhead and nothing between markers', () => {
    expect(receivedMarker([OM, MM], from(270, 4), 1400)).toBe(OM);
    expect(receivedMarker([OM, MM], from(270, 4.1), 1400)).toBe(OM); // 185 m short of it
    expect(receivedMarker([OM, MM], from(270, 2), 800)).toBeNull();
    expect(receivedMarker([OM, MM], from(270, 0.5), 300)).toBe(MM);
  });

  it('receives nothing at or below the marker', () => {
    expect(receivedMarker([OM], from(270, 4), 100)).toBeNull();
    expect(receivedMarker([OM], from(270, 4), 50)).toBeNull();
  });
});

const vorDme = {
  ident: 'HEL',
  type: 'VOR-DME',
  latitude: 60,
  longitude: 25,
  elevation: 100,
  frequencyKhz: 114_200,
  dmeFrequencyKhz: 114_200,
} as NavPoint;
const ndbDme = {
  ident: 'APART',
  type: 'NDB-DME',
  ...from(0, 30),
  elevation: 100,
  frequencyKhz: 400,
  dmeFrequencyKhz: 116_100,
  dmeLatitude: from(0, 31).latitude,
  dmeLongitude: 25,
  dmeElevation: 500,
} as NavPoint;
const ndb = { ident: 'N', type: 'NDB', latitude: 60, longitude: 25, frequencyKhz: 350 } as NavPoint;
const ils: Localizer = {
  airport: 'TEST',
  runway: '09',
  ident: 'ITS',
  name: 'ILS-cat-I',
  frequencyKhz: 110_300,
  ...from(90, 1),
  elevationFt: 100,
  courseTrue: 90,
  courseWidthDeg: 4,
  glideslope: null,
  dme: { ...from(270, 0.5), elevationFt: 100, biasNm: 0.3 },
};

describe('DME', () => {
  const stations = dmeStations([vorDme, ndbDme, ndb], [ils]);

  it('finds the DMEs among navaids and ILSs, at their own antenna where it stands apart', () => {
    expect(stations.map((s) => [s.ident, s.frequencyKhz])).toEqual([
      ['HEL', 114_200],
      ['APART', 116_100],
      ['ITS', 110_300],
    ]);
    expect(stations[1].latitude).toBeCloseTo(from(0, 31).latitude, 6);
    expect(stations[1].elevationFt).toBe(500);
    expect(stations[2].biasNm).toBe(0.3);
  });

  it('reads the slant range less the bias, never below zero', () => {
    const hel = stations[0];
    expect(dmeDistanceNm(hel, from(90, 10), 100)).toBeCloseTo(10, 1);
    // Straight above at 6,076 ft: one mile of slant range.
    expect(dmeDistanceNm(hel, hel, 100 + FT_PER_NM)).toBeCloseTo(1, 3);
    expect(dmeDistanceNm(stations[2], from(270, 0.5), 100)).toBe(0);
  });

  it('receives only the paired frequency, within line of sight', () => {
    expect(receivedDme(stations, 114_200, from(90, 20), 3000)?.ident).toBe('HEL');
    expect(receivedDme(stations, 114_250, from(90, 20), 3000)).toBeNull();
    expect(receivedDme(stations, 114_200, from(90, 100), 1000)).toBeNull(); // below the horizon
  });

  it('pairs with NAV1, NAV2 or the held frequency, keeping the last one on HOLD', () => {
    const dme = createDme(114_200);
    const nav: [number, number] = [114_200, 110_300];
    expect(pairedFrequency(dme.store.get(), nav)).toBe(114_200);
    dme.select('NAV2', nav);
    expect(pairedFrequency(dme.store.get(), nav)).toBe(110_300);
    dme.select('HOLD', nav);
    // Retuning NAV2 no longer moves the DME.
    expect(pairedFrequency(dme.store.get(), [114_200, 108_000])).toBe(110_300);
  });

  it('shows the mode, frequency and distance, with dashes without a signal', () => {
    const dme = createDme(114_200);
    const shown = dmeIndication(dme.store.get(), [114_200, 0], stations, from(90, 12), 2000);
    expect(shown.mode).toBe('NAV1');
    expect(shown.frequencyKhz).toBe(114_200);
    expect(shown.distance).toBeCloseTo(12, 0);
    expect(dmeIndication(dme.store.get(), [114_200, 0], stations, null, 0).distance).toBeNull();
    expect(formatDmeDistance(null)).toBe('-.--');
    expect(formatDmeDistance(12.34)).toBe('12.3');
    expect(formatDmeDistance(123.4)).toBe('123');
  });
});

describe('DME Tuning Window', () => {
  const fmsTurn = (ring: 'inner' | 'outer', dir: 'inc' | 'dec' = 'inc'): BezelEvent => ({
    type: 'knobTurn',
    display: 'PFD',
    knob: 'FMS',
    ring,
    dir,
  });
  const key = (k: 'ENT' | 'CLR'): BezelEvent => ({ type: 'key', display: 'PFD', key: k });
  const push: BezelEvent = { type: 'knobPush', display: 'PFD', knob: 'FMS' };

  const setup = () => {
    const dme = createDme(114_200);
    const close = jest.fn();
    const win = createDmeWindow({ dme, navActive: () => [114_200, 110_300], close });
    return { dme, close, win };
  };

  it('selects a mode with the small FMS knob and completes it with ENT', () => {
    const { dme, win } = setup();
    expect(win.store.get().cursor).toBe(true);
    win.handle(fmsTurn('inner'));
    expect(win.shownMode()).toBe('NAV2');
    expect(dme.store.get().mode).toBe('NAV1'); // not until ENT
    win.handle(fmsTurn('inner'));
    win.handle(fmsTurn('inner')); // stops at the last entry
    expect(win.shownMode()).toBe('HOLD');
    win.handle(key('ENT'));
    expect(dme.store.get().mode).toBe('HOLD');
    expect(dme.store.get().heldKhz).toBe(114_200);
    expect(win.store.get().pending).toBeNull();
  });

  it('cancels a selection with CLR or the FMS push, and closes on CLR otherwise', () => {
    const { dme, close, win } = setup();
    win.handle(fmsTurn('inner'));
    win.handle(key('CLR'));
    expect(win.shownMode()).toBe('NAV1');
    expect(close).not.toHaveBeenCalled();

    win.handle(fmsTurn('inner'));
    win.handle(push); // cancels and turns the cursor off
    expect(win.store.get()).toEqual({ cursor: false, pending: null });
    expect(win.handle(fmsTurn('inner'))).toBe(false); // passes through without a cursor
    expect(dme.store.get().mode).toBe('NAV1');

    win.handle(key('CLR'));
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('opens from the ADF/DME softkey (slot 6), which closes it again', () => {
    const router = new InputRouter();
    const pfd = createPfd(router);
    router.dispatch({ type: 'softkey', display: 'PFD', index: 6 });
    expect(pfd.store.get().menu).toBe('DME');
    router.dispatch({ type: 'softkey', display: 'PFD', index: 6 });
    expect(pfd.store.get().menu).toBeNull();
  });

  it('PFD Opt > DME (slot 3) toggles the information window and lights its annunciator', () => {
    const router = new InputRouter();
    const dme = createDme(114_200);
    const pfd = createPfd(router, {
      toggleDmeInfo: dme.toggleInfo,
      dmeInfoShown: () => dme.store.get().infoShown,
    });
    dme.store.subscribe(() => pfd.softkeys.refresh());
    router.dispatch({ type: 'softkey', display: 'PFD', index: 3 }); // PFD Opt
    const dmeKey = () => pfd.softkeys.store.get().visible[3];
    expect(dmeKey()?.label).toBe('DME');
    expect(dmeKey()?.on).toBeFalsy();
    router.dispatch({ type: 'softkey', display: 'PFD', index: 3 });
    expect(dme.store.get().infoShown).toBe(true);
    expect(dmeKey()?.on).toBe(true);
    router.dispatch({ type: 'softkey', display: 'PFD', index: 3 });
    expect(dme.store.get().infoShown).toBe(false);
  });
});

describe('NAV receiver: markers and DME navaids', () => {
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

  it('fetches the markers with the navaids and follows the marker overhead', async () => {
    const OM = marker('OM', from(270, 4));
    const receiver = createNavReceiver({
      fetchNavaids: async () => [vorDme, ndb],
      fetchLocalizers: async () => [ils],
      fetchMarkers: async () => [OM],
    });
    receiver.update(from(270, 4), 1400, [114_200, 110_300]);
    await flush();
    expect(receiver.store.get().navaids).toEqual([vorDme, ndb]);
    expect(receiver.store.get().stations).toEqual([vorDme]);
    expect(receiver.store.get().marker).toBe(OM);

    receiver.update(from(270, 3), 1100, [114_200, 110_300]);
    expect(receiver.store.get().marker).toBeNull();
  });

  it('keeps the VORs when the marker lookup fails', async () => {
    const receiver = createNavReceiver({
      fetchNavaids: async () => [vorDme],
      fetchLocalizers: async () => [],
      fetchMarkers: async () => {
        throw new Error('down');
      },
    });
    receiver.update(from(90, 10), 3000, [114_200, 110_300]);
    await flush();
    expect(receiver.store.get().stations).toEqual([vorDme]);
    expect(receiver.store.get().markers).toEqual([]);
  });
});
