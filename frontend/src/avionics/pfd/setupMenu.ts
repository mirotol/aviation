import { createStore } from '../core/store';
import { BezelEvent, Direction, isKey, isKnobTurn } from '../core/bezel';
import { DisplayMode, DisplaySettings } from '../displaySettings';

/** Fields of the PFD Setup Menu that the FMS cursor can select. */
export type SetupMenuField = 'PFD_MODE' | 'PFD_BRIGHT' | 'MFD_MODE' | 'MFD_BRIGHT';

const FIELDS: readonly SetupMenuField[] = ['PFD_MODE', 'PFD_BRIGHT', 'MFD_MODE', 'MFD_BRIGHT'];

/**
 * Next selectable field in the given direction. Brightness fields are skipped while their display
 * is in AUTO mode, since the level can only be set manually.
 */
export function nextField(
  current: SetupMenuField,
  dir: Direction,
  pfdMode: DisplayMode,
  mfdMode: DisplayMode
): SetupMenuField {
  const available = FIELDS.filter(
    (f) =>
      !(f === 'PFD_BRIGHT' && pfdMode === 'AUTO') && !(f === 'MFD_BRIGHT' && mfdMode === 'AUTO')
  );
  const step = dir === 'inc' ? 1 : -1;
  let index = FIELDS.indexOf(current);
  for (let i = 0; i < FIELDS.length; i++) {
    index = (index + step + FIELDS.length) % FIELDS.length;
    if (available.includes(FIELDS[index])) return FIELDS[index];
  }
  return current;
}

/** Input handling for the PFD Setup Menu window (opened with the PFD MENU key). */
export function createSetupMenu(settings: DisplaySettings, close: () => void) {
  const store = createStore<{ focus: SetupMenuField }>({ focus: 'PFD_MODE' });

  const handle = (e: BezelEvent): boolean => {
    if (isKey(e, 'CLR') || isKey(e, 'ENT')) {
      close();
      return true;
    }
    if (isKnobTurn(e, 'FMS', 'outer')) {
      const { PFD, MFD } = settings.store.get();
      store.set((s) => ({ focus: nextField(s.focus, e.dir, PFD.mode, MFD.mode) }));
      return true;
    }
    if (isKnobTurn(e, 'FMS', 'inner')) {
      const delta = e.dir === 'inc' ? 1 : -1;
      switch (store.get().focus) {
        case 'PFD_MODE':
          settings.toggleMode('PFD');
          break;
        case 'PFD_BRIGHT':
          settings.adjustLevel('PFD', delta);
          break;
        case 'MFD_MODE':
          settings.toggleMode('MFD');
          break;
        case 'MFD_BRIGHT':
          settings.adjustLevel('MFD', delta);
          break;
      }
      return true;
    }
    return false;
  };

  return { store, handle };
}
