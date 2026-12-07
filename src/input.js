// Датчик ввода: фиксирует указатель, клавиатуру и видимость вкладки, шлёт события в bus
import { VIEW } from './profiles.js';

export function createInput({ canvas, container = null, bus, doc = null, win = null, focusScoped = false }) {
  const d = doc || (typeof document !== 'undefined' ? document : null);
  const w = win || (typeof window !== 'undefined' ? window : globalThis);
  let pStart = null;

  function toLogical(e) {
    const r = canvas.getBoundingClientRect();
    if (!r || r.width <= 0 || r.height <= 0) {
      return { x: VIEW.W / 2, y: VIEW.H / 2 };
    }
    return {
      x: (e.clientX - r.left) * VIEW.W / r.width,
      y: (e.clientY - r.top) * VIEW.H / r.height
    };
  }

  function onPointerDown(e) {
    if (canvas && typeof canvas.focus === 'function') {
      try { canvas.focus({ preventScroll: true }); } catch (_) {}
    }
    if (canvas && typeof canvas.setPointerCapture === 'function' && e && e.pointerId !== undefined) {
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    }
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    pStart = toLogical(e);
  }

  function onPointerUp(e) {
    if (!pStart) return;
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    const end = toLogical(e);
    const dx = end.x - pStart.x;
    const dy = end.y - pStart.y;
    if (Math.hypot(dx, dy) > 28) {
      if (Math.abs(dy) > Math.abs(dx) && dy < -28) {
        bus.emit('input_nitro');
      } else if (Math.abs(dx) > 28) {
        bus.emit('input_steer', { dir: dx > 0 ? 1 : -1 });
      }
    } else {
      bus.emit('input_press', { x: pStart.x, y: pStart.y });
    }
    pStart = null;
  }

  function onPointerCancel() {
    pStart = null;
  }

  function onKeyDown(e) {
    if (!e || e.repeat) return;
    if (focusScoped && d) {
      const active = d.activeElement;
      const inContainer = container && typeof container.contains === 'function' && container.contains(active);
      if (active !== canvas && !inContainer) return;
    }

    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      bus.emit('input_pause_toggle');
      return;
    }
    if (e.key === 'm' || e.key === 'M' || e.key === 'ь' || e.key === 'Ь') {
      bus.emit('ui_mute_toggle');
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      if (e.key === 'ArrowLeft' && typeof e.preventDefault === 'function') e.preventDefault();
      bus.emit('input_steer', { dir: -1 });
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      if (e.key === 'ArrowRight' && typeof e.preventDefault === 'function') e.preventDefault();
      bus.emit('input_steer', { dir: 1 });
    } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') {
      if ((e.key === 'ArrowUp' || e.key === ' ') && typeof e.preventDefault === 'function') e.preventDefault();
      bus.emit('input_nitro');
    } else if (e.key === 'Enter') {
      bus.emit('input_confirm');
    }
  }

  function onVisChange() {
    if (d && d.hidden) bus.emit('app_hidden');
  }

  if (canvas && canvas.addEventListener) {
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerCancel);
  }
  if (w && w.addEventListener) w.addEventListener('keydown', onKeyDown);
  if (d && d.addEventListener) d.addEventListener('visibilitychange', onVisChange);

  function destroy() {
    if (canvas && canvas.removeEventListener) {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
    }
    if (w && w.removeEventListener) w.removeEventListener('keydown', onKeyDown);
    if (d && d.removeEventListener) d.removeEventListener('visibilitychange', onVisChange);
  }

  return { destroy };
}
