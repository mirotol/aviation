import { NavPoint } from '../../providers/WebSocketContext';
import {
  ApproachLegData,
  ApproachProcedure,
  approachListName,
  buildApproach,
  FixRole,
} from '../fms/approach';
import { approachStartIndex, FlightPlanState } from '../fms/flightPlan';
import { LatLon } from '../fms/geo';
import {
  angularScaleNm,
  distanceBeforeThresholdNm,
  finalCourse,
  glidepathDeviation,
  glidepathGeometry,
  glidepathIndication,
  gpsCdiScale,
  loadedGpsApproach,
} from '../gpsApproach';
import { cdiIndication, CdiState } from '../cdi';

// EFRO RNP 21 as approaches.csv has it (Finnish eAIP, see approaches.NOTICE).
const leg = (fix: string, role: FixRole | null, latitude: number, longitude: number) =>
  ({
    fix,
    role,
    latitude,
    longitude,
    altitudeFt: null,
    altitudeRule: null,
  }) satisfies ApproachLegData;
const NIPAK = leg('NIPAK', 'IAF', 66.706028, 26.101492);
const INSAR = leg('INSAR', 'FAF', 66.647681, 25.988994);
const RW21 = leg('RW21', 'MAP', 66.575544, 25.850853);
const ROPOV = leg('ROPOV', 'MAHP', 66.421561, 25.559406);
const PATH = {
  ltpLatitude: 66.575544,
  ltpLongitude: 25.850853,
  ltpElevationFt: 610,
  fpapLatitude: 66.553716,
  fpapLongitude: 25.809256,
  glidepathAngleDeg: 3,
  tchFt: 52,
  courseWidthM: 105,
};
const RNP21: ApproachProcedure = {
  airport: 'EFRO',
  name: 'RNP 21',
  runway: '21',
  type: 'RNAV',
  localizerIdent: null,
  frequencyKhz: null,
  serviceLevel: 'LPV',
  finalApproachPath: PATH,
  transitions: [{ name: 'NIPAK', legs: [NIPAK] }],
  finalLegs: [INSAR, RW21],
  missedLegs: [ROPOV],
};
const APPROACH = buildApproach(RNP21, 0); // NIPAK, INSAR, RW21, ROPOV
const EFOU: NavPoint = { ident: 'EFOU', type: 'large_airport', latitude: 64.93, longitude: 25.35 };
const LTP: LatLon = { latitude: PATH.ltpLatitude, longitude: PATH.ltpLongitude };
const INBOUND = finalCourse(PATH); // about 217°

/** The point `nm` from `from` on a true bearing (spherical earth). */
function move(from: LatLon, bearing: number, nm: number): LatLon {
  const d = nm / 3440.065;
  const b = (bearing * Math.PI) / 180;
  const lat1 = (from.latitude * Math.PI) / 180;
  const lon1 = (from.longitude * Math.PI) / 180;
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(b));
  const lon2 =
    lon1 +
    Math.atan2(
      Math.sin(b) * Math.sin(d) * Math.cos(lat1),
      Math.cos(d) - Math.sin(lat1) * Math.sin(lat2)
    );
  return { latitude: (lat2 * 180) / Math.PI, longitude: (lon2 * 180) / Math.PI };
}

/** On the extended centreline, `nm` before the threshold. */
const onFinal = (nm: number) => move(LTP, INBOUND + 180, nm);

/** A plan from EFOU with the approach loaded, flying to approach leg `legIndex`. */
function plan(legIndex: number | null, patch: Partial<FlightPlanState> = {}): FlightPlanState {
  const base: FlightPlanState = {
    waypoints: [EFOU],
    approach: APPROACH,
    activeIndex: 0,
    directTo: null,
    ...patch,
  };
  return legIndex === null ? base : { ...base, activeIndex: approachStartIndex(base) + legIndex };
}

describe('the RNAV approach data', () => {
  it('names a GPS approach with "GPS" in the approach list (5.8)', () => {
    expect(approachListName(RNP21)).toBe('RNP 21 GPS');
  });

  it('puts the glidepath at the charted FAF altitude over INSAR', () => {
    const g = glidepathGeometry(PATH, 'LPV', INSAR, 2400);
    expect(g).not.toBeNull();
    expect(Math.abs(g!.deviationFt)).toBeLessThan(20);
  });

  it('measures distance before the threshold along the final course', () => {
    expect(distanceBeforeThresholdNm(PATH, onFinal(5))).toBeCloseTo(5, 3);
    expect(distanceBeforeThresholdNm(PATH, move(LTP, INBOUND, 1))).toBeCloseTo(-1, 3);
    // A point off to the side counts by its projection onto the course.
    expect(distanceBeforeThresholdNm(PATH, move(onFinal(4), INBOUND + 90, 0.5))).toBeCloseTo(4, 2);
  });
});

describe('GPS CDI scaling by flight phase (Table 2-2)', () => {
  it('is 2.0 NM en route, far from any airport in the plan', () => {
    const p = plan(null, { waypoints: [EFOU, { ...EFOU, ident: 'X', type: 'fix', latitude: 66 }] });
    const midway = { latitude: 65.5, longitude: 25.6 };
    expect(gpsCdiScale({ ...p, approach: null }, midway, 0)).toEqual({
      phase: 'ENR',
      fullScaleNm: 2,
    });
  });

  it('narrows to 1.0 NM over a mile inside 31 NM of the destination', () => {
    const p = plan(null);
    expect(gpsCdiScale(p, onFinal(40), 0).phase).toBe('ENR');
    const edge = gpsCdiScale(p, onFinal(30.5), 0);
    expect(edge.phase).toBe('TERM');
    expect(edge.fullScaleNm).toBeCloseTo(1.5, 1);
    expect(gpsCdiScale(p, onFinal(20), 0)).toEqual({ phase: 'TERM', fullScaleNm: 1 });
  });

  it('is terminal within 30 NM of the departure airport', () => {
    const p = {
      ...plan(null),
      approach: null,
      waypoints: [EFOU, { ...EFOU, ident: 'B', type: 'fix', latitude: 66 }],
    };
    expect(gpsCdiScale(p, { latitude: 64.95, longitude: 25.35 }, 0).phase).toBe('TERM');
  });

  it('stays terminal on the approach until 2 NM before the FAF', () => {
    expect(gpsCdiScale(plan(0), onFinal(12), INBOUND)).toEqual({ phase: 'TERM', fullScaleNm: 1 });
    expect(gpsCdiScale(plan(1), onFinal(8), INBOUND)).toEqual({ phase: 'TERM', fullScaleNm: 1 });
  });

  it('narrows to the approach scale within 2 NM of the FAF, lined up with the final', () => {
    const fafNm = distanceBeforeThresholdNm(PATH, INSAR);
    const s = gpsCdiScale(plan(1), onFinal(fafNm + 1), INBOUND);
    expect(s.phase).toBe('LPV');
    expect(s.fullScaleNm).toBeLessThan(1);
    expect(s.fullScaleNm).toBeGreaterThan(0.3);
    // Not lined up (track more than 45° off the final course): still terminal.
    expect(gpsCdiScale(plan(1), onFinal(fafNm + 1), INBOUND + 90).phase).toBe('TERM');
  });

  it('is angular after the FAF: at most 0.3 NM, the course width at the threshold', () => {
    const atFaf = gpsCdiScale(plan(2), onFinal(5), INBOUND);
    expect(atFaf.phase).toBe('LPV');
    expect(atFaf.fullScaleNm).toBeLessThanOrEqual(0.3);
    const short = gpsCdiScale(plan(2), onFinal(1), INBOUND).fullScaleNm;
    expect(short).toBeLessThan(atFaf.fullScaleNm);
    expect(angularScaleNm(PATH, LTP)).toBeCloseTo(105 / 1852, 4);
  });

  it('is 0.3 NM on the missed approach (MAPR)', () => {
    expect(gpsCdiScale(plan(3), move(LTP, INBOUND, 2), INBOUND)).toEqual({
      phase: 'MAPR',
      fullScaleNm: 0.3,
    });
  });

  it('turns cross-track error into dots of the current scale', () => {
    const cdi: CdiState = {
      source: 'GPS',
      obsActive: false,
      selectedCourse: 360,
      navCourses: [360, 360],
    };
    const leg = {
      from: null,
      direct: false,
      to: EFOU,
      dtk: 0,
      bearing: 0,
      distance: 3,
      ete: null,
      crossTrack: 0.15,
    };
    const none = { frequency: 0, station: null };
    expect(cdiIndication(cdi, leg, LTP, [none, none]).dots).toBeCloseTo(0.15);
    expect(cdiIndication(cdi, leg, LTP, [none, none], 0.3).dots).toBeCloseTo(1);
  });
});

describe('the glidepath (2.1, Figure 2-13)', () => {
  it('is + with the aircraft below it, and limits full scale to 49–492 ft for LPV', () => {
    const below = glidepathGeometry(PATH, 'LPV', onFinal(4), 1500)!;
    expect(below.deviationFt).toBeGreaterThan(0);
    expect(glidepathGeometry(PATH, 'LPV', onFinal(0.2), 700)!.fullScaleFt).toBe(49);
    expect(glidepathGeometry(PATH, 'L/VNAV', onFinal(0.2), 700)!.fullScaleFt).toBe(148);
    expect(glidepathGeometry(PATH, 'LPV', onFinal(10), 4000)!.fullScaleFt).toBe(492);
    // Past the point where the glidepath meets the runway it isn't valid.
    expect(glidepathGeometry(PATH, 'LPV', move(LTP, INBOUND, 0.5), 610)).toBeNull();
  });

  it('previews in hollow grey inbound to the fix before the FAF, solid from the FAF', () => {
    const input = { gpsSource: true, position: onFinal(8), altitudeFt: 2500 };
    expect(glidepathIndication({ ...input, plan: plan(0) })).toMatchObject({
      kind: 'diamond',
      preview: true,
    });
    expect(glidepathIndication({ ...input, plan: plan(1) })).toMatchObject({
      kind: 'diamond',
      preview: false,
    });
  });

  it('shows only with GPS the source, not on the missed approach, and NO GP once invalid', () => {
    const input = { position: onFinal(3), altitudeFt: 1600 };
    expect(glidepathIndication({ ...input, gpsSource: false, plan: plan(2) })).toBeNull();
    expect(glidepathIndication({ ...input, gpsSource: true, plan: plan(3) })).toBeNull();
    expect(
      glidepathIndication({
        gpsSource: true,
        plan: plan(2),
        position: move(LTP, INBOUND, 0.5),
        altitudeFt: 700,
      })
    ).toEqual({ kind: 'noGp' });
    // Without an approach it never shows.
    expect(
      glidepathIndication({ ...input, gpsSource: true, plan: plan(null, { approach: null }) })
    ).toBeNull();
  });

  it('lets GP capture only from the FAF on, within full scale and not suspended (7.3)', () => {
    const base = { gpsSource: true, position: onFinal(6), altitudeFt: 2500, suspended: false };
    // Inbound to the fix before the FAF the glidepath is valid (the preview) but can't capture.
    expect(glidepathDeviation({ ...base, plan: plan(0), cdiDots: 0 })?.capturable).toBe(false);
    expect(glidepathDeviation({ ...base, plan: plan(3), cdiDots: 0 })).toBeNull();
    expect(glidepathDeviation({ ...base, plan: plan(1), cdiDots: 0 })?.capturable).toBe(true);
    expect(glidepathDeviation({ ...base, plan: plan(1), cdiDots: 2.1 })?.capturable).toBe(false);
    expect(
      glidepathDeviation({ ...base, plan: plan(1), cdiDots: 0, suspended: true })?.capturable
    ).toBe(false);
  });
});

describe('the GPS approach APR flies (7.3)', () => {
  it('is the loaded GPS approach, unless an off-route direct-to is active', () => {
    expect(loadedGpsApproach(plan(null))).toEqual({ hasGlidepath: true });
    const directTo = { target: EFOU, origin: LTP, onRoute: false };
    expect(loadedGpsApproach(plan(null, { directTo }))).toBeNull();
    expect(loadedGpsApproach(plan(null, { approach: null }))).toBeNull();
    const lnav = buildApproach({ ...RNP21, serviceLevel: 'LNAV' }, 0);
    expect(loadedGpsApproach(plan(null, { approach: lnav }))).toEqual({ hasGlidepath: false });
  });
});
