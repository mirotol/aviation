import { createStore } from '../core/store';
import { KeyId } from '../core/bezel';
import { InputRouter } from '../core/inputRouter';
import { menu, SoftkeyMenu, SoftkeyMenuSystem } from '../core/softkeys';

/** Windows that open over the PFD from the bezel keys. */
export type PFDMenuMode = 'SETUP' | 'DIRECT_TO' | 'FPL' | 'PROC';

const MENU_KEYS: Partial<Record<KeyId, PFDMenuMode>> = {
  MENU: 'SETUP',
  DIRECT: 'DIRECT_TO',
  FPL: 'FPL',
  PROC: 'PROC',
};

export function createPfd(router: InputRouter) {
  const store = createStore<{ menu: PFDMenuMode | null }>({ menu: null });

  const toggleMenu = (mode: PFDMenuMode) =>
    store.set((s) => ({ menu: s.menu === mode ? null : mode }));
  const closeMenu = () => store.set({ menu: null });

  // Softkey menus. Labels without actions are not implemented yet.
  const back = { label: 'BACK', action: () => softkeys.pop() };
  const alerts = { label: 'ALERTS' };

  const insetMenu: SoftkeyMenu = menu({
    0: { label: 'OFF', action: () => softkeys.pop() },
    1: { label: 'DCLTR' },
    2: { label: 'TRAFFIC' },
    3: { label: 'TOPO' },
    10: back,
    11: alerts,
  });

  const pfdMenu: SoftkeyMenu = menu({
    1: { label: 'METRIC' },
    2: { label: 'DFLTS' },
    10: back,
    11: alerts,
  });

  const rootMenu: SoftkeyMenu = menu({
    0: { label: 'INSET', action: () => softkeys.push(insetMenu) },
    5: { label: 'PFD', action: () => softkeys.push(pfdMenu) },
    11: alerts,
  });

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
