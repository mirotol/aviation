import { createStore } from '../core/store';
import { KeyId } from '../core/bezel';
import { InputRouter } from '../core/inputRouter';
import { deferredNavigation, SoftkeyMenuSystem } from '../core/softkeys';
import { createPfdMenus, PfdMenuActions } from './pfdMenus';
import { WindOption } from '../windData';

/**
 * Windows that open over the PFD: from the bezel keys, or from the Tmr/Ref, Nearest and ADF/DME
 * softkeys (Pilot's Guide 190-02177-00, Table 1-3). One shows at a time. PROC_APP is approach
 * loading, opened from the PROC key's Procedures window (5.8).
 */
export type PFDMenuMode =
  | 'SETUP'
  | 'DIRECT_TO'
  | 'FPL'
  | 'PROC'
  | 'PROC_APP'
  | 'TMR_REF'
  | 'NEAREST'
  | 'DME';

const MENU_KEYS: Partial<Record<KeyId, PFDMenuMode>> = {
  MENU: 'SETUP',
  DIRECT: 'DIRECT_TO',
  FPL: 'FPL',
  PROC: 'PROC',
};

export function createPfd(router: InputRouter, actions: PfdMenuActions = {}) {
  const store = createStore<{ menu: PFDMenuMode | null; windOption: WindOption }>({
    menu: null,
    // Off by default, as in the Working Title NXi; the guide doesn't say.
    windOption: 'OFF',
  });

  const toggleMenu = (mode: PFDMenuMode) =>
    store.set((s) => ({ menu: s.menu === mode ? null : mode }));
  const closeMenu = () => store.set({ menu: null });

  const setWindOption = (windOption: WindOption) => {
    store.set({ windOption });
    softkeys.refresh(); // the Wind softkey annunciators
  };

  const rootMenu = createPfdMenus(
    deferredNavigation(() => softkeys),
    {
      ...actions,
      setWindOption,
      windOption: () => store.get().windOption,
      // Pressing the softkey again closes its window (2.1, 2.2, 4.3, 5.3).
      toggleTimerRefs: () => toggleMenu('TMR_REF'),
      toggleNearest: () => toggleMenu('NEAREST'),
      toggleDmeTuning: () => toggleMenu('DME'),
    }
  );
  const softkeys = new SoftkeyMenuSystem(rootMenu);

  // Base input layer: whatever no open window handles.
  router.push((e) => {
    if (e.type === 'softkey') {
      softkeys.press(e.index);
      return true;
    }
    if (e.type === 'key' && MENU_KEYS[e.key]) {
      toggleMenu(MENU_KEYS[e.key]!);
      return true;
    }
    return false;
  });

  /** The bezel key whose window is open, for its annunciator. */
  const activeKey = (s = store.get()): KeyId | null => {
    if (s.menu === 'PROC_APP') return 'PROC';
    const entry = Object.entries(MENU_KEYS).find(([, mode]) => mode === s.menu);
    return entry ? (entry[0] as KeyId) : null;
  };

  return { store, softkeys, toggleMenu, closeMenu, activeKey, setWindOption };
}

export type Pfd = ReturnType<typeof createPfd>;
