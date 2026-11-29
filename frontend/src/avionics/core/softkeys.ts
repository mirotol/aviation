import { createStore, Store } from './store';

export const SOFTKEY_COUNT = 12;

export interface Softkey {
  label: string;
  /** Called when the bezel button under this label is pressed. */
  action?: () => void;
}

/** Exactly 12 slots, left to right. `null` is an unlabelled, inactive key. */
export type SoftkeyMenu = readonly (Softkey | null)[];

/** Builds a 12-slot menu from a sparse slot map, e.g. `{ 0: {...}, 11: {...} }`. */
export function menu(slots: Record<number, Softkey>): SoftkeyMenu {
  return Array.from({ length: SOFTKEY_COUNT }, (_, i) => slots[i] ?? null);
}

export const EMPTY_MENU: SoftkeyMenu = menu({});

interface SoftkeyState {
  /** Sub-menus pushed on top of the root menu; the last one is shown. */
  stack: readonly SoftkeyMenu[];
  /** The menu currently shown on the display. */
  visible: SoftkeyMenu;
}

/**
 * The softkey menus of one display.
 *
 * The root menu comes from a function (on the MFD it depends on the current page), and sub-menus
 * are pushed on top of it. Call `refresh()` whenever the root menu's inputs change.
 */
export class SoftkeyMenuSystem {
  readonly store: Store<SoftkeyState>;

  constructor(private readonly getRoot: () => SoftkeyMenu) {
    this.store = createStore<SoftkeyState>({ stack: [], visible: getRoot() });
  }

  push(m: SoftkeyMenu) {
    const stack = [...this.store.get().stack, m];
    this.store.set({ stack, visible: m });
  }

  pop() {
    const stack = this.store.get().stack.slice(0, -1);
    this.store.set({ stack, visible: stack[stack.length - 1] ?? this.getRoot() });
  }

  reset() {
    this.store.set({ stack: [], visible: this.getRoot() });
  }

  refresh() {
    const { stack } = this.store.get();
    if (stack.length === 0) this.store.set({ visible: this.getRoot() });
  }

  press(index: number) {
    this.store.get().visible[index]?.action?.();
  }
}
