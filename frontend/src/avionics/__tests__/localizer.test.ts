import {
  createNavReceiver,
  glideslopeDots,
  inLocalizerCoverage,
  Localizer,
  localizerGuidance,
  receivedLocalizer,
  receivedOn,
} from '../navReceiver';
import { cdiIndication, CdiState, navModeOf, NavSignal } from '../cdi';
import { glideslopeIndication, GlideslopeInputs } from '../glideslope';
import { LatLon } from '../fms/geo';
import { NavPoint } from '../../providers/WebSocketContext';

const FT_PER_NM = 6076.12;

/** A position `nm` nautical miles from (lat, lon) on a bearing (flat-earth, fine for tests). */
const offset = (lat: number, lon: number, bearing: number, nm: number): LatLon => {
  const rad = (bearing * Math.PI) / 180;
  return {
    latitude: lat + (nm * Math.cos(rad)) / 60,
    longitude: lon + (nm * Math.sin(rad)) / (60 * Math.cos((lat * Math.PI) / 180)),
  };
};

/**
 * A runway landing north (course 360): the localizer antenna at 60N 25E past the far end, the
 * glideslope antenna 1.5 NM south of it, beside the threshold.
 */
const gsAntenna = offset(60, 25, 180, 1.5);
const ILS: Localizer = {
  airport: 'TEST',
  runway: '36',
  ident: 'ITS',
  name: 'ILS-cat-I',
  frequencyKhz: 110_300,
  latitude: 60,
  longitude: 25,
  elevationFt: 100,
  courseTrue: 360,
  courseWidthDeg: 4,
  glideslope: { ...gsAntenna, elevationFt: 100, angleDeg: 3 },
};
const LOC_ONLY: Localizer = { ...ILS, ident: 'LOC', glideslope: null };

/** From the localizer antenna: on the approach side the aircraft is on bearing 180 ± off. */
const approach = (offDeg: number, nm: number) => offset(60, 25, 180 + offDeg, nm);
/** The altitude on the 3° glide path at a distance from the glideslope antenna. */
const onPath = (nmFromGs: number) => 100 + Math.tan((3 * Math.PI) / 180) * nmFromGs * FT_PER_NM;

describe('localizer reception', () => {
  it('covers 25 NM within 10° of the centre line and 17 NM within 35°', () => {
    expect(inLocalizerCoverage(ILS, approach(5, 24), 3000)).toBe(true);
    expect(inLocalizerCoverage(ILS, approach(5, 26), 3000)).toBe(false);
    expect(inLocalizerCoverage(ILS, approach(20, 16), 3000)).toBe(true);
    expect(inLocalizerCoverage(ILS, approach(20, 18), 3000)).toBe(false);
    expect(inLocalizerCoverage(ILS, approach(40, 5), 3000)).toBe(false);
  });

  it('receives no back course and nothing below the radio horizon', () => {
    expect(inLocalizerCoverage(ILS, offset(60, 25, 0, 5), 3000)).toBe(false);
    expect(inLocalizerCoverage(ILS, approach(0, 24), 0)).toBe(false);
  });

  it('picks the nearest localizer in coverage on the frequency', () => {
    const far = { ...ILS, ident: 'FAR', latitude: 59.5 }; // 30 NM south, same frequency
    expect(receivedLocalizer([far, ILS], 110_300, approach(0, 10), 3000)).toBe(ILS);
    expect(receivedLocalizer([ILS], 110_350, approach(0, 10), 3000)).toBeNull();
  });

  it('listens for localizers on LOC frequencies and VORs on the rest', () => {
    const vor = {
      ident: 'VOR',
      type: 'VOR',
      latitude: 60,
      longitude: 25,
      elevation: 100,
      frequencyKhz: 110_300,
    } as NavPoint;
    expect(receivedOn([vor], [ILS], 110_300, approach(0, 10), 3000)).toBe(ILS);
    const vorOnly = { ...vor, frequencyKhz: 114_200 };
    expect(receivedOn([vorOnly], [ILS], 114_200, approach(0, 10), 3000)).toBe(vorOnly);
  });
});

describe('localizer deviation', () => {
  it('is zero on the centre line and positive right of the course', () => {
    expect(localizerGuidance(ILS, approach(0, 10)).dots).toBeCloseTo(0, 5);
    // Inbound north, the aircraft east of the line is right of course: bearing 180 - 1 from the
    // antenna (anticlockwise of the reciprocal).
    const right = localizerGuidance(ILS, approach(-1, 10));
    expect(right.angleOff).toBeCloseTo(1, 1);
    expect(right.dots).toBeCloseTo(1, 1); // half-width 2°: one dot per degree
    expect(right.crossTrack).toBeGreaterThan(0.15);
  });

  it('is full scale (two dots) at half the course width', () => {
    expect(localizerGuidance(ILS, approach(2, 10)).dots).toBeCloseTo(-2, 1);
  });
});

describe('glideslope deviation', () => {
  it('is zero on the glide path, and positive (fly up) below it', () => {
    expect(glideslopeDots(ILS, approach(0, 6.5), onPath(5))).toBeCloseTo(0, 1);
    // 0.35° below the path is one dot.
    const below = 100 + Math.tan((2.65 * Math.PI) / 180) * 5 * FT_PER_NM;
    expect(glideslopeDots(ILS, approach(0, 6.5), below)).toBeCloseTo(1, 1);
    expect(glideslopeDots(ILS, approach(0, 6.5), onPath(5) + 500)).toBeLessThan(-2);
  });

  it('stays valid close in with the antenna beside the runway, and ends past the antenna', () => {
    // As at real airports: the antenna 400 ft east of the centre line, abeam the touchdown zone.
    const beside = { ...ILS, glideslope: { ...ILS.glideslope!, ...offset(60, 25, 177.5, 1.5) } };
    const shortFinal = approach(0, 1.9); // 0.4 NM before the antenna, on the centre line
    const onPathFt = 100 + Math.tan((3 * Math.PI) / 180) * 0.4 * FT_PER_NM;
    expect(glideslopeDots(beside, shortFinal, onPathFt)).toBeCloseTo(0, 0);
    expect(glideslopeDots(beside, approach(0, 1.2), 60)).toBeNull(); // over the runway
  });

  it('is invalid without a glideslope, beyond 10 NM, or off the centre line', () => {
    expect(glideslopeDots(LOC_ONLY, approach(0, 6.5), onPath(5))).toBeNull();
    expect(glideslopeDots(ILS, approach(0, 13), onPath(11.5))).toBeNull();
    expect(glideslopeDots(ILS, approach(15, 6.5), onPath(5))).toBeNull();
  });
});

describe('CDI on a localizer', () => {
  const nav1 = (station: Localizer | null): [NavSignal, NavSignal] => [
    { frequency: 110_300, station },
    { frequency: 113_700, station: null },
  ];
  const state: CdiState = {
    source: 'NAV1',
    obsActive: false,
    selectedCourse: 360,
    navCourses: [360, 90],
  };

  it('shows LOC1 with the localizer deviation and no TO/FROM', () => {
    const indication = cdiIndication(state, null, approach(-1, 10), nav1(ILS));
    expect(indication).toMatchObject({ label: 'LOC1', course: 360, courseLabel: 'CRS' });
    expect(indication.toFrom).toBeNull();
    expect(indication.dots).toBeCloseTo(1, 1);
    expect(navModeOf(indication)).toBe('LOC');
  });

  it("doesn't change the deviation with the selected course, as a mechanical CDI", () => {
    const turned = cdiIndication(
      { ...state, navCourses: [20, 90] },
      null,
      approach(-1, 10),
      nav1(ILS)
    );
    expect(turned.course).toBe(20);
    expect(turned.dots).toBeCloseTo(1, 1);
  });

  it('draws no deviation while no localizer is received', () => {
    expect(cdiIndication(state, null, approach(0, 40), nav1(null))).toMatchObject({
      label: 'LOC1',
      dots: null,
      toFrom: null,
    });
  });
});

describe('Glideslope Indicator', () => {
  const inputs = (patch: Partial<GlideslopeInputs> = {}): GlideslopeInputs => ({
    source: 'NAV1',
    navCourses: [360, 90],
    nav: [
      { frequency: 110_300, station: ILS },
      { frequency: 113_700, station: null },
    ],
    position: approach(0, 6.5),
    altitudeFt: onPath(5),
    headingDeg: 5,
    ...patch,
  });

  it('shows the diamond on an ILS with the CDI on that NAV radio', () => {
    const indication = glideslopeIndication(inputs());
    expect(indication?.kind).toBe('diamond');
    expect(indication?.kind === 'diamond' && indication.dots).toBeCloseTo(0, 1);
  });

  it('shows NO GS for a localizer without a glideslope or not received', () => {
    const noGs = (station: Localizer | null) =>
      glideslopeIndication(
        inputs({
          nav: [
            { frequency: 110_300, station },
            { frequency: 113_700, station: null },
          ],
        })
      );
    expect(noGs(LOC_ONLY)).toEqual({ kind: 'noGs' });
    expect(noGs(null)).toEqual({ kind: 'noGs' });
  });

  it('is hidden on GPS, on a VOR frequency, or with course and heading more than 107° apart', () => {
    expect(glideslopeIndication(inputs({ source: 'GPS' }))).toBeNull();
    expect(glideslopeIndication(inputs({ source: 'NAV2' }))).toBeNull(); // NAV2 is on a VOR
    expect(glideslopeIndication(inputs({ headingDeg: 110 }))).toBeNull();
    expect(glideslopeIndication(inputs({ headingDeg: 105 }))).not.toBeNull();
  });
});

describe('NAV receiver with localizers', () => {
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

  it('fetches localizers with the VORs and receives one on a LOC frequency', async () => {
    const fetchLocalizers = jest.fn(async () => [ILS]);
    const receiver = createNavReceiver({ fetchNavaids: async () => [], fetchLocalizers });
    receiver.update(approach(0, 10), 3000, [110_300, 113_700]);
    await flush();
    expect(fetchLocalizers).toHaveBeenCalledTimes(1);
    expect(receiver.store.get().localizers).toEqual([ILS]);
    expect(receiver.store.get().received).toEqual([ILS, null]);
  });

  it('keeps receiving VORs when the localizer lookup fails', async () => {
    const vor = {
      ident: 'VOR',
      type: 'VOR',
      latitude: 60,
      longitude: 25.2,
      elevation: 100,
      frequencyKhz: 113_700,
    } as NavPoint;
    const receiver = createNavReceiver({
      fetchNavaids: async () => [vor],
      fetchLocalizers: () => Promise.reject(new Error('404')),
    });
    receiver.update(approach(0, 10), 3000, [110_300, 113_700]);
    await flush();
    expect(receiver.store.get().received).toEqual([null, vor]);
  });
});
