export type Listener<S> = (state: S) => void;

export interface Store<S> {
  getState(): S;
  setState(partial: Partial<S>): void;
  /** Returns a function that removes the listener. */
  subscribe(fn: Listener<S>): () => void;
}

/** Tiny observable store: components subscribe and re-render on change. */
export function createStore<S extends object>(initialState: S): Store<S> {
  let state = initialState;
  const listeners = new Set<Listener<S>>();

  return {
    getState: () => state,
    setState(partial) {
      state = { ...state, ...partial };
      listeners.forEach((fn) => fn(state));
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
  };
}
