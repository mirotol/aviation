import { createStore, Store } from './store';

export const SOFTKEY_COUNT = 12;

export interface Softkey {
  label: string;
  /** Called when the bezel button under this label is pressed. */
  action?: () => void;
  /** Lights the softkey's green annunciator (a mode that is on, e.g. OBS). */
  on?: boolean;
  /**
   * The chosen option of a softkey that steps through several (e.g. Detail: All, 3, 2, 1), shown
   * under the label (Pilot's Guide 1.4, "Softkey Function").
   */
  value?: string;
}

/** Exactly 12 slots, left to right. `null` is an unlabelled, inactive key. */
export type SoftkeyMenu = readonly (Softkey | null)[];

/** Builds a 12-slot menu from a sparse slot map, e.g. `{ 0: {...}, 11: {...} }`. */
export function menu(slots: Record<number, Softkey>): SoftkeyMenu {
  return Array.from({ length: SOFTKEY_COUNT }, (_, i) => slots[i] ?? null);
}

export const EMPTY_MENU: SoftkeyMenu = menu({});

/**
 * A sub-menu, or a function that builds it. A builder is called again on `refresh()`, so a
 * sub-menu can show state (e.g. which wind option is selected) in its annunciators.
 */
export type MenuSource = SoftkeyMenu | (() => SoftkeyMenu);

const build = (source: MenuSource): SoftkeyMenu =>
  typeof source === 'function' ? source() : source;

/** What softkey actions can do to the menu system they belong to. */
export interface MenuNavigation {
  push(m: MenuSource): void;
  pop(): void;
  reset(): void;
}

/**
 * Navigation that forwards to a menu system created later. Menus are built before the system
 * that shows them (it needs the root menu), so their actions can't hold the system directly.
 */
export function deferredNavigation(system: () => SoftkeyMenuSystem): MenuNavigation {
  return {
    push: (m) => system().push(m),
    pop: () => system().pop(),
    reset: () => system().reset(),
  };
}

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
 * are pushed on top of it. Call `refresh()` whenever the inputs of the root menu, or of a sub-menu
 * pushed as a builder, change.
 */
export class SoftkeyMenuSystem {
  readonly store: Store<SoftkeyState>;
  /** What was pushed, parallel to `stack`, so builders can be rebuilt. */
  private sources: MenuSource[] = [];

  constructor(private readonly getRoot: () => SoftkeyMenu) {
    this.store = createStore<SoftkeyState>({ stack: [], visible: getRoot() });
  }

  push(source: MenuSource) {
    const m = build(source);
    this.sources = [...this.sources, source];
    this.store.set({ stack: [...this.store.get().stack, m], visible: m });
  }

  pop() {
    this.sources = this.sources.slice(0, -1);
    this.store.set({ stack: this.store.get().stack.slice(0, -1) });
    this.refresh(); // what's under it may have changed while it was covered
  }

  reset() {
    this.sources = [];
    this.store.set({ stack: [], visible: this.getRoot() });
  }

  /** Rebuilds the visible menu: the root, or the top sub-menu if it was pushed as a builder. */
  refresh() {
    const top = this.sources[this.sources.length - 1];
    const stack = this.store.get().stack;
    if (top === undefined) {
      this.store.set({ visible: this.getRoot() });
    } else if (typeof top === 'function') {
      const m = top();
      this.store.set({ stack: [...stack.slice(0, -1), m], visible: m });
    } else {
      this.store.set({ visible: stack[stack.length - 1] });
    }
  }

  press(index: number) {
    this.store.get().visible[index]?.action?.();
  }
}
