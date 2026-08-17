// Работает и в основном потоке, и в Web Worker: не обращается к document/window.

export function createEventBus() {
  const listeners = new Map(); // type -> Set<fn>

  function on(type, fn) {
    if (!listeners.has(type)) listeners.set(type, new Set());
    listeners.get(type).add(fn);
    return () => off(type, fn);
  }

  function off(type, fn) {
    listeners.get(type)?.delete(fn);
  }

  function once(type, fn) {
    const unsubscribe = on(type, (payload) => {
      unsubscribe();
      fn(payload);
    });
    return unsubscribe;
  }

  function emit(type, payload) {
    const set = listeners.get(type);
    if (!set || set.size === 0) return;
    for (const fn of [...set]) fn(payload);
  }

  function clear() {
    listeners.clear();
  }

  return { on, once, emit, clear };
}
