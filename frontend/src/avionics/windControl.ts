import { createStore, Store } from './core/store';
import { FlightSnapshot, WindSetting } from '../providers/WebSocketContext';

export type { WindSetting };
export type WindPreset = WindSetting['preset'];

/**
 * The simulator's wind, chosen in the docked control bar. It is a simulator setting, not part of
 * the avionics: the backend keeps it and reports it in every snapshot (`simulator.wind`), and the
 * control bar sends changes as /app/wind. Nothing in the avionics reads it; the PFD works the wind
 * out from its own sensors, as the real G1000 does.
 *
 * Directions are where the wind blows FROM, in degrees, in the same reference as the heading (the
 * simulator has no magnetic variation). While a change is on its way, `pending` holds it, so the
 * selector doesn't jump back for a frame.
 */
export const WIND_PRESETS: readonly { preset: WindPreset; label: string; description: string }[] = [
  { preset: 'CALM', label: 'Calm', description: 'No wind' },
  {
    preset: 'LIGHT',
    label: 'Light',
    description: '240° at 8 kt at the surface, veering to 270° at 20 kt by 6,000 ft',
  },
  {
    preset: 'STRONG',
    label: 'Strong',
    description: '250° at 15 kt at the surface, veering to 280° at 40 kt by 6,000 ft',
  },
  {
    preset: 'SHEAR',
    label: 'Shear',
    description: '270° at 5 kt up to 2,700 ft, shearing to 270° at 25 kt by 3,200 ft',
  },
  { preset: 'CUSTOM', label: 'Custom', description: 'One direction and speed at all altitudes' },
];

export const MAX_WIND_SPEED_KT = 99;

/** What the custom fields show before a custom wind has been set. */
export const DEFAULT_CUSTOM_WIND = { direction: 270, speed: 20 } as const;

/** The custom wind's fields, as typed. */
export interface CustomWindFields {
  direction: string;
  speed: string;
}

export type CustomWindResult =
  | { ok: true; setting: WindSetting }
  | { ok: false; field: keyof CustomWindFields; error: string };

/** Checks the custom fields: a whole-degree direction 0–360 and whole knots 0–99. */
export function parseCustomWind(fields: CustomWindFields): CustomWindResult {
  const direction = fields.direction.trim();
  if (!/^\d{1,3}$/.test(direction) || Number(direction) > 360) {
    return { ok: false, field: 'direction', error: 'Direction must be 0–360°' };
  }
  const speed = fields.speed.trim();
  if (!/^\d{1,2}$/.test(speed) || Number(speed) > MAX_WIND_SPEED_KT) {
    return { ok: false, field: 'speed', error: `Speed must be 0–${MAX_WIND_SPEED_KT} kt` };
  }
  return {
    ok: true,
    setting: { preset: 'CUSTOM', direction: Number(direction), speed: Number(speed) },
  };
}

export function sameWind(a: WindSetting, b: WindSetting): boolean {
  if (a.preset !== b.preset) return false;
  return a.preset !== 'CUSTOM' || (a.direction === b.direction && a.speed === b.speed);
}

export interface WindControlState {
  pending: WindSetting | null;
  /** The custom fields while being edited; null shows the active custom wind (or the defaults). */
  draft: CustomWindFields | null;
  /** Why the custom wind wasn't sent, and which field is wrong. */
  error: { field: keyof CustomWindFields; message: string } | null;
}

export interface WindControlDeps {
  telemetry: Store<{ snapshot: FlightSnapshot | null }>;
  /** Sends a command; false when there is no connection. */
  send: (destination: string, body: unknown) => boolean;
}

export function createWindControl({ telemetry, send }: WindControlDeps) {
  const store = createStore<WindControlState>({ pending: null, draft: null, error: null });

  /** The aircraft's reported wind setting, or null for a recorded flight (which has none). */
  const reported = (): WindSetting | null => telemetry.get().snapshot?.simulator?.wind ?? null;

  /** The selected wind: the one being sent, or the aircraft's. */
  const active = (): WindSetting | null => store.get().pending ?? reported();

  /** What the custom fields show. */
  const customFields = (): CustomWindFields => {
    const { draft } = store.get();
    if (draft) return draft;
    const current = active();
    const custom =
      current?.preset === 'CUSTOM' && current.direction !== null && current.speed !== null
        ? { direction: current.direction, speed: current.speed }
        : DEFAULT_CUSTOM_WIND;
    return { direction: String(custom.direction), speed: String(custom.speed) };
  };

  const apply = (setting: WindSetting): boolean => {
    if (reported() === null) return false;
    if (!send('/app/wind', setting)) return false;
    store.set({ pending: setting, draft: null, error: null });
    return true;
  };

  /** Sends the custom wind in the fields, or flags the field that's wrong. */
  const applyCustom = (): boolean => {
    if (reported() === null) return false;
    const result = parseCustomWind(customFields());
    if (!result.ok) {
      store.set({ error: { field: result.field, message: result.error } });
      return false;
    }
    return apply(result.setting);
  };

  /** Picks a preset; Custom sends the custom fields' wind. */
  const selectPreset = (preset: WindPreset): boolean =>
    preset === 'CUSTOM' ? applyCustom() : apply({ preset, direction: null, speed: null });

  /** Edits a custom field. Nothing is sent until {@link applyCustom}. */
  const editCustom = (field: keyof CustomWindFields, text: string) => {
    store.set({ draft: { ...customFields(), [field]: text }, error: null });
  };

  // The change has arrived once the aircraft reports it (or the aircraft is gone).
  telemetry.subscribe(() => {
    const { pending } = store.get();
    if (pending === null) return;
    const actual = reported();
    if (actual === null || sameWind(actual, pending)) store.set({ pending: null });
  });

  return { store, reported, active, customFields, selectPreset, editCustom, applyCustom };
}

export type WindControl = ReturnType<typeof createWindControl>;
