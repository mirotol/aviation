import {
  createNavReceiver,
  lineOfSightNm,
  receivedStation,
  NavStation,
  REFETCH_DISTANCE_NM,
  vorGuidance,
} from '../navReceiver';
import { cdiIndication, CdiState, createCdi, navModeOf, NavSignal } from '../cdi';
import { NavPoint } from '../../providers/WebSocketContext';
import { LatLon } from '../fms/geo';

const vor = (ident: string, latitude: number, longitude: number, frequencyKhz: number) =>
  ({ ident, type: 'VOR-DME', latitude, longitude, elevation: 100, frequencyKhz }) as NavPoint;

const STATION = vor('HEL', 60, 25, 114_200);
const FAR_TWIN = vor('FAR', 62, 25, 114_200); // 120 NM north, same frequency
const NDB = { ...vor('NDB', 60, 25.1, 114_200), type: 'NDB' };

/** A position `nm` nautical miles from STATION on a bearing (flat-earth, fine for tests). */
const from = (bearing: number, nm: number): LatLon => {
  const rad = (bearing * Math.PI) / 180;
  return {
    latitude: 60 + (nm * Math.cos(rad)) / 60,
    longitude: 25 + (nm * Math.sin(rad)) / (60 * Math.cos((60 * Math.PI) / 180)),
  };
};

describe('VOR reception', () => {
  it('receives within radio line of sight', () => {
    expect(lineOfSightNm(10_000, 0)).toBeCloseTo(123, 0);
    expect(receivedStation([STATION], 114_200, from(90, 40), 3000)).toBe(STATION);
    expect(receivedStation([STATION], 114_200, from(90, 100), 3000)).toBeNull();
  });

  it('needs the station frequency, and only VORs count', () => {
    expect(receivedStation([STATION], 114_250, from(90, 10), 3000)).toBeNull();
    expect(receivedStation([NDB], 114_200, from(90, 10), 3000)).toBeNull();
  });

  it('picks the nearest of two stations on one frequency', () => {
    const near = from(0, 100); // closer to FAR
    expect(receivedStation([STATION, FAR_TWIN], 114_200, near, 9000)).toBe(FAR_TWIN);
  });
});

describe('VOR deviation', () => {
  it('shows FROM on the radial being flown out, and right of course as positive', () => {
    // On the 095 radial, course 090 outbound: 5° right of course, one dot.
    const g = vorGuidance(STATION, from(95, 20), 90);
    expect(g.toFrom).toBe('FROM');
    expect(g.angleOff).toBeCloseTo(5, 0);
    expect(g.dots).toBeCloseTo(1, 0);
    expect(g.crossTrack).toBeGreaterThan(1.5);
  });

  it('shows TO when inbound, with the sides as the pilot sees them', () => {
    // West of the station, flying course 090 inbound. North of the line is left of course.
    const north = vorGuidance(STATION, from(275, 20), 90);
    expect(north.toFrom).toBe('TO');
    expect(north.angleOff).toBeCloseTo(-5, 0);
    expect(north.crossTrack).toBeLessThan(-1.5);
    const south = vorGuidance(STATION, from(265, 20), 90);
    expect(south.angleOff).toBeCloseTo(5, 0);
    expect(south.crossTrack).toBeGreaterThan(1.5);
  });
});

describe('NAV receiver', () => {
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

  it('fetches stations around the aircraft and again after flying far enough', async () => {
    const fetchNavaids = jest.fn(async () => [STATION, NDB]);
    const receiver = createNavReceiver({ fetchNavaids, fetchLocalizers: async () => [] });
    receiver.update(from(90, 10), 3000, [114_200, 110_500]);
    await flush();
    expect(fetchNavaids).toHaveBeenCalledTimes(1);
    expect(receiver.store.get().stations).toEqual([STATION]);
    expect(receiver.store.get().received).toEqual([STATION, null]);

    const before = receiver.store.get().received;
    receiver.update(from(90, 11), 3000, [114_200, 110_500]);
    expect(receiver.store.get().received).toBe(before); // unchanged: no new array
    expect(fetchNavaids).toHaveBeenCalledTimes(1);

    receiver.update(from(90, 10 + REFETCH_DISTANCE_NM + 5), 3000, [114_200, 110_500]);
    expect(fetchNavaids).toHaveBeenCalledTimes(2);
  });

  it('drops a lookup that was on its way when the channel reset', async () => {
    let resolve: (v: NavPoint[]) => void = () => undefined;
    const receiver = createNavReceiver({
      fetchNavaids: () => new Promise((r) => (resolve = r)),
      fetchLocalizers: async () => [],
    });
    receiver.update(from(90, 10), 3000, [114_200, 110_500]);
    receiver.reset();
    resolve([STATION]);
    await flush();
    expect(receiver.store.get().stations).toEqual([]);
  });
});

describe('CDI source', () => {
  const base: CdiState = {
    source: 'GPS',
    obsActive: false,
    selectedCourse: 360,
    navCourses: [90, 180],
  };
  const signals = (station: NavStation | null, frequency = 114_200): [NavSignal, NavSignal] => [
    { frequency, station },
    { frequency: 110_500, station: null },
  ];

  it('cycles GPS → NAV1 → NAV2 → GPS with the CDI softkey', () => {
    const cdi = createCdi({ activeLeg: () => null });
    const seen = [cdi.store.get().source];
    for (let i = 0; i < 3; i++) {
      cdi.cycleSource();
      seen.push(cdi.store.get().source);
    }
    expect(seen).toEqual(['GPS', 'NAV1', 'NAV2', 'GPS']);
  });

  it('turns and syncs the NAV course with the CRS knob, and ignores OBS', () => {
    const cdi = createCdi({ activeLeg: () => null, bearingToStation: () => 271.4 });
    cdi.cycleSource(); // NAV1
    cdi.handle({ type: 'knobTurn', display: 'PFD', knob: 'CRS_BARO', ring: 'inner', dir: 'inc' });
    expect(cdi.store.get().navCourses).toEqual([1, 360]);
    cdi.handle({ type: 'knobPush', display: 'PFD', knob: 'CRS_BARO' });
    expect(cdi.store.get().navCourses[0]).toBe(271);
    cdi.toggleObs();
    expect(cdi.store.get().obsActive).toBe(false);
  });

  it('shows a received VOR in green as VOR1 with its deviation and TO/FROM', () => {
    const indication = cdiIndication(
      { ...base, source: 'NAV1' },
      null,
      from(95, 20),
      signals(STATION)
    );
    expect(indication).toMatchObject({
      label: 'VOR1',
      course: 90,
      courseLabel: 'CRS',
      toFrom: 'FROM',
    });
    expect(indication.dots).toBeCloseTo(1, 0);
    expect(navModeOf(indication)).toBe('VOR');
  });

  it('draws no deviation or TO/FROM without a station, and labels localizer frequencies LOC', () => {
    const none = cdiIndication({ ...base, source: 'NAV1' }, null, from(95, 20), signals(null));
    expect(none).toMatchObject({ label: 'VOR1', course: 90, dots: null, toFrom: null });
    const loc = cdiIndication(
      { ...base, source: 'NAV1' },
      null,
      from(95, 20),
      signals(STATION, 109_300)
    );
    expect(loc).toMatchObject({ label: 'LOC1', dots: null });
  });

  it('shows GPS without a course pointer when there is no leg', () => {
    expect(cdiIndication(base, null, from(0, 1), signals(null))).toMatchObject({
      label: 'GPS',
      course: null,
      dots: null,
    });
  });
});
