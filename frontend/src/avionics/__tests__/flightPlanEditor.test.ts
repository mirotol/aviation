import {
  buildRows,
  createFlightPlanEditor,
  FlightPlanEditorDeps,
  IDENT_CHARS,
} from '../fms/flightPlanEditor';
import { BezelEvent } from '../core/bezel';
import { NavPoint } from '../../providers/WebSocketContext';

const wp = (ident: string, name = ident): NavPoint => ({
  ident,
  name,
  type: 'small_airport',
  latitude: 60,
  longitude: 25,
});

const turn =
  (ring: 'outer' | 'inner') =>
  (dir: 'inc' | 'dec' = 'inc'): BezelEvent => ({
    type: 'knobTurn',
    display: 'MFD',
    knob: 'FMS',
    ring,
    dir,
  });
const outer = turn('outer');
const inner = turn('inner');
const push: BezelEvent = { type: 'knobPush', display: 'MFD', knob: 'FMS' };
const ENT: BezelEvent = { type: 'key', display: 'MFD', key: 'ENT' };
const CLR: BezelEvent = { type: 'key', display: 'MFD', key: 'CLR' };

/** Wait for the editor's async search to resolve. */
const flush = () => new Promise((r) => setTimeout(r, 0));

function setup(
  initial: NavPoint[] | null,
  database: NavPoint[] = [],
  over: Partial<FlightPlanEditorDeps> = {}
) {
  let plan = initial;
  const closePage = jest.fn();
  const editor = createFlightPlanEditor({
    getPlan: () => plan,
    editPlan: (next) => {
      plan = next;
    },
    search: async (ident) => database.filter((p) => p.ident.startsWith(ident)),
    closePage,
    ...over,
  });

  /**
   * Types an identifier with the small knob, moving with the large knob between characters.
   * Each character is stepped forward from whatever it currently shows (the entry window may be
   * pre-filled with the existing identifier).
   */
  const type = async (ident: string) => {
    for (let i = 0; i < ident.length; i++) {
      if (i > 0) editor.handle(outer());
      const current = IDENT_CHARS.indexOf(editor.store.get().query[i]);
      const target = IDENT_CHARS.indexOf(ident[i]);
      const steps = (target - current + IDENT_CHARS.length) % IDENT_CHARS.length;
      for (let n = 0; n < steps; n++) editor.handle(inner());
    }
    await flush();
  };

  return { editor, type, closePage, plan: () => plan };
}

describe('buildRows', () => {
  it('has empty origin and destination lines for an empty plan', () => {
    expect(buildRows(null).map((r) => r.kind)).toEqual(['origin', 'destination']);
  });

  it('gives the empty enroute line its own insert position before the destination', () => {
    const rows = buildRows([wp('A'), wp('B'), wp('C')]);
    expect(rows).toEqual([
      { kind: 'origin', planIndex: 0 },
      { kind: 'enroute', planIndex: 1 },
      { kind: 'enrouteNew', insertAt: 2 },
      { kind: 'destination', planIndex: 2 },
    ]);
  });
});

describe('flight plan editor', () => {
  it('leaves the knobs to page selection until the cursor is on, and remembers its position', () => {
    const { editor } = setup([wp('A'), wp('B')]);
    // Not handled here, so the MFD turns pages (e.g. to the Flight Plan Catalog).
    expect(editor.handle(outer())).toBe(false);
    expect(editor.handle(inner())).toBe(false);
    expect(editor.store.get().row).toBe(0);

    editor.handle(push);
    expect(editor.handle(outer())).toBe(true);
    expect(editor.store.get()).toMatchObject({ cursorActive: true, row: 1 });

    editor.handle(push);
    expect(editor.store.get().cursorActive).toBe(false);
    editor.handle(push);
    expect(editor.store.get()).toMatchObject({ cursorActive: true, row: 1 });
  });

  it('enters an origin by typing its identifier and moves to the next line', async () => {
    const { editor, type, plan } = setup(null, [wp('EFHK')]);
    editor.handle(push);
    editor.handle(inner()); // open waypoint entry
    expect(editor.store.get().popup).toBe('waypoint');

    await type('EFHK');
    expect(editor.store.get().query).toBe('EFHK ');
    expect(editor.store.get().results.map((r) => r.ident)).toEqual(['EFHK']);

    editor.handle(ENT);
    expect(plan()?.map((p) => p.ident)).toEqual(['EFHK']);
    expect(editor.store.get()).toMatchObject({ popup: 'none', row: 1 });
  });

  it('inserts an enroute waypoint before the destination instead of replacing it', async () => {
    const { editor, type, plan } = setup([wp('EFHK'), wp('EFTU')], [wp('EFNU')]);
    editor.handle(push);
    editor.handle(outer()); // the empty enroute line
    expect(buildRows(plan())[editor.store.get().row].kind).toBe('enrouteNew');

    editor.handle(inner());
    await type('EFNU');
    editor.handle(ENT);

    expect(plan()?.map((p) => p.ident)).toEqual(['EFHK', 'EFNU', 'EFTU']);
    // Cursor stays on the new empty enroute line, ready for another entry.
    expect(buildRows(plan())[editor.store.get().row].kind).toBe('enrouteNew');
  });

  it('hands an insert to insertWaypoint when given, so the active leg can follow it', async () => {
    const EFHV = wp('EFHV');
    const insertWaypoint = jest.fn();
    const editPlan = jest.fn();
    const { editor, type } = setup([wp('EFHK'), wp('EFNU')], [EFHV], { insertWaypoint, editPlan });
    editor.handle(push);
    editor.handle(outer()); // the empty enroute line, in front of EFNU
    editor.handle(inner());
    await type('EFHV');
    editor.handle(ENT);

    expect(insertWaypoint).toHaveBeenCalledWith(1, EFHV);
    expect(editPlan).not.toHaveBeenCalled();
  });

  it('replaces an existing waypoint', async () => {
    const { editor, type, plan } = setup([wp('EFHK'), wp('EFTU')], [wp('EFOU')]);
    editor.handle(push);
    editor.handle(outer('dec')); // wraps to the destination line
    editor.handle(inner());
    expect(editor.store.get().query).toBe('EFTU ');

    await type('EFOU');
    editor.handle(ENT);
    expect(plan()?.map((p) => p.ident)).toEqual(['EFHK', 'EFOU']);
  });

  it('asks which waypoint to use when several share the identifier', async () => {
    const database = [wp('ABC', 'First'), wp('ABC', 'Second')];
    const { editor, type, plan } = setup(null, database);
    editor.handle(push);
    editor.handle(inner());
    await type('ABC');

    editor.handle(ENT);
    expect(editor.store.get().popup).toBe('duplicate');

    editor.handle(outer()); // choose the second
    editor.handle(ENT); // back to the entry window with that waypoint
    expect(editor.store.get()).toMatchObject({ popup: 'waypoint', explicit: true });

    editor.handle(ENT);
    expect(plan()?.[0].name).toBe('Second');
  });

  it('backs out one step at a time with CLR, then closes the page', async () => {
    const { editor, type, closePage } = setup(null, [wp('ABC'), wp('ABC')]);
    editor.handle(push);
    editor.handle(inner());
    await type('ABC');
    editor.handle(ENT); // duplicate list

    editor.handle(CLR);
    expect(editor.store.get().popup).toBe('waypoint');
    editor.handle(CLR);
    expect(editor.store.get().popup).toBe('none');
    editor.handle(CLR);
    expect(closePage).toHaveBeenCalled();
  });

  it('ignores search results that arrive after the query changed', async () => {
    let resolveFirst: (r: NavPoint[]) => void = () => {};
    const editor = createFlightPlanEditor({
      getPlan: () => null,
      editPlan: jest.fn(),
      search: (ident) =>
        ident === 'A'
          ? new Promise((resolve) => (resolveFirst = resolve))
          : Promise.resolve([wp('B')]),
      closePage: jest.fn(),
    });
    editor.handle(push);
    editor.handle(inner()); // open
    editor.handle(inner()); // 'A' -> slow search
    editor.handle(inner()); // 'B' -> fast search
    await flush();
    resolveFirst([wp('A')]);
    await flush();
    expect(editor.store.get().results.map((r) => r.ident)).toEqual(['B']);
  });
});
