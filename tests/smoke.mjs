import assert from 'node:assert/strict';
import { createBus } from '../src/bus.js';
import { createStore } from '../src/store.js';
import { createInput } from '../src/input.js';
import { createSpriteBank } from '../src/sprites.js';
import { createAudio } from '../src/audio.js';
import { mountMotoRunner } from '../src/engine.js';
import {
  BIKES, BIKE_BRANCHES, UPGRADE_KEYS, UPGRADE_MAX,
  COIN_VALUE, COIN_TIERS, getCoinTierReward, getUpgradeCost, formatMoney,
  getRepairCost, speedToKmh, kmhToPx, goalMeters,
  getBikeById, getBikesByBranch, getEffectiveBikeStats, calcLevelPayout
} from '../src/profiles.js';

// 1. Тест коммутатора (bus)
{
  const bus = createBus();
  const seen = [];
  let unsubA;
  unsubA = bus.on('ping', x => {
    seen.push('A:' + x);
    unsubA(); // отписка прямо во время emit
  });
  bus.on('ping', x => seen.push('B:' + x));

  bus.emit('ping', 1);
  bus.emit('ping', 2);
  assert.deepEqual(seen, ['A:1', 'B:1', 'B:2'], 'bus: безопасная отписка во время emit');
  bus.clear();
}

// 2. Тест хранилища (store)
{
  const bus = createBus();
  const mem = new Map();
  const mockStorage = {
    getItem: k => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, v)
  };
  const store = createStore({ bus, storageKey: 'testRecs', storage: mockStorage });
  const transitions = [];
  bus.on('screen_changed', e => transitions.push(e));

  store.setScreen('play');
  store.setScreen('play'); // повтор не должен слать событие
  store.setScreen('over');
  assert.deepEqual(transitions, [
    { screen: 'play', prev: 'menu' },
    { screen: 'over', prev: 'play' }
  ]);

  for (let i = 1; i <= 12; i++) store.saveRecord(i * 100, 1, 'ПОЙМАН!');
  const recs = store.getRecords();
  assert.equal(recs.length, 10, 'store: обрезка топ-10');
  assert.equal(recs[0].s, 1200, 'store: сортировка по убыванию');
  assert.equal(recs[9].s, 300);
}

// 3. Тест датчика ввода (input)
{
  const bus = createBus();
  const canvasListeners = {};
  const winListeners = {};
  const docListeners = {};
  const mockCanvas = {
    addEventListener: (t, fn) => { canvasListeners[t] = fn; },
    removeEventListener: (t, fn) => { if (canvasListeners[t] === fn) delete canvasListeners[t]; },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 360, height: 640 })
  };
  const mockWin = {
    addEventListener: (t, fn) => { winListeners[t] = fn; },
    removeEventListener: (t, fn) => { if (winListeners[t] === fn) delete winListeners[t]; }
  };
  const mockDoc = {
    hidden: false,
    addEventListener: (t, fn) => { docListeners[t] = fn; },
    removeEventListener: (t, fn) => { if (docListeners[t] === fn) delete docListeners[t]; }
  };

  const events = [];
  bus.on('input_steer', p => events.push(['steer', p.dir]));
  bus.on('input_nitro', () => events.push(['nitro']));

  const input = createInput({ canvas: mockCanvas, bus, doc: mockDoc, win: mockWin });
  let prevented = 0;
  winListeners.keydown({ key: 'ArrowLeft', preventDefault: () => { prevented++; } });
  winListeners.keydown({ key: 'ArrowRight', repeat: true, preventDefault: () => { prevented++; } }); // repeat игнорируется
  winListeners.keydown({ key: 'ArrowRight', preventDefault: () => { prevented++; } });
  winListeners.keydown({ key: ' ', preventDefault: () => { prevented++; } });
  canvasListeners.pointerdown({ clientX: 180, clientY: 400, pointerId: 1 });
  canvasListeners.pointercancel({ pointerId: 1 }); // сброс свайпа
  canvasListeners.pointerup({ clientX: 180, clientY: 300, pointerId: 1 }); // после cancel не должен дать свайп
  canvasListeners.pointerdown({ clientX: 180, clientY: 400, pointerId: 2 });
  canvasListeners.pointerup({ clientX: 180, clientY: 300, pointerId: 2 }); // свайп вверх -> нитро

  assert.equal(prevented, 3, 'input: preventDefault для ArrowLeft/ArrowRight/Space (без repeat)');
  assert.deepEqual(events, [['steer', -1], ['steer', 1], ['nitro'], ['nitro']]);

  input.destroy();
  assert.equal(Object.keys(canvasListeners).length, 0, 'input: снятие pointer listeners');
  assert.equal(Object.keys(winListeners).length, 0, 'input: снятие keydown listener');
  assert.equal(Object.keys(docListeners).length, 0, 'input: снятие visibilitychange listener');

  // focusScoped: игнор клавиш без фокуса и срабатывание с фокусом
  const scopedEvents = [];
  bus.on('input_steer', p => scopedEvents.push(p.dir));
  const scoped = createInput({ canvas: mockCanvas, bus, doc: mockDoc, win: mockWin, focusScoped: true });
  mockDoc.activeElement = null;
  winListeners.keydown({ key: 'ArrowLeft', preventDefault() {} });
  assert.equal(scopedEvents.length, 0, 'input: focusScoped игнорирует без фокуса');
  mockDoc.activeElement = mockCanvas;
  winListeners.keydown({ key: 'ArrowLeft', preventDefault() {} });
  assert.deepEqual(scopedEvents, [-1], 'input: focusScoped работает при фокусе на canvas');
  scoped.destroy();
}

// 4. Подготовка DOM-мока для engine + симуляций 60 Гц и 120 Гц
function setupEnv() {
  const ctx = new Proxy({}, { get: () => () => {}, set: () => true });
  let created = null, removed = false, canceled = false;
  const makeCanvas = () => ({
    tagName: 'CANVAS', style: {}, dataset: {},
    parentElement: null, parentNode: null,
    getContext: () => ctx,
    addEventListener() {}, removeEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 360, height: 640 })
  });
  const container = {
    tagName: 'DIV', style: {}, clientWidth: 360, clientHeight: 640,
    appendChild(el) { created = el; el.parentNode = this; el.parentElement = this; },
    removeChild(el) { if (el === created) removed = true; }
  };
  globalThis.document = {
    hidden: false, body: {}, documentElement: {},
    addEventListener() {}, removeEventListener() {},
    getElementById: () => null,
    querySelector: s => (s === '#game' ? container : null),
    createElement: t => (t === 'canvas' ? makeCanvas() : {})
  };
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};
  globalThis.innerWidth = 360;
  globalThis.innerHeight = 640;
  globalThis.devicePixelRatio = 2;
  globalThis.localStorage = { getItem: () => null, setItem() {} };
  globalThis.requestAnimationFrame = () => 42;
  globalThis.cancelAnimationFrame = id => { if (id === 42) canceled = true; };
  return () => ({ created: !!created, removed, canceled });
}

function runBatch(dt, stepsPerRun, steerProb, nitroProb) {
  const getFlags = setupEnv();
  let gameOverCount = 0;
  const ctrl = mountMotoRunner('#game', {
    onGameOver: () => { gameOverCount++; }
  });
  let over = 0, caught = 0, traps = 0, escaped = 0, pol2Seen = 0, halvesSeen = 0, propsMax = 0;
  let sideHits = 0, rearCrashes = 0, minLampDist = Infinity, cwScenarios = new Set();
  let wrenchesPicked = 0, coinsPicked = 0, levelsCleared = 0, mountsSeen = 0, copsDeployedSeen = 0, carPenetrations = 0, maxRunDur = 0;

  for (let r = 0; r < 200; r++) {
    ctrl._debug.store.setLevel(1);
    ctrl._debug.store.setBikeHp('moped_50', ctrl._debug.store.getBikeMaxHp('moped_50'));
    ctrl.start();
    const D = ctrl._debug;
    let n = 0, hadTrap = false, prevRider = false, prevSlow = 0, prevHp = D.getS().hpMax, prevCoins = 0, runTimer = 0;
    while ((D.getStateName() === 'play' || D.getStateName() === 'level_clear') && n++ < stepsPerRun) {
      if (D.getStateName() === 'level_clear') {
        levelsCleared++;
        D.drawPlay();
        ctrl.repairBike();
        ctrl.nextLevel();
        prevHp = D.getS().hp;
        continue;
      }
      if (Math.random() < steerProb) D.steer(Math.random() < 0.5 ? -1 : 1);
      const S = D.getS();
      if (S.trap) {
        if (!hadTrap) { traps++; hadTrap = true; }
        if (Math.random() < nitroProb) { D.useNitro(); if (!S.trap) { escaped++; hadTrap = false; } }
      } else {
        hadTrap = false;
        if (S.nitro >= 35 && Math.random() < nitroProb * 0.25) D.useNitro();
      }
      D.update(dt);
      if (S.hp > prevHp) wrenchesPicked++;
      prevHp = S.hp;
      if (S.runCoins > prevCoins) coinsPicked += (S.runCoins - prevCoins);
      prevCoins = S.runCoins;
      if (S.props.length > propsMax) propsMax = S.props.length;
      const lampsL = [], lampsR = [];
      for (const p of S.props) if (p.type === 'lamp') (p.side < 0 ? lampsL : lampsR).push(p.y);
      for (const arr of [lampsL, lampsR]) {
        arr.sort((a, b) => a - b);
        for (let i = 1; i < arr.length; i++) minLampDist = Math.min(minLampDist, arr[i] - arr[i - 1]);
      }
      for (const o of S.obs) if (o.k === 'cw') cwScenarios.add(o.scenario);
      if (S.rider && !prevRider) rearCrashes++;
      prevRider = !!S.rider;
      if (S.rider) {
        if (S.rider.phase === 'run') {
          runTimer += dt;
          if (runTimer > maxRunDur) maxRunDur = runTimer;
          for (const o of S.obs) {
            if (o.k === 'car' && Math.abs(S.rider.x - o.x) < o.w / 2 + 2 && Math.abs(S.rider.y - o.y) < o.h / 2 + 2) {
              carPenetrations++;
            }
          }
        } else runTimer = 0;
        if (S.rider.phase === 'mount') mountsSeen++;
        if (S.copsDeployed) {
          copsDeployedSeen++;
          assert.ok(S.pol.y <= 640 + 25, `копы вышли слишком рано при pol.y=${S.pol.y}`);
        }
        for (const c of S.cops) {
          for (const o of S.obs) {
            if (o.k === 'car' && Math.abs(c.x - o.x) < o.w / 2 + 2 && Math.abs(c.y - o.y) < o.h / 2 + 2) {
              carPenetrations++;
            }
          }
        }
      } else runTimer = 0;
      if (S.slow === 0.55 && prevSlow < 0.5) sideHits++;
      prevSlow = S.slow;
      if (S.pol2.active) pol2Seen = 1;
      if (S.halves.length) halvesSeen = 1;
      if (n % Math.round(1 / dt) === 0) D.drawPlay();
    }
    over++;
    if (D.getS().caught) caught++;
  }

  ctrl._debug.store.setLevel(1);
  ctrl._debug.store.setBikeHp('moped_50', ctrl._debug.store.getBikeMaxHp('moped_50'));
  ctrl.start();
  assert.equal(ctrl.getState().hp, ctrl.getState().hpMax, 'engine: начальный hp = hpMax');
  assert.equal(ctrl.getState().bikeId, 'moped_50', 'engine: старт на мопеде 50cc');
  assert.ok(ctrl.getGarage().money > 0, 'engine: за 200 забегов должны копиться деньги');
  ctrl.setLocale('en');
  assert.equal(ctrl.getState().locale, 'en', 'engine: setLocale(en)');
  ctrl.setLocale('ru');
  assert.equal(ctrl.getState().locale, 'ru', 'engine: setLocale(ru)');
  assert.equal(ctrl.isMuted(), false, 'engine: muted по умолчанию false');
  ctrl.toggleMute();
  assert.equal(ctrl.getState().muted, true, 'engine: toggleMute -> true');
  ctrl.toggleMute();
  assert.equal(ctrl.getState().muted, false, 'engine: toggleMute -> false');
  ctrl.pause();
  assert.equal(ctrl.getState().state, 'pause', 'engine: pause()');
  ctrl.resume();
  assert.equal(ctrl.getState().state, 'play', 'engine: resume()');
  ctrl.destroy();
  const flags = getFlags();
  assert.equal(flags.created, true, 'engine: создан canvas в контейнере');
  assert.equal(flags.removed, true, 'engine: удалён canvas в destroy()');
  assert.equal(flags.canceled, true, 'engine: отменён rAF в destroy()');

  assert.equal(over, 200);
  assert.ok(caught >= 20 && caught <= 150, `caught вне диапазона 20..150: ${caught}`);
  assert.ok(minLampDist >= 260, `minLampDist < 260: ${minLampDist}`);
  assert.ok(propsMax <= 36, `propsMax > 36: ${propsMax}`);
  assert.ok(sideHits > 0 && rearCrashes > 0 && traps > 0, 'отсутствуют столкновения/ловушки');
  assert.ok(wrenchesPicked > 0, 'ни одного ключа не подобрано');
  assert.ok(coinsPicked > 0, 'должны подбираться монетки');
  assert.ok(levelsCleared > 0, 'должны проходить уровни через экран level_clear');
  assert.ok(mountsSeen > 0 && copsDeployedSeen > 0, 'не сработала посадка или выход копов');
  assert.equal(carPenetrations, 0, `обнаружено прохождение сквозь машины: ${carPenetrations}`);
  assert.ok(maxRunDur < 5, `слишком долгий бег к байку: ${maxRunDur}`);
  assert.equal(pol2Seen, 1, 'не появилась вторая машина полиции');
  assert.equal(halvesSeen, 1, 'не сработал разлёт пешеходов');
  assert.equal(cwScenarios.size, 3, 'не все 3 сценария переходов сработали');
  assert.equal(gameOverCount, caught, 'onGameOver должен срабатывать при каждом проигрыше');

  return { over, caught, levelsCleared, traps, escaped, wrenchesPicked, coinsPicked, mountsSeen, copsDeployedSeen, carPenetrations, maxRunDur: +maxRunDur.toFixed(2), pol2Seen, halvesSeen, propsMax, minLampDist: Math.round(minLampDist), sideHits, rearCrashes, cwScenarios: [...cwScenarios] };
}

// 5. Тест процедурного аудио в headless и банка спрайтов
{
  const bus = createBus();
  const audio = createAudio({ bus });
  assert.equal(audio.isMuted(), false, 'audio: исходное muted=false');
  bus.emit('screen_changed', { screen: 'play', prev: 'menu' });
  bus.emit('sfx_nitro');
  bus.emit('sfx_coin', { streak: 5 });
  for (const t of [1, 2, 3, 4]) bus.emit('sfx_coin_tier', { tier: t });
  bus.emit('sfx_streak_lost');
  bus.emit('screen_changed', { screen: 'menu', prev: 'play' });
  audio.setMuted(true);
  assert.equal(audio.isMuted(), true, 'audio: setMuted(true)');
  audio.destroy();

  const mockCtx = new Proxy({}, { get: () => () => {}, set: () => true });
  const mockDoc = {
    createElement: t => (t === 'canvas' ? { width: 0, height: 0, getContext: () => mockCtx } : {})
  };
  for (const bank of [createSpriteBank(mockDoc), createSpriteBank(null)]) {
    for (const kind of ['sedan', 'taxi', 'van', 'sport', 'police']) {
      bank.drawCarModel(mockCtx, 100, 200, 44, 78, '#c0392b', kind, {
        doorsOpen: true, braking: true, crashed: true, night: true, lights: true, t: 1.5
      });
    }
    bank.drawBikeModel(mockCtx, 180, 500, 0.2, { boost: true, down: false, night: true, hpRatio: 0.4, speed: 500, t: 1 });
    bank.drawBikeModel(mockCtx, 180, 500, 0, { down: true, speed: 0, t: 2 });
    bank.drawPedestrian(mockCtx, 120, 300, 1, { coat: '#3b82f6', pants: '#1e293b', skin: '#f1c27d', hair: '#2c1e16' }, 0.5);
    bank.drawOfficer(mockCtx, 130, 320, 0.3, 0.7);
    bank.drawRiderOnFoot(mockCtx, 140, 340, 12, 0.4, 0.5, 0.2);
    bank.drawOilPuddle(mockCtx, 160, 280, 46, 20);
    bank.drawRoughPatch(mockCtx, 160, 320, 58, 38);
    bank.drawCoin(mockCtx, 180, 300, 1.2, 0.5);
    bank.drawPickup(mockCtx, 'wrench', 180, 260, 1.2);
    bank.drawPickup(mockCtx, 'nitro', 200, 260, 1.2);
    bank.drawPropModel(mockCtx, { t: 'lamp', x: 10, y: 100, s: 1 }, true);
    bank.drawPropModel(mockCtx, { t: 'bush', x: 10, y: 150, s: 1, hue: 120 }, false);
    for (const bike of BIKES) {
      bank.drawBikeModel(mockCtx, 180, 500, 0.1, { bike, boost: false, down: false, night: true, t: 1 });
    }
    bank.clearCache();
  }
}

// 6. Тест дерева мотоциклов, баланса классов, экономики и гаража
{
  assert.equal(BIKES.length, 12, 'всего 12 моделей мотоциклов');
  for (const br of Object.keys(BIKE_BRANCHES)) {
    assert.equal(getBikesByBranch(br).length, 3, `в ветке ${br} должно быть 3 версии`);
  }

  for (const step of [1, 2, 3]) {
    const cr = getBikesByBranch('cruiser').find(b => b.step === step);
    const sp = getBikesByBranch('sport').find(b => b.step === step);
    const en = getBikesByBranch('enduro').find(b => b.step === step);
    assert.ok(sp.stats.maxSpeed > en.stats.maxSpeed && en.stats.maxSpeed > cr.stats.maxSpeed, `tier ${step}: скорость sport > enduro > cruiser`);
    assert.ok(cr.stats.accel > en.stats.accel && en.stats.accel > sp.stats.accel, `tier ${step}: разгон cruiser > enduro > sport`);
    assert.ok(cr.stats.hp > en.stats.hp && en.stats.hp > sp.stats.hp, `tier ${step}: прочность cruiser > enduro > sport`);
    assert.ok(sp.stats.handling > en.stats.handling && en.stats.handling > cr.stats.handling, `tier ${step}: манёвр sport > enduro > cruiser`);
    assert.ok(en.stats.surfaceResist > cr.stats.surfaceResist && cr.stats.surfaceResist > sp.stats.surfaceResist, `tier ${step}: подвеска enduro > cruiser > sport`);
  }

  const pClean = calcLevelPayout(1, {}, 0.15, 1);
  const pCrash = calcLevelPayout(1, { crashes: 1, oils: 2 }, 0.15, 1);
  assert.equal(pClean.clean, true);
  assert.equal(pClean.cleanMul, 1.5);
  assert.ok(pClean.total > pCrash.total, 'чистое прохождение должно платить больше');
  const pEnduroOil = calcLevelPayout(2, { oils: 3, roughs: 3 }, 0.92, 1);
  const pSportOil = calcLevelPayout(2, { oils: 3, roughs: 3 }, 0.18, 1);
  assert.ok(pEnduroOil.total > pSportOil.total, 'эндуро теряет меньше выплаты на масле и ямах');

  // Инвариант цен: полный тюнинг текущего байка дешевле покупки следующего тира
  for (const bike of BIKES) {
    let fullTune = 0;
    for (const stat of UPGRADE_KEYS) {
      for (let lvl = 0; lvl < UPGRADE_MAX; lvl++) {
        fullTune += getUpgradeCost(bike.id, stat, lvl);
      }
    }
    const nextBikes = BIKES.filter(n => n.req === bike.id);
    for (const next of nextBikes) {
      assert.ok(fullTune < next.price, `полный тюнинг ${bike.id} (${fullTune}) должен быть дешевле ${next.id} (${next.price})`);
    }
  }

  assert.equal(formatMoney(COIN_VALUE), '$0.10');
  assert.equal(formatMoney(10), '$10');
  assert.equal(COIN_TIERS.length, 4);
  assert.equal(getCoinTierReward(10).bonus, 10);
  assert.equal(getCoinTierReward(25).bonus, 50);
  assert.equal(getCoinTierReward(50).bonus, 200);
  assert.equal(getCoinTierReward(100).bonus, 1000);

  const bus = createBus();
  const mem = new Map();
  const mockStorage = {
    getItem: k => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, v)
  };
  const st = createStore({ bus, storageKey: 'gTest', storage: mockStorage });
  assert.deepEqual(st.getGarage().owned, ['moped_50']);
  assert.equal(st.getSelectedBikeId(), 'moped_50');
  assert.equal(st.getMoney(), 0);
  for (let i = 0; i < 10; i++) st.addMoney(0.1);
  assert.equal(st.getMoney(), 1, 'store: 10 по $0.10 дают ровно $1');
  st.resetGarage();

  assert.deepEqual(st.buyBike('cruiser_1'), { ok: false, reason: 'locked' });
  assert.deepEqual(st.buyBike('moped_150'), { ok: false, reason: 'funds' });

  st.addMoney(50000);
  assert.equal(st.buyBike('moped_150').ok, true);
  assert.equal(st.buyBike('classic_250').ok, true);
  assert.equal(st.isBikeUnlocked('cruiser_1'), true);
  assert.equal(st.isBikeUnlocked('sport_1'), true);
  assert.equal(st.isBikeUnlocked('enduro_1'), true);
  assert.equal(st.buyBike('enduro_1').ok, true);
  assert.equal(st.buyBike('enduro_2').ok, true);
  assert.equal(st.buyBike('enduro_3').ok, true);

  for (const stat of UPGRADE_KEYS) {
    for (let i = 0; i < UPGRADE_MAX; i++) {
      assert.equal(st.upgradeBike('enduro_3', stat).ok, true);
    }
    assert.deepEqual(st.upgradeBike('enduro_3', stat), { ok: false, reason: 'max' });
  }
  const baseStats = getBikeById('enduro_3').stats;
  const effStats = getEffectiveBikeStats('enduro_3', st.getBikeUpgrades('enduro_3'));
  assert.ok(effStats.maxSpeed > baseStats.maxSpeed && effStats.hp > baseStats.hp && effStats.handling > baseStats.handling);

  // Проверка экрана гаража, старта заезда и комбо-тиров монеток в симуляции
  setupEnv();
  const ctrl = mountMotoRunner('#game');
  ctrl._debug.store.addMoney(10000);
  assert.equal(ctrl.buyBike('moped_150').ok, true);
  assert.equal(ctrl.buyBike('classic_250').ok, true);
  assert.equal(ctrl.buyBike('enduro_1').ok, true);
  ctrl.openGarage();
  assert.equal(ctrl.getState().state, 'garage');
  ctrl._debug.renderer.render();
  ctrl._debug.bus.emit('garage_tab', { branch: 'sport' });
  ctrl._debug.renderer.render();
  ctrl._debug.bus.emit('garage_tab', { branch: 'cruiser' });
  ctrl._debug.renderer.render();
  ctrl._debug.renderer.handlePress(180, 594); // кнопка 'В ЗАЕЗД'
  assert.equal(ctrl.getState().state, 'play');
  assert.equal(ctrl.getState().bikeId, 'enduro_1');
  assert.ok(ctrl.getState().hpMax >= 120);

  // Проверка комбо-серии монет и сброса при ошибке
  const baseCash = ctrl.getGarage().money;
  const S = ctrl._debug.getS();
  S.obs.length = 0;
  S.obs.push({ k: 'coin', x: S.x, y: 500, w: 22, h: 22, phase: 0 });
  ctrl._debug.update(1 / 60);
  assert.equal(S.runCoins, 1);
  assert.equal(S.coinStreak, 1);
  assert.equal(ctrl.getGarage().money, Math.round((baseCash + 0.1) * 100) / 100);

  for (let i = 2; i <= 10; i++) {
    S.obs.length = 0;
    S.obs.push({ k: 'coin', x: S.x, y: 500, w: 22, h: 22, phase: 0 });
    ctrl._debug.update(1 / 60);
  }
  assert.equal(S.coinStreak, 10);
  assert.equal(ctrl.getGarage().money, Math.round((baseCash + 11) * 100) / 100, '10 монет дают +$1 + $10 бонус');
  assert.ok(S.banner && S.rings.length > 0, 'при 10 монетах появляются баннер и кольца');

  // Ошибка сбрасывает серию
  S.inv = 0; S.boost = 0; S.slip = 0; S.obs.length = 0;
  S.obs.push({ k: 'oil', x: S.x, y: 500, w: 56, h: 36 });
  ctrl._debug.update(1 / 60);
  assert.equal(S.coinStreak, 0, 'наезд на масло сбрасывает серию монет');

  // Новая серия из 100 монет подряд: тиры 10 (+10), 25 (+50), 50 (+200), 100 (+1000) -> +1270
  const before100 = ctrl.getGarage().money;
  for (let i = 1; i <= 100; i++) {
    S.inv = 0; S.slip = 0; S.boost = 0; S.obs.length = 0;
    S.obs.push({ k: 'coin', x: S.x, y: 500, w: 22, h: 22, phase: 0 });
    ctrl._debug.update(1 / 60);
  }
  assert.equal(S.coinStreak, 100);
  assert.equal(ctrl.getGarage().money, Math.round((before100 + 1270) * 100) / 100, '100 монет без ошибок должны дать +$1270');

  // Проезд масла на нитро: лужа не исчезает и не сбивает серию
  S.inv = 0; S.slip = 0; S.boost = 1.0; S.obs.length = 0;
  const oil = { k: 'oil', x: S.x, y: 500, w: 56, h: 36 };
  S.obs.push(oil);
  ctrl._debug.update(1 / 60);
  assert.ok(!oil.dead, 'лужа масла не должна исчезать при проезде на нитро');
  assert.equal(oil.skipped, true, 'лужа масла помечается skipped=true');
  assert.equal(S.slip, 0, 'при нитро масло не заносит');
  assert.equal(S.coinStreak, 100, 'проезд масла на нитро не сбрасывает серию монет');

  ctrl.destroy();

  // Кратная разница скоростей (50 -> 100 -> 400 км/ч) и перекрытие тюнинга между тирами
  assert.equal(getBikeById('moped_50').stats.maxSpeed, 50);
  assert.equal(getBikeById('classic_250').stats.maxSpeed, 100);
  assert.equal(getBikeById('sport_3').stats.maxSpeed, 400);
  assert.equal(getBikeById('sport_3').stats.maxSpeed, getBikeById('classic_250').stats.maxSpeed * 4);
  assert.ok(getBikeById('cruiser_3').stats.accel >= getBikeById('moped_50').stats.accel * 4, 'разгон cruiser_3 >= 4x moped_50');
  assert.equal(speedToKmh(kmhToPx(400)), 400);
  assert.equal(speedToKmh(kmhToPx(50)), 50);

  for (const bike of BIKES) {
    const eff2 = getEffectiveBikeStats(bike.id, { engine: 2 }).maxSpeed;
    const eff3 = getEffectiveBikeStats(bike.id, { engine: 3 }).maxSpeed;
    for (const next of BIKES.filter(n => n.req === bike.id)) {
      assert.ok(eff3 > next.stats.maxSpeed, `${bike.id} с тюнингом 3 (${eff3}) должен быть быстрее ${next.id} (${next.stats.maxSpeed})`);
      assert.ok(Math.abs(eff2 - next.stats.maxSpeed) / next.stats.maxSpeed <= 0.16, `${bike.id} с тюнингом 2 (${eff2}) должен быть близок к базе ${next.id} (${next.stats.maxSpeed})`);
    }
  }

  // Экран завершения уровня (level_clear), платная починка между уровнями и продолжение
  setupEnv();
  const c2 = mountMotoRunner('#game');
  c2.start();
  const s2 = c2._debug.getS();
  s2.hp = 40;
  s2.lvlDist = goalMeters(1);
  c2._debug.update(1 / 60);
  assert.equal(c2.getState().state, 'level_clear', 'достижение цели открывает экран level_clear');
  assert.equal(c2._debug.store.getLevel(), 2);
  assert.equal(c2._debug.store.getBikeHp('moped_50'), 40);
  assert.equal(s2.levelSummary.clearedLvl, 1);
  c2._debug.renderer.render();

  // Продолжение без починки сохраняет повреждённую прочность
  c2.nextLevel();
  assert.equal(c2.getState().state, 'play');
  assert.equal(c2.getState().level, 2);
  assert.equal(c2.getState().hp, 40, 'без починки следующий уровень стартует с 40 HP');

  // Платная починка между уровнями
  const s3 = c2._debug.getS();
  s3.hp = 40;
  s3.lvlDist = goalMeters(2);
  c2._debug.update(1 / 60);
  assert.equal(c2.getState().state, 'level_clear');
  const repCost = getRepairCost('moped_50', 40, 75);
  const cashBeforeRep = c2.getGarage().money;
  const repRes = c2.repairBike();
  assert.equal(repRes.ok, true);
  assert.equal(repRes.cost, repCost);
  assert.equal(c2.getGarage().money, Math.round((cashBeforeRep - repCost) * 100) / 100);
  assert.equal(c2.getState().hp, 75);
  c2.nextLevel();
  assert.equal(c2.getState().level, 3);
  assert.equal(c2.getState().hp, 75, 'после починки уровень стартует с полным HP');
  c2.destroy();

  // Вес классов на каждом тире развилки
  for (const step of [1, 2, 3]) {
    const cr = getBikesByBranch('cruiser').find(b => b.step === step);
    const en = getBikesByBranch('enduro').find(b => b.step === step);
    const sp = getBikesByBranch('sport').find(b => b.step === step);
    assert.ok(cr.stats.weight > en.stats.weight && en.stats.weight > sp.stats.weight, `tier ${step}: вес cruiser > enduro > sport`);
  }
  assert.ok(getBikeById('moped_50').stats.weight <= 90);
  assert.ok(getBikeById('cruiser_3').stats.weight >= 350);

  // Паспортная скорость на 12 уровне без надбавки, нитро +25% и 2nd-order физика с массой
  setupEnv();
  const c3 = mountMotoRunner('#game');
  c3._debug.store.addMoney(100000);
  c3.buyBike('moped_150');
  c3.buyBike('classic_250');
  c3.upgradeBike('classic_250', 'engine');
  c3.upgradeBike('classic_250', 'engine');
  c3.upgradeBike('classic_250', 'engine'); // maxSpeed = 166 км/ч
  c3.start({ level: 12 });
  const s12 = c3._debug.getS();
  for (let i = 0; i < 160; i++) {
    s12.obs.length = 0; s12.lvlDist = 0; s12.gap = 80;
    c3._debug.update(1 / 60);
  }
  assert.equal(speedToKmh(s12.curSp), 166, 'на 12 уровне скорость строго равна паспортной 166 км/ч');

  s12.boost = 3.0;
  for (let i = 0; i < 160; i++) {
    s12.obs.length = 0; s12.lvlDist = 0; s12.gap = 80;
    c3._debug.update(1 / 60);
  }
  const nitroKmh = speedToKmh(s12.curSp);
  assert.ok(Math.abs(nitroKmh - Math.round(166 * 1.25)) <= 1, `нитро должно давать +25% (~208 км/ч), получено ${nitroKmh}`);

  // Физика перестроения: лёгкий спортбайк перекладывается быстрее тяжёлого круизера
  c3.buyBike('sport_1'); c3.buyBike('sport_2'); c3.buyBike('sport_3');
  c3.selectBike('sport_3');
  c3.start({ level: 1 });
  const sSp = c3._debug.getS();
  const xSp0 = sSp.x;
  c3._debug.steer(1);
  for (let i = 0; i < 4; i++) { sSp.obs.length = 0; c3._debug.update(1 / 60); }
  const dxSport = sSp.x - xSp0;
  assert.ok(sSp.vx > 0 && sSp.lean > 0, 'sport_3 имеет физическую скорость vx и крен lean');

  c3.buyBike('cruiser_1'); c3.buyBike('cruiser_2'); c3.buyBike('cruiser_3');
  c3.selectBike('cruiser_3');
  c3.start({ level: 1 });
  const sCr = c3._debug.getS();
  const xCr0 = sCr.x;
  c3._debug.steer(1);
  for (let i = 0; i < 4; i++) { sCr.obs.length = 0; c3._debug.update(1 / 60); }
  const dxCruiser = sCr.x - xCr0;
  assert.ok(sCr.vx > 0 && sCr.lean > 0, 'cruiser_3 имеет физическую скорость vx и крен lean');
  assert.ok(dxSport > dxCruiser * 1.8, `лёгкий sport_3 (${dxSport.toFixed(1)}) должен перестраиваться резче тяжёлого cruiser_3 (${dxCruiser.toFixed(1)})`);
  c3.destroy();
}

const res60 = runBatch(1 / 60, 6000, 0.03, 0.08);
const res120 = runBatch(1 / 120, 12000, 0.015, 0.04);
console.log('Unit tests OK');
console.log('60Hz:', res60);
console.log('120Hz:', res120);
