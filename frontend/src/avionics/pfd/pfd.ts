import { createStore } from '../core/store';
import { KeyId } from '../core/bezel';
import { InputRouter } from '../core/inputRouter';
import { deferredNavigation, SoftkeyMenuSystem } from '../core/softkeys';
import { createPfdMenus, PfdMenuActions } from './pfdMenus';

/** Windows that open over the PFD from the bezel keys. */
export type PFDMenuMode = 'SETUP' | 'DIRECT_TO' | 'FPL' | 'PROC';

const MENU_KEYS: Partial<Record<KeyId, PFDMenuMode>> = {
  MENU: 'SETUP',
  DIRECT: 'DIRECT_TO',
  FPL: 'FPL',
  PROC: 'PROC',
};

export function createPfd(router: InputRouter, actions: PfdMenuActions = {}) {
  const store = createStore<{ menu: PFDMenuMode | null }>({ menu: null });

  const toggleMenu = (mode: PFDMenuMode) =>
    store.set((s) => ({ menu: s.menu === mode ? null : mode }));
  const closeMenu = () => store.set({ menu: null });

  const rootMenu = createPfdMenus(
    deferredNavigation(() => softkeys),
    actions
  );
  const softkeys = new SoftkeyMenuSystem(() => rootMenu);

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
    const entry = Object.entries(MENU_KEYS).find(([, mode]) => mode === s.menu);
    return entry ? (entry[0] as KeyId) : null;
  };

  return { store, softkeys, toggleMenu, closeMenu, activeKey };
}

export type Pfd = ReturnType<typeof createPfd>;
