import { createStore, Store } from '../core/store';
import { NavPoint } from '../../providers/WebSocketContext';
import { distanceNm } from './geo';

/**
 * The stored flight plans of the Flight Plan Catalog (Pilot's Guide 190-02177-00, 5.6 "Flight
 * Plan Storage", printed 195–197, Fig. 5-62).
 *
 * Confirmed by the guide:
 * - Up to 99 flight plans, numbered 1 through 99. Storing the active flight plan puts it in the
 *   next available position; Create New and Copy also use the first empty location.
 * - Activating a stored plan replaces the active flight plan with it. Inverting reverses the
 *   waypoint order of the plan that is activated; the stored plan is not changed.
 * - Each plan is listed by its name (comment), departure / destination, e.g. "KIXD / KMCI".
 * - Flight Plan Info: departure, destination, total distance, enroute safe altitude.
 *
 * Inferred:
 * - Stored plans survive a reload (the real unit keeps them in non-volatile memory); here they
 *   are kept in `localStorage`.
 * - Only waypoints are stored. Procedures aren't (the guide says altitude constraints aren't
 *   retained in stored plans, 5.7; loading procedures into stored plans isn't modelled).
 */
export const CATALOG_CAPACITY = 99;

export interface StoredFlightPlan {
  waypoints: readonly NavPoint[];
}

export interface FlightPlanCatalogState {
  /** One entry per storage location, index = flight plan number − 1; null is empty. */
  slots: readonly (StoredFlightPlan | null)[];
}

/** The subset of the Web Storage API the catalog uses, so tests can pass their own. */
export interface CatalogStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const CATALOG_STORAGE_KEY = 'g1000nxi.flightPlanCatalog';
const STORAGE_VERSION = 1;

export interface FlightPlanCatalogDeps {
  /** Where the catalog is kept; null keeps it in memory only. */
  storage?: CatalogStorage | null;
  /** Plans stored on first run, when the storage holds no catalog yet. */
  seed?: readonly (readonly NavPoint[])[];
}

/** How an empty departure or destination prints (Fig. 5-62). */
export const EMPTY_IDENT = '______';

/** The plan's name as the catalog lists it: "DEPARTURE / DESTINATION". */
export function flightPlanName(plan: StoredFlightPlan | null): string {
  const waypoints = plan?.waypoints ?? [];
  const departure = waypoints[0]?.ident ?? EMPTY_IDENT;
  const destination = waypoints.length >= 2 ? waypoints[waypoints.length - 1].ident : EMPTY_IDENT;
  return `${departure} / ${destination}`;
}

/** The sum of the plan's leg lengths, nautical miles. */
export function totalDistanceNm(waypoints: readonly NavPoint[]): number {
  let total = 0;
  for (let i = 1; i < waypoints.length; i++) total += distanceNm(waypoints[i - 1], waypoints[i]);
  return total;
}

/** The waypoints in reverse order, for Invert & Activate. */
export const invertWaypoints = (waypoints: readonly NavPoint[]): NavPoint[] =>
  [...waypoints].reverse();

const emptySlots = (): (StoredFlightPlan | null)[] => Array(CATALOG_CAPACITY).fill(null);

const isNavPoint = (value: unknown): value is NavPoint => {
  if (!value || typeof value !== 'object') return false;
  const p = value as Record<string, unknown>;
  return (
    typeof p.ident === 'string' &&
    typeof p.type === 'string' &&
    typeof p.latitude === 'number' &&
    typeof p.longitude === 'number'
  );
};

/** The stored slots, or null when nothing (or nothing readable) is stored. */
function load(storage: CatalogStorage): (StoredFlightPlan | null)[] | null {
  let raw: string | null;
  try {
    raw = storage.getItem(CATALOG_STORAGE_KEY);
  } catch {
    return null;
  }
  if (raw === null) return null;
  const slots = emptySlots();
  try {
    const parsed: unknown = JSON.parse(raw);
    const plans = (parsed as { plans?: unknown }).plans;
    if (!Array.isArray(plans)) return slots;
    for (const entry of plans as unknown[]) {
      const { number, waypoints } = (entry ?? {}) as { number?: unknown; waypoints?: unknown };
      if (
        typeof number === 'number' &&
        Number.isInteger(number) &&
        number >= 1 &&
        number <= CATALOG_CAPACITY &&
        Array.isArray(waypoints) &&
        waypoints.length > 0 &&
        waypoints.every(isNavPoint)
      ) {
        slots[number - 1] = { waypoints };
      }
    }
  } catch {
    // An unreadable catalog counts as an empty one; it is overwritten on the next change.
  }
  return slots;
}

function save(storage: CatalogStorage, slots: readonly (StoredFlightPlan | null)[]) {
  const plans = slots.flatMap((plan, i) =>
    plan ? [{ number: i + 1, waypoints: plan.waypoints }] : []
  );
  try {
    storage.setItem(CATALOG_STORAGE_KEY, JSON.stringify({ version: STORAGE_VERSION, plans }));
  } catch {
    // Storage full or unavailable: the catalog still works for this session.
  }
}

export function createFlightPlanCatalog(deps: FlightPlanCatalogDeps = {}) {
  const storage = deps.storage ?? null;
  let initial = storage ? load(storage) : null;
  if (!initial) {
    initial = emptySlots();
    (deps.seed ?? []).slice(0, CATALOG_CAPACITY).forEach((waypoints, i) => {
      if (waypoints.length > 0) initial![i] = { waypoints: [...waypoints] };
    });
    if (storage) save(storage, initial);
  }

  const store: Store<FlightPlanCatalogState> = createStore<FlightPlanCatalogState>({
    slots: initial,
  });

  const slots = () => store.get().slots;
  const write = (next: (StoredFlightPlan | null)[]) => {
    store.set({ slots: next });
    if (storage) save(storage, next);
  };
  const setSlot = (index: number, plan: StoredFlightPlan | null) => {
    const next = [...slots()];
    next[index] = plan;
    write(next);
  };

  /** The plan numbered `number` (1–99), or null for an empty location. */
  const get = (number: number): StoredFlightPlan | null => slots()[number - 1] ?? null;

  /** The number of the first empty storage location, or null when the catalog is full. */
  const firstEmpty = (): number | null => {
    const index = slots().indexOf(null);
    return index >= 0 ? index + 1 : null;
  };

  const used = () => slots().filter(Boolean).length;

  /**
   * Stores `waypoints` in the first empty location (Store Flight Plan, Copy). Returns its number,
   * or null when the plan is empty or the catalog full.
   */
  const add = (waypoints: readonly NavPoint[]): number | null => {
    const number = firstEmpty();
    if (number === null || waypoints.length === 0) return null;
    setSlot(number - 1, { waypoints: [...waypoints] });
    return number;
  };

  /** Copies plan `number` into the first empty location; returns the copy's number. */
  const copy = (number: number): number | null => {
    const plan = get(number);
    return plan ? add(plan.waypoints) : null;
  };

  /** Replaces plan `number`'s waypoints (editing); no waypoints empties the location. */
  const update = (number: number, waypoints: readonly NavPoint[]) => {
    if (number < 1 || number > CATALOG_CAPACITY) return;
    setSlot(number - 1, waypoints.length > 0 ? { waypoints: [...waypoints] } : null);
  };

  const remove = (number: number) => {
    if (get(number)) setSlot(number - 1, null);
  };

  const removeAll = () => write(emptySlots());

  /**
   * The waypoints to activate from plan `number`: a copy, reversed for Invert & Activate. The
   * stored plan itself is never changed.
   */
  const waypointsToActivate = (number: number, invert = false): NavPoint[] | null => {
    const plan = get(number);
    if (!plan) return null;
    return invert ? invertWaypoints(plan.waypoints) : [...plan.waypoints];
  };

  return {
    store,
    get,
    firstEmpty,
    used,
    add,
    copy,
    update,
    remove,
    removeAll,
    waypointsToActivate,
  };
}

export type FlightPlanCatalog = ReturnType<typeof createFlightPlanCatalog>;
