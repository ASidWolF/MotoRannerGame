// Сборка и платформенный адаптер под сайт (React 18 + Vite 4 и standalone HTML)
import { createBus } from './bus.js';
import { createStore } from './store.js';
import { createInput } from './input.js';
import { createSimulation } from './simulation.js';
import { createRenderer } from './renderer.js';
import { createAudio } from './audio.js';
import { getRepairCost, speedToKmh } from './profiles.js';

export function mountMotoRunner(target, options = {}) {
  const doc = typeof document !== 'undefined' ? document : null;
  const win = typeof window !== 'undefined' ? window : globalThis;
  const el = typeof target === 'string' && doc ? doc.querySelector(target) : target;
  if (!el) throw new Error('MotoRunnerGame: target not found');

  let canvas, container, createdCanvas = false;
  if (el.tagName === 'CANVAS' || (typeof el.getContext === 'function' && !el.appendChild)) {
    canvas = el;
    container = el.parentElement || null;
  } else {
    container = el;
    canvas = doc.createElement('canvas');
    canvas.style.display = 'block';
    canvas.style.position = 'absolute';
    canvas.style.touchAction = 'none';
    if (container.style && (!container.style.position || container.style.position === 'static')) {
      container.style.position = 'relative';
    }
    container.appendChild(canvas);
    createdCanvas = true;
  }

  // Атрибуты доступности и изоляции от вёрстки сайта
  canvas.tabIndex = canvas.tabIndex >= 0 ? canvas.tabIndex : 0;
  if (typeof canvas.setAttribute === 'function') {
    canvas.setAttribute('role', 'application');
    canvas.setAttribute('aria-label', 'Moto Runner');
  }
  if (canvas.style) {
    canvas.style.userSelect = 'none';
    canvas.style.webkitUserSelect = 'none';
    canvas.style.webkitTouchCallout = 'none';
    canvas.style.outline = 'none';
  }

  const bus = createBus();
  const store = createStore({
    bus,
    storageKey: options.storageKey || 'motoRecs',
    locale: options.locale || 'ru',
    muted: options.muted
  });
  const sim = createSimulation({ bus, store });
  const renderer = createRenderer({ canvas, container, store, bus, doc, win });
  const input = createInput({
    canvas,
    container,
    bus,
    doc,
    win,
    focusScoped: Boolean(options.focusScoped)
  });
  const audio = createAudio({ bus, muted: store.isMuted() });

  let destroyed = false;
  let rafId = 0;
  let last = 0;
  let smoothDt = 1 / 60;
  let dirty = true;

  const unsubs = [
    bus.on('ui_mute_toggle', () => store.setMuted(!store.isMuted())),
    bus.on('screen_changed', () => { dirty = true; }),
    bus.on('locale_changed', () => { dirty = true; }),
    bus.on('mute_changed', () => { dirty = true; }),
    bus.on('record_saved', () => { dirty = true; }),
    bus.on('garage_changed', () => { dirty = true; }),
    bus.on('garage_ui_dirty', () => { dirty = true; }),
    bus.on('renderer_resized', () => { dirty = true; }),
    bus.on('app_hidden', () => {
      last = 0;
      smoothDt = 1 / 60;
      dirty = true;
    })
  ];

  if (typeof options.onGameOver === 'function') unsubs.push(bus.on('game_over', options.onGameOver));
  if (typeof options.onScore === 'function') unsubs.push(bus.on('score_changed', p => options.onScore(p.score)));
  if (typeof options.onStateChange === 'function') unsubs.push(bus.on('screen_changed', options.onStateChange));
  if (typeof options.onGarageChange === 'function') unsubs.push(bus.on('garage_changed', options.onGarageChange));

  const pauseOnBlur = options.pauseOnBlur !== false;
  const onBlur = () => {
    if (pauseOnBlur && store.getScreen() === 'play') {
      bus.emit('ui_pause');
    }
  };
  if (pauseOnBlur && win && typeof win.addEventListener === 'function') {
    win.addEventListener('blur', onBlur);
  }

  let io = null;
  if (typeof IntersectionObserver !== 'undefined' && container) {
    io = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.intersectionRatio < 0.15 && store.getScreen() === 'play') {
          bus.emit('ui_pause');
        }
      }
    }, { threshold: [0, 0.15, 0.5] });
    io.observe(container);
  }

  function loop(ts) {
    if (destroyed) return;
    const rawDt = last ? (ts - last) / 1000 : 1 / 60;
    last = ts;
    const clamped = (rawDt > 0.1 || rawDt <= 0) ? (1 / 60) : Math.min(0.05, Math.max(0.001, rawDt));
    smoothDt = smoothDt * 0.8 + clamped * 0.2;
    const dt = smoothDt;

    if (store.getScreen() === 'play') {
      if (dt > 0.022) {
        sim.update(dt * 0.5);
        if (store.getScreen() === 'play') sim.update(dt * 0.5);
      } else {
        sim.update(dt);
      }
      renderer.render();
      dirty = false;
    } else if (dirty) {
      renderer.render();
      dirty = false;
    }
    rafId = requestAnimationFrame(loop);
  }
  rafId = requestAnimationFrame(loop);

  function toggleFullscreen() {
    if (!doc) return Promise.resolve(false);
    const fsTarget = container || canvas;
    if (doc.fullscreenElement) {
      if (typeof doc.exitFullscreen === 'function') {
        return Promise.resolve(doc.exitFullscreen()).then(() => true).catch(() => false);
      }
      return Promise.resolve(false);
    }
    if (fsTarget && typeof fsTarget.requestFullscreen === 'function') {
      return Promise.resolve(fsTarget.requestFullscreen()).then(() => true).catch(() => false);
    }
    return Promise.resolve(false);
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    if (rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
    if (io) io.disconnect();
    if (pauseOnBlur && win && typeof win.removeEventListener === 'function') {
      win.removeEventListener('blur', onBlur);
    }
    for (const u of unsubs) u();
    audio.destroy();
    input.destroy();
    renderer.destroy();
    sim.destroy();
    bus.clear();
    if (canvas.dataset) delete canvas.dataset.motoMounted;
    if (createdCanvas && canvas.parentNode) canvas.parentNode.removeChild(canvas);
  }

  return {
    start: opts => { last = 0; smoothDt = 1 / 60; dirty = true; return sim.start(opts); },
    pause: () => bus.emit('ui_pause'),
    resume: () => { last = 0; smoothDt = 1 / 60; dirty = true; bus.emit('ui_resume'); },
    nextLevel: () => { last = 0; smoothDt = 1 / 60; dirty = true; bus.emit('ui_next_level'); },
    openGarage: () => bus.emit('ui_garage'),
    getGarage: () => store.getGarage(),
    buyBike: id => store.buyBike(id),
    selectBike: id => store.selectBike(id),
    upgradeBike: (id, stat) => store.upgradeBike(id, stat),
    repairBike: id => {
      const targetId = id || store.getSelectedBikeId();
      const r = store.repairBike(targetId);
      const S = store.getRun();
      if (r.ok && S && S.bikeId === targetId) {
        S.hp = r.hp;
        S.lowHpWarned = false;
      }
      return r;
    },
    setLocale: lang => store.setLocale(lang),
    isMuted: () => store.isMuted(),
    setMuted: val => store.setMuted(val),
    toggleMute: () => store.setMuted(!store.isMuted()),
    toggleFullscreen,
    destroy,
    getState: () => {
      const S = store.getRun();
      const selId = store.getSelectedBikeId();
      const bikeHp = store.getBikeHp(selId);
      const bikeMaxHp = store.getBikeMaxHp(selId);
      return {
        state: store.getScreen(),
        locale: store.getLocale(),
        muted: store.isMuted(),
        score: S ? Math.floor(S.score) : 0,
        level: S ? S.lvl : store.getLevel(),
        campaignLevel: store.getLevel(),
        kmh: S ? speedToKmh(S.curSp) : 0,
        wanted: S ? S.wanted : 0,
        nitro: S ? Math.floor(S.nitro) : 0,
        hp: S ? Math.round(S.hp) : Math.round(bikeHp),
        hpMax: S ? S.hpMax : bikeMaxHp,
        repairCost: getRepairCost(selId, bikeHp, bikeMaxHp),
        money: store.getMoney(),
        bikeId: selId,
        runCash: S ? (S.runCash || 0) : 0,
        dist: S ? Math.floor(S.dist) : 0
      };
    },
    _debug: {
      bus, store, sim, renderer, input, audio,
      update: dt => sim.update(dt),
      drawPlay: () => renderer.render(),
      steer: dir => sim.steer(dir),
      useNitro: () => sim.useNitro(),
      getS: () => store.getRun(),
      getStateName: () => store.getScreen()
    }
  };
}
