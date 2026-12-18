import { createStore } from '../core/store';
import { BezelEvent, isKey } from '../core/bezel';

/**
 * The Page Menu of an MFD page and the OK/CANCEL confirmation windows its options open.
 *
 * Confirmed by the guide (190-02177-00, the 5.6 flight-plan procedures, printed 195–197, and the
 * Section 8 page-menu procedures):
 * - The MENU key opens the page's Page Menu; the large FMS knob highlights an option and ENT
 *   selects it.
 * - A confirmation window opens with OK highlighted. ENT on OK carries out the request; CLR, or
 *   ENT on CANCEL, cancels it.
 *
 * Inferred:
 * - The small FMS knob moves the highlight too. It stops at the first and last options and skips
 *   options that aren't available now (they are shown dimmed). CLR or MENU closes the menu.
 * - Either FMS knob moves between OK and CANCEL.
 * - While the menu or a window is open it keeps the FMS knob and ENT/CLR to itself.
 */
export interface PageMenuOption {
  label: string;
  /** False dims the option: it can't be highlighted or selected now. */
  enabled: boolean;
  select(): void;
}

export interface PageMenuState {
  /** The highlighted option, or null with the menu closed. */
  index: number | null;
}

const firstEnabled = (options: readonly PageMenuOption[], from: number, step: number) => {
  for (let i = from; i >= 0 && i < options.length; i += step) {
    if (options[i].enabled) return i;
  }
  return null;
};

export function createPageMenu(options: () => readonly PageMenuOption[]) {
  const store = createStore<PageMenuState>({ index: null });

  /** MENU: opens the menu with the first available option highlighted (if any is available). */
  const open = () => {
    const list = options();
    if (list.length === 0) return;
    store.set({ index: firstEnabled(list, 0, 1) ?? 0 });
  };
  const close = () => store.set({ index: null });
  const isOpen = () => store.get().index !== null;

  const handle = (e: BezelEvent): boolean => {
    const { index } = store.get();
    if (index === null) {
      if (!isKey(e, 'MENU')) return false;
      open();
      return true;
    }
    const list = options();
    if (e.type === 'knobTurn' && e.knob === 'FMS') {
      const step = e.dir === 'inc' ? 1 : -1;
      const next = firstEnabled(list, index + step, step);
      if (next !== null) store.set({ index: next });
      return true;
    }
    if (isKey(e, 'ENT')) {
      const option = list[index];
      if (!option?.enabled) return true;
      close();
      option.select();
      return true;
    }
    if (isKey(e, 'CLR') || isKey(e, 'MENU')) {
      close();
      return true;
    }
    return e.type === 'knobPush' && e.knob === 'FMS';
  };

  return { store, options, open, close, isOpen, handle };
}

export type PageMenu = ReturnType<typeof createPageMenu>;

export interface ConfirmState {
  /** The question, e.g. "Delete flight plan 3?"; null with no window open. */
  message: string | null;
  /** True while OK is highlighted, false on CANCEL. */
  ok: boolean;
  /** The two choices' labels: OK and CANCEL unless the request names its own. */
  labels: ConfirmLabels;
}

export interface ConfirmLabels {
  ok: string;
  cancel: string;
}

const OK_CANCEL: ConfirmLabels = { ok: 'OK', cancel: 'CANCEL' };

/** An OK/CANCEL confirmation window (some requests name the two choices differently). */
export function createConfirm() {
  const store = createStore<ConfirmState>({ message: null, ok: true, labels: OK_CANCEL });
  let onOk: (() => void) | null = null;

  const ask = (message: string, action: () => void, labels: ConfirmLabels = OK_CANCEL) => {
    onOk = action;
    store.set({ message, ok: true, labels });
  };
  const close = () => {
    onOk = null;
    store.set({ message: null, ok: true, labels: OK_CANCEL });
  };
  const isOpen = () => store.get().message !== null;

  const handle = (e: BezelEvent): boolean => {
    const s = store.get();
    if (s.message === null) return false;
    if (e.type === 'knobTurn' && e.knob === 'FMS') {
      store.set({ ok: e.dir === 'dec' });
      return true;
    }
    if (isKey(e, 'ENT')) {
      const action = s.ok ? onOk : null;
      close();
      action?.();
      return true;
    }
    if (isKey(e, 'CLR')) {
      close();
      return true;
    }
    // Everything else on the MFD bezel waits for an answer, except the softkeys and page keys.
    return e.type === 'knobPush' && e.knob === 'FMS';
  };

  return { store, ask, close, isOpen, handle };
}

export type Confirm = ReturnType<typeof createConfirm>;
