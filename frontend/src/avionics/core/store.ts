import { useSyncExternalStore } from 'react';

/**
 * A minimal observable state container.
 *
 * Avionics state lives in plain TypeScript stores instead of React state, so that logic can be
 * unit-tested without rendering and so that components re-render only for the values they read.
 */
export interface Store<T> {
  get(): T;
  set(update: Partial<T> | ((state: T) => Partial<T>)): void;
  subscribe(listener: () => void): () => void;
}

export function createStore<T extends object>(initial: T): Store<T> {
  let state = initial;
  const listeners = new Set<() => void>();

  return {
    get: () => state,
    set(update) {
      const patch = typeof update === 'function' ? update(state) : update;
      const changed = (Object.keys(patch) as (keyof T)[]).some(
        (key) => !Object.is(patch[key], state[key])
      );
      if (!changed) return;
      state = { ...state, ...patch };
      listeners.forEach((listener) => listener());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/**
 * Subscribes a component to part of a store. The selector must return a stable value (a
 * primitive or an object already held in the state), never a newly created object, or React
 * will re-render forever.
 */
export function useStore<T, S>(store: Store<T>, selector: (state: T) => S): S {
  return useSyncExternalStore(
    store.subscribe,
    () => selector(store.get()),
    () => selector(store.get())
  );
}
