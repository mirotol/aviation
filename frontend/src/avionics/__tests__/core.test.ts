import { createStore } from '../core/store';
import { InputRouter } from '../core/inputRouter';
import { menu, SoftkeyMenuSystem, SOFTKEY_COUNT } from '../core/softkeys';
import { BezelEvent } from '../core/bezel';

const ent: BezelEvent = { type: 'key', display: 'MFD', key: 'ENT' };

describe('createStore', () => {
  it('notifies subscribers only when a value changes', () => {
    const store = createStore({ a: 1, b: 'x' });
    const listener = jest.fn();
    store.subscribe(listener);

    store.set({ a: 1 });
    expect(listener).not.toHaveBeenCalled();

    store.set((s) => ({ a: s.a + 1 }));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.get()).toEqual({ a: 2, b: 'x' });
  });

  it('stops notifying after unsubscribe', () => {
    const store = createStore({ a: 1 });
    const listener = jest.fn();
    const unsubscribe = store.subscribe(listener);
    unsubscribe();
    store.set({ a: 2 });
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('InputRouter', () => {
  it('offers events to the topmost layer first', () => {
    const router = new InputRouter();
    const calls: string[] = [];
    router.push(() => (calls.push('base'), true));
    router.push(() => (calls.push('top'), true));

    expect(router.dispatch(ent)).toBe(true);
    expect(calls).toEqual(['top']);
  });

  it('falls through layers that do not handle the event', () => {
    const router = new InputRouter();
    const base = jest.fn(() => true);
    router.push(base);
    router.push(() => false);

    router.dispatch(ent);
    expect(base).toHaveBeenCalledWith(ent);
  });

  it('removes a layer with the returned function', () => {
    const router = new InputRouter();
    const top = jest.fn(() => true);
    const remove = router.push(top);
    remove();
    expect(router.dispatch(ent)).toBe(false);
    expect(top).not.toHaveBeenCalled();
  });
});

describe('SoftkeyMenuSystem', () => {
  const root = menu({ 0: { label: 'ROOT' } });
  const sub = menu({ 10: { label: 'BACK' } });

  it('builds 12-slot menus from sparse slots', () => {
    expect(root).toHaveLength(SOFTKEY_COUNT);
    expect(root[0]?.label).toBe('ROOT');
    expect(root[11]).toBeNull();
  });

  it('shows pushed menus and returns to the root on pop', () => {
    const system = new SoftkeyMenuSystem(() => root);
    system.push(sub);
    expect(system.store.get().visible).toBe(sub);
    system.pop();
    expect(system.store.get().visible).toBe(root);
  });

  it('runs the action of the pressed slot', () => {
    const action = jest.fn();
    const system = new SoftkeyMenuSystem(() => menu({ 3: { label: 'X', action } }));
    system.press(3);
    system.press(4);
    expect(action).toHaveBeenCalledTimes(1);
  });

  it('refreshes the root only when no sub-menu is open', () => {
    let current = root;
    const system = new SoftkeyMenuSystem(() => current);
    const other = menu({ 1: { label: 'OTHER' } });

    system.push(sub);
    current = other;
    system.refresh();
    expect(system.store.get().visible).toBe(sub);

    system.pop();
    expect(system.store.get().visible).toBe(other);
  });
});
