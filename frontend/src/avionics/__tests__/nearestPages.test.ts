import { BezelEvent } from '../core/bezel';
import { InputRouter } from '../core/inputRouter';
import { createMfd } from '../mfd/mfd';
import { createNearestVorPage } from '../mfd/nearestVorPage';
import { createNearestAirportsPage } from '../mfd/nearestAirportsPage';
import { airportMatches, createAirportInfoPage } from '../mfd/airportInfoPage';
import {
  AirportDetails,
  cityLabel,
  createNearestAirportsData,
  formatBearing,
  formatLatitude,
  formatLongitude,
  formatMagVar,
  lightingLabel,
  nearestList,
  Runway,
  runwayDesignation,
  runwaySize,
  surfaceLabel,
  visibleWindow,
  vorClass,
} from '../navData';
import { createNavRadios } from '../navRadios';
import { LatLon } from '../fms/geo';
import { NavPoint } from '../../providers/WebSocketContext';

const HOME: LatLon = { latitude: 39, longitude: -95 };
/** A point `nm` nautical miles north of HOME. */
const north = (nm: number): LatLon => ({ latitude: 39 + nm / 60, longitude: -95 });

const vor = (ident: string, nm: number, frequencyKhz: number): NavPoint => ({
  ident,
  type: 'VOR-DME',
  ...north(nm),
  frequencyKhz,
});

const push: BezelEvent = { type: 'knobPush', display: 'MFD', knob: 'FMS' };
const ent: BezelEvent = { type: 'key', display: 'MFD', key: 'ENT' };
const clr: BezelEvent = { type: 'key', display: 'MFD', key: 'CLR' };
const turn = (ring: 'outer' | 'inner', dir: 'inc' | 'dec' = 'inc'): BezelEvent => ({
  type: 'knobTurn',
  display: 'MFD',
  knob: 'FMS',
  ring,
  dir,
});

describe('nearest lists', () => {
  it('sorts by distance, keeps 25 within 200 NM, with bearing', () => {
    const points = [
      north(30),
      north(10),
      north(250),
      ...Array.from({ length: 30 }, (_, i) => north(50 + i)),
    ];
    const list = nearestList(points, (p) => p, HOME);
    expect(list).toHaveLength(25);
    expect(list[0].distance).toBeCloseTo(10, 1);
    expect(list[1].distance).toBeCloseTo(30, 1);
    expect(list.every((r) => r.distance <= 200)).toBe(true);
    expect(formatBearing(list[0].bearing)).toBe('360°');
  });
});

describe('NRST – Nearest VOR', () => {
  const stations = [vor('FAR', 40, 117_800), vor('NEA', 5, 113_100), vor('MID', 20, 112_000)];
  const setup = () => {
    const loaded: number[] = [];
    const page = createNearestVorPage({
      stations: () => stations,
      position: () => HOME,
      loadStandby: (khz) => loaded.push(khz),
    });
    return { page, loaded };
  };

  it('lists the VORs nearest first', () => {
    const { page } = setup();
    expect(page.list().map((r) => r.item.ident)).toEqual(['NEA', 'MID', 'FAR']);
  });

  it('lets FMS turns pass to page selection while the cursor is off', () => {
    const { page } = setup();
    expect(page.handle(turn('inner'))).toBe(false);
    expect(page.handle(ent)).toBe(false);
  });

  it('FMS push activates the cursor on the first VOR; the knobs and ENT move it', () => {
    const { page } = setup();
    expect(page.handle(push)).toBe(true);
    expect(page.store.get().cursor).toBe('vor');
    expect(page.selected()?.item.ident).toBe('NEA');
    page.handle(turn('inner'));
    expect(page.selected()?.item.ident).toBe('MID');
    page.handle(turn('outer'));
    expect(page.selected()?.item.ident).toBe('FAR');
    page.handle(ent); // stops at the end of the list
    expect(page.selected()?.item.ident).toBe('FAR');
    page.handle(turn('inner', 'dec'));
    expect(page.selected()?.item.ident).toBe('MID');
    page.handle(push);
    expect(page.store.get().cursor).toBe('off');
    expect(page.selected()?.item.ident).toBe('MID'); // the arrow stays
  });

  it('ENT on the frequency loads it into the NAV standby field', () => {
    const { page, loaded } = setup();
    page.selectVorWindow();
    page.handle(turn('inner'));
    page.selectFrequencyWindow();
    expect(page.store.get().cursor).toBe('freq');
    page.handle(turn('inner')); // knob turns on the frequency don't move the selection
    page.handle(ent);
    expect(loaded).toEqual([112_000]);
  });

  it('ENT on the identifier list does not tune', () => {
    const { page, loaded } = setup();
    page.selectVorWindow();
    page.handle(ent);
    expect(loaded).toEqual([]);
  });

  it('loads into the radio with the tuning box', () => {
    const radios = createNavRadios();
    radios.selectForTuning(1);
    const page = createNearestVorPage({
      stations: () => stations,
      position: () => HOME,
      loadStandby: radios.setStandby,
    });
    page.selectFrequencyWindow(); // works with the cursor off: the first VOR is selected
    page.handle(ent);
    expect(radios.store.get().radios[1].standby).toBe(113_100);
    expect(radios.store.get().radios[0].standby).toBe(108_000);
  });

  it('ignores NDBs and frequencies outside the NAV band', () => {
    const odd = { ...vor('ODD', 1, 125_000), type: 'VOR' };
    const ndb = { ...vor('NDB', 2, 385), type: 'NDB' };
    const loaded: number[] = [];
    const page = createNearestVorPage({
      stations: () => [odd, ndb],
      position: () => HOME,
      loadStandby: (khz) => loaded.push(khz),
    });
    expect(page.list().map((r) => r.item.ident)).toEqual(['ODD']);
    page.selectFrequencyWindow();
    page.handle(ent);
    expect(loaded).toEqual([]);
  });

  it('shows nothing without a position', () => {
    const page = createNearestVorPage({
      stations: () => stations,
      position: () => null,
      loadStandby: () => undefined,
    });
    expect(page.list()).toEqual([]);
    page.selectFrequencyWindow();
    expect(page.store.get().cursor).toBe('off');
  });
});

const runway = (le: string, he: string, patch: Partial<Runway> = {}): Runway => ({
  leIdent: le,
  heIdent: he,
  lengthFt: 5000,
  widthFt: 75,
  surfaceType: 'HARD',
  lighted: true,
  closed: false,
  ...patch,
});

const airport = (id: number, ident: string, nm: number, runways: Runway[]): AirportDetails => ({
  airport: { id, ident, type: 'small_airport', ...north(nm) },
  runways,
  associatedNavaids: [],
});

describe('NRST – Nearest Airports', () => {
  const KAAA = airport(1, 'KAAA', 12, [runway('16', '34'), runway('04', '22')]);
  const KBBB = airport(2, 'KBBB', 3, [runway('09', '27')]);
  const KCCC = airport(3, 'KCCC', 25, [runway('01', '19', { closed: true })]);

  const setup = (airports: AirportDetails[] = [KAAA, KBBB, KCCC]) => {
    let list = airports;
    const page = createNearestAirportsPage({ airports: () => list, position: () => HOME });
    return { page, setList: (next: AirportDetails[]) => (list = next) };
  };

  it('FMS push or APT highlights the first airport; ENT and the knob move on', () => {
    const { page } = setup();
    expect(page.list().map((r) => r.item.airport.ident)).toEqual(['KBBB', 'KAAA', 'KCCC']);
    expect(page.handle(push)).toBe(true);
    expect(page.selected()?.item.airport.ident).toBe('KBBB');
    page.handle(ent);
    expect(page.selected()?.item.airport.ident).toBe('KAAA');
    page.handle(turn('outer'));
    expect(page.selected()?.item.airport.ident).toBe('KCCC');
    page.selectAirportWindow();
    expect(page.selected()?.item.airport.ident).toBe('KBBB');
  });

  it('RNWY lets the small knob pick the runway of the selected airport', () => {
    const { page } = setup();
    page.selectAirportWindow();
    page.handle(turn('inner')); // KAAA
    page.selectRunwayWindow();
    expect(page.store.get().cursor).toBe('rnwy');
    const shown = () => page.selected()?.item ?? null;
    expect(page.runwayFor(shown())).toBe(0);
    page.handle(turn('inner'));
    expect(page.runwayFor(shown())).toBe(1);
    page.handle(turn('inner'));
    expect(page.runwayFor(shown())).toBe(0); // wraps
    page.handle(turn('outer')); // the large knob doesn't change airport here
    expect(shown()?.airport.ident).toBe('KAAA');
  });

  it('has no runway cursor for an airport without open runways', () => {
    const { page } = setup([KCCC]);
    page.selectRunwayWindow();
    expect(page.store.get().cursor).toBe('off');
  });

  it('keeps the selected airport in the list until the cursor goes', () => {
    const { page, setList } = setup();
    page.selectAirportWindow();
    page.handle(turn('inner'));
    page.handle(turn('inner')); // KCCC
    setList([KAAA, KBBB]); // KCCC left the nearest list
    expect(page.list().map((r) => r.item.airport.ident)).toEqual(['KBBB', 'KAAA', 'KCCC']);
    expect(page.selected()?.item.airport.ident).toBe('KCCC');
    page.cursorOff();
    expect(page.list().map((r) => r.item.airport.ident)).toEqual(['KBBB', 'KAAA']);
    expect(page.selected()?.item.airport.ident).toBe('KBBB');
    expect(page.runwayFor(page.selected()?.item ?? null)).toBe(0);
  });

  it('passes FMS turns and ENT on while the cursor is off', () => {
    const { page } = setup();
    expect(page.handle(turn('outer'))).toBe(false);
    expect(page.handle(ent)).toBe(false);
  });
});

describe('fetching the nearest airports', () => {
  it('fetches again only after flying a couple of miles, and after a reset', async () => {
    const fetches: LatLon[] = [];
    const data = createNearestAirportsData({
      fetch: (p) => {
        fetches.push(p);
        return Promise.resolve([airport(1, 'KAAA', 5, [])]);
      },
    });
    data.update(HOME);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(data.store.get().airports).toHaveLength(1);
    data.update(north(1));
    expect(fetches).toHaveLength(1);
    data.update(north(3));
    expect(fetches).toHaveLength(2);
    data.reset();
    expect(data.store.get().airports).toHaveLength(0);
    data.update(north(3));
    expect(fetches).toHaveLength(3);
  });
});

describe('WPT – Airport Information', () => {
  const details: Record<string, AirportDetails> = {
    KTOP: airport(10, 'KTOP', 0, [
      runway('13', '31'),
      runway('04', '22'),
      runway('18', '36', { closed: true }),
    ]),
    KMCI: airport(11, 'KMCI', 50, [runway('01L', '19R')]),
  };
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

  const setup = (defaultIdent: string | null = 'KTOP') => {
    const page = createAirportInfoPage({
      search: (q) =>
        Promise.resolve(
          [
            { ident: 'KMCI', type: 'large_airport', latitude: 0, longitude: 0 },
            { ident: 'KMC', type: 'VOR', latitude: 0, longitude: 0 },
            { ident: 'KMCX', type: 'small_airport', latitude: 0, longitude: 0 },
          ].filter((p) => p.ident.includes(q))
        ),
      fetchAirport: (ident) => Promise.resolve(details[ident] ?? null),
      defaultAirport: () => Promise.resolve(defaultIdent),
    });
    return page;
  };

  it('ranks an exact identifier first and leaves out non-airports', () => {
    const results: NavPoint[] = [
      { ident: 'KMCX', type: 'small_airport', latitude: 0, longitude: 0 },
      { ident: 'XKMC', type: 'small_airport', latitude: 0, longitude: 0 },
      { ident: 'KMC', type: 'VOR', latitude: 0, longitude: 0 },
      { ident: 'KMC', type: 'medium_airport', latitude: 0, longitude: 0 },
    ];
    expect(airportMatches(results, 'KMC ').map((p) => `${p.ident}/${p.type}`)).toEqual([
      'KMC/medium_airport',
      'KMCX/small_airport',
    ]);
  });

  it('shows the default airport when the page is shown', async () => {
    const page = setup();
    page.pageShown();
    await flush();
    expect(page.store.get().airport?.airport.ident).toBe('KTOP');
    expect(page.store.get().chosen).toBe(false);
  });

  it('ENT accepts the best match; CLR cancels an entry', async () => {
    const page = setup();
    page.pageShown();
    await flush();
    page.handle(push);
    // Type "KM": K stays, then M on the second character.
    page.handle(turn('inner')); // K → L
    page.handle(turn('inner', 'dec')); // L → K, rest cleared
    page.handle(turn('outer'));
    for (let i = 0; i < 13; i++) page.handle(turn('inner')); // blank → M
    expect(page.store.get().entry?.query).toBe('KM   ');
    await flush();
    expect(page.shownIdent()).toBe('KMCI');
    page.handle(ent);
    await flush();
    expect(page.store.get().airport?.airport.ident).toBe('KMCI');
    expect(page.store.get().entry).toBeNull();
    expect(page.store.get().chosen).toBe(true);

    page.handle(turn('inner'));
    expect(page.store.get().entry).not.toBeNull();
    page.handle(clr);
    expect(page.store.get().entry).toBeNull();
    expect(page.shownIdent()).toBe('KMCI');

    // The pilot's choice stays when the page is shown again.
    page.pageShown();
    await flush();
    expect(page.store.get().airport?.airport.ident).toBe('KMCI');
  });

  it('the small knob picks an open runway once the cursor is on the runway', async () => {
    const page = setup();
    page.pageShown();
    await flush();
    page.handle(push);
    page.handle(turn('outer'));
    expect(page.store.get().cursor).toBe('rnwy');
    page.handle(turn('inner'));
    expect(page.store.get().runway).toBe(1);
    page.handle(turn('inner'));
    expect(page.store.get().runway).toBe(0); // two open runways: wraps
    page.handle(push);
    expect(page.store.get().cursor).toBe('off');
    expect(page.handle(turn('inner'))).toBe(false);
  });
});

describe('information formats', () => {
  it('formats positions, cities, runways and VOR classes', () => {
    expect(formatLatitude(39.120333)).toBe("N 39°07.22'");
    expect(formatLongitude(-95.687)).toBe("W095°41.22'");
    expect(formatLatitude(-0.5)).toBe("S 00°30.00'");
    expect(
      cityLabel({
        ident: 'K59',
        type: 'small_airport',
        latitude: 0,
        longitude: 0,
        municipality: 'Atchison',
        region: 'US-KS',
      })
    ).toBe('Atchison KS');
    expect(
      cityLabel({
        ident: 'EFHK',
        type: 'large_airport',
        latitude: 0,
        longitude: 0,
        municipality: 'Helsinki',
        region: 'FI-18',
      })
    ).toBe('Helsinki');
    const r = runway('16', '34', { lengthFt: 3000, widthFt: 48 });
    expect(runwayDesignation(r)).toBe('16-34');
    expect(runwaySize(r)).toBe('3000FT x 48FT');
    expect(surfaceLabel(r)).toBe('Hard Surface');
    expect(surfaceLabel({ ...r, surfaceType: 'TURF' })).toBe('Turf Surface');
    expect(lightingLabel(r)).toBe('Lights');
    expect(lightingLabel({ ...r, lighted: false })).toBe('No Lights');
    expect(
      vorClass({ ident: 'X', type: 'VOR', latitude: 0, longitude: 0, usageType: 'BOTH' })
    ).toBe('High Altitude');
    expect(vorClass({ ident: 'X', type: 'VOR', latitude: 0, longitude: 0, usageType: 'LO' })).toBe(
      'Low Altitude'
    );
    expect(formatMagVar(13.2)).toBe('13°E');
    expect(formatMagVar(-4.6)).toBe('5°W');
    expect(formatMagVar(undefined)).toBe('');
  });
});

describe('list scrolling', () => {
  it('keeps the selection in view', () => {
    expect(visibleWindow(25, 0, 5)).toEqual({ start: 0, end: 5 });
    expect(visibleWindow(25, 10, 5)).toEqual({ start: 8, end: 13 });
    expect(visibleWindow(25, 24, 5)).toEqual({ start: 20, end: 25 });
    expect(visibleWindow(3, 2, 12)).toEqual({ start: 0, end: 3 });
  });
});

describe('NRST softkeys', () => {
  it('APT/RNWY and VOR/FREQ call the page actions', () => {
    const calls: string[] = [];
    const router = new InputRouter();
    const mfd = createMfd(router, {
      selectNearestAirport: () => calls.push('apt'),
      selectNearestRunway: () => calls.push('rnwy'),
      selectNearestVor: () => calls.push('vor'),
      selectNearestVorFrequency: () => calls.push('freq'),
    });
    // NRST is the last group; Nearest Airports is its first page, Nearest VOR its fourth.
    mfd.stepGroup(-1);
    router.dispatch({ type: 'softkey', display: 'MFD', index: 4 });
    router.dispatch({ type: 'softkey', display: 'MFD', index: 5 });
    mfd.stepPage(3);
    router.dispatch({ type: 'softkey', display: 'MFD', index: 4 });
    router.dispatch({ type: 'softkey', display: 'MFD', index: 5 });
    expect(calls).toEqual(['apt', 'rnwy', 'vor', 'freq']);
  });
});
