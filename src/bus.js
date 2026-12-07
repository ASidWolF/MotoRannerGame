// Коммутатор событий (n–n доставка без состояния и предметных вычислений)

export function createBus() {
  const map = new Map();

  function on(type, fn) {
    let list = map.get(type);
    if (!list) {
      list = [];
      map.set(type, list);
    }
    if (!list.includes(fn)) list.push(fn);
    return () => off(type, fn);
  }

  function off(type, fn) {
    const list = map.get(type);
    if (!list) return;
    const idx = list.indexOf(fn);
    if (idx >= 0) list.splice(idx, 1);
  }

  function emit(type, payload) {
    const list = map.get(type);
    if (!list || list.length === 0) return;
    const snap = list.slice();
    for (let i = 0; i < snap.length; i++) {
      snap[i](payload);
    }
  }

  function clear() {
    map.clear();
  }

  return { on, off, emit, clear };
}
