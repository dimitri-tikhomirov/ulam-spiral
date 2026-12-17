export function createStore(initialState) {
  let state = { ...initialState };
  const listeners = new Set();

  function get() {
    return state;
  }

  function set(patch) {
    const prevState = state;
    const nextState = { ...state, ...patch };

    let changed = false;
    const keys = Object.keys(nextState);
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      if (!Object.is(prevState[key], nextState[key])) {
        changed = true;
        break;
      }
    }

    if (!changed) return;

    state = nextState;
    for (const listener of listeners) {
      listener(state, prevState);
    }
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  return { get, set, subscribe };
}
