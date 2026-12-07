// Обработчик игровой логики (без зависимостей от DOM и Canvas)
import {
  VIEW, THEMES, CAR_TYPES, DECOR_TYPES, PED_STYLES, BALANCE,
  COIN_VALUE, KMH_TO_PX, kmhToPx, getCoinTierReward,
  getLocaleData, laneX, laneOf, goalMeters,
  getBikeById, getEffectiveBikeStats, getLevelProfile, calcLevelPayout
} from './profiles.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const lerpK = (k, dt) => 1 - Math.exp(-k * dt);

function compact(arr, fn) {
  let w = 0;
  for (let i = 0; i < arr.length; i++) if (fn(arr[i])) arr[w++] = arr[i];
  arr.length = w;
}

function pushOutCars(ent, cars) {
  for (let pass = 0; pass < 3; pass++) {
    let hitAny = false;
    for (const c of cars) {
      const hx = c.w / 2 + 7;
      const hy = c.h / 2 + 7;
      const ox = ent.x - c.x;
      const oy = ent.y - c.y;
      if (Math.abs(ox) < hx && Math.abs(oy) < hy) {
        hitAny = true;
        const px = hx - Math.abs(ox);
        const py = hy - Math.abs(oy);
        const pushX = () => {
          const nx = c.x + (ox >= 0 ? hx : -hx);
          if (nx >= VIEW.RX + 8 && nx <= VIEW.RX + VIEW.RW - 8) ent.x = nx;
          else ent.x = c.x + (ox >= 0 ? -hx : hx);
        };
        if (px <= py) {
          pushX();
        } else {
          const ny = c.y + (oy >= 0 ? hy : -hy);
          const blockedY = cars.some(other =>
            other !== c &&
            Math.abs(ent.x - other.x) < other.w / 2 + 6 &&
            Math.abs(ny - other.y) < other.h / 2 + 6
          );
          if (blockedY) pushX();
          else ent.y = ny;
        }
      }
    }
    ent.x = Math.max(VIEW.RX + 8, Math.min(VIEW.RX + VIEW.RW - 8, ent.x));
    if (!hitAny) break;
  }
}

function moveAroundCars(ent, tx, ty, stepDist, cars) {
  let wx = tx, wy = ty;
  let blocker = null;
  let bestD = Infinity;
  const dxAll = tx - ent.x, dyAll = ty - ent.y;

  for (const c of cars) {
    const hx = c.w / 2 + 5.5, hy = c.h / 2 + 5.5;
    const minX = Math.min(ent.x, tx), maxX = Math.max(ent.x, tx);
    const minY = Math.min(ent.y, ty), maxY = Math.max(ent.y, ty);
    if (maxX < c.x - hx || minX > c.x + hx || maxY < c.y - hy || minY > c.y + hy) continue;

    let hit = false;
    for (let s = 1; s <= 4; s++) {
      const u = s / 4;
      const sx = ent.x + dxAll * u;
      const sy = ent.y + dyAll * u;
      if (Math.abs(sx - c.x) < hx && Math.abs(sy - c.y) < hy) {
        hit = true;
        break;
      }
    }
    if (hit) {
      const d = Math.hypot(c.x - ent.x, c.y - ent.y);
      if (d < bestD) { bestD = d; blocker = c; }
    }
  }

  if (blocker) {
    const leftX = blocker.x - blocker.w / 2 - 11;
    const rightX = blocker.x + blocker.w / 2 + 11;
    const canL = leftX >= VIEW.RX + 8;
    const canR = rightX <= VIEW.RX + VIEW.RW - 8;
    const xClear = Math.abs(ent.x - blocker.x) >= blocker.w / 2 + 6.5;
    const yClear = Math.abs(ent.y - blocker.y) >= blocker.h / 2 + 6.5;
    let sideX;
    if (yClear && canL && canR) {
      sideX = tx < blocker.x ? leftX : rightX;
    } else if (canL && canR) {
      const costL = Math.abs(ent.x - leftX) + Math.abs(leftX - tx);
      const costR = Math.abs(ent.x - rightX) + Math.abs(rightX - tx);
      sideX = costL <= costR ? leftX : rightX;
    } else {
      sideX = canL ? leftX : rightX;
    }
    if (!xClear) {
      wx = sideX;
      wy = ent.y;
    } else if (!yClear) {
      const topY = blocker.y - blocker.h / 2 - 11;
      const botY = blocker.y + blocker.h / 2 + 11;
      const costT = Math.abs(ent.y - topY) + Math.abs(topY - ty);
      const costB = Math.abs(ent.y - botY) + Math.abs(botY - ty);
      wx = blocker.x + Math.sign(ent.x - blocker.x) * (blocker.w / 2 + 11);
      wy = costT <= costB ? topY : botY;
    } else if (Math.abs(tx - blocker.x) < blocker.w / 2 + 6.5) {
      wx = sideX;
      wy = ty;
    } else {
      wx = tx;
      wy = ent.y;
    }
  }

  const dx = wx - ent.x, dy = wy - ent.y;
  const d = Math.hypot(dx, dy);
  if (d > 0.001) {
    const mv = Math.min(stepDist, d);
    ent.x += dx / d * mv;
    ent.y += dy / d * mv;
    ent.angle = Math.atan2(dy, dx);
  }
  pushOutCars(ent, cars);
}

export function createSimulation({ bus, store }) {
  const carsBuf = [];
  const cwsBuf = [];
  let lastReportedScore = -1;

  const getS = () => store.getRun();
  const L = () => getLocaleData(store.getLocale());
  const baseSpeed = S => kmhToPx(S.stats.maxSpeed);

  function makeCar(S, lane, y, v, cw = null, kindPref = null) {
    const tpl = kindPref ? CAR_TYPES.find(t => t.kind === kindPref) : CAR_TYPES[Math.floor(rnd(0, CAR_TYPES.length))];
    const prof = getLevelProfile(S.lvl);
    const rawTv = rnd(tpl.vmin, tpl.vmax) + S.lvl * 4 + prof.carSpeedBonus;
    const tv = Math.min(rawTv, Math.max(55, baseSpeed(S) * 0.7));
    return {
      k: 'car', kind: tpl.kind, x: laneX(lane), y, w: tpl.w, h: tpl.h,
      c: pick(tpl.cols), v: v !== null ? v : tv, targetV: tv,
      cw, nm: false, crashed: false, braking: false, hitCd: 0, smokeT: 0
    };
  }

  function hasPropNear(S, y, side, dist) {
    for (const p of S.props) if (p.side === side && Math.abs(p.y - y) < dist) return true;
    return false;
  }

  function spawnDecor(S, y, side) {
    const type = pick(DECOR_TYPES);
    let x;
    if (type === 'bench' || type === 'sign') {
      x = side < 0 ? VIEW.RX - 14 : VIEW.RX + VIEW.RW + 14;
    } else if (type === 'house') {
      x = side < 0 ? 11 : VIEW.W - 11;
    } else {
      x = side < 0 ? rnd(10, VIEW.RX - 14) : rnd(VIEW.RX + VIEW.RW + 14, VIEW.W - 10);
    }
    const cols = ['#256025', '#2f722f', '#3b823b', '#1f5322'];
    S.props.push({
      type, side, x, y,
      variant: type === 'tree' && Math.random() < 0.35 ? 'pine' : 'leaf',
      sz: type === 'tree' ? rnd(11, 16) : type === 'bush' ? rnd(7, 10) : 12,
      c: type === 'house' ? pick(['#954', '#765', '#678', '#a86']) : pick(cols)
    });
  }

  function seedProps(S) {
    let side = -1;
    for (let y = -70; y <= VIEW.H + 60; y += BALANCE.LAMP_STEP) {
      S.props.push({ type: 'lamp', side, x: side < 0 ? VIEW.RX - 14 : VIEW.RX + VIEW.RW + 14, y, sz: 12, c: '#888' });
      side = -side;
    }
    S.lampSide = side;
    S.lampDist = BALANCE.LAMP_STEP;

    for (let y = -80; y <= VIEW.H + 60; y += 68) {
      const yL = y + rnd(-10, 10), yR = y + rnd(-10, 10);
      if (!hasPropNear(S, yL, -1, 36)) spawnDecor(S, yL, -1);
      if (!hasPropNear(S, yR, 1, 36)) spawnDecor(S, yR, 1);
    }
  }

  function start(opts = {}) {
    const lvl = Math.max(1, Math.floor((opts && opts.level) || store.getLevel()));
    const bikeId = store.getSelectedBikeId();
    const bike = getBikeById(bikeId);
    const stats = getEffectiveBikeStats(bikeId, store.getBikeUpgrades(bikeId));
    const savedHp = store.getBikeHp(bikeId);
    const startHp = (opts && opts.fromLevelClear)
      ? Math.max(1, savedHp)
      : (savedHp < stats.hp * 0.3 ? Math.round(stats.hp * 0.3) : savedHp);
    const startScore = (opts && typeof opts.keepScore === 'number') ? opts.keepScore : 0;
    const startCash = (opts && typeof opts.keepRunCash === 'number') ? opts.keepRunCash : 0;

    const S = {
      lane: 1, x: laneX(1), vx: 0, lean: 0, lvl, dist: 0, lvlDist: 0, score: startScore, gap: 75, curSp: Math.round(kmhToPx(stats.maxSpeed) * 0.35),
      bikeId, bike, stats,
      hp: startHp, hpMax: stats.hp, bikeSmokeT: 0, lowHpWarned: startHp <= stats.hp * 0.25,
      inv: 0, slow: 0, roughT: 0, fxT: 0, decalT: 0,
      rider: null, wreck: null,
      cops: [], copsDeployed: false, caught: false, catchReason: L().ui.caught,
      pol: { x: laneX(1), y: VIEW.H + 90, lane: 1, stun: 0 },
      pol2: { active: false, x: laneX(0), y: VIEW.H + 150, lane: 0, stun: 0 },
      trap: null, trapCd: 6,
      slip: 0, spin: 0, sdir: 1, wanted: 0,
      nitro: 40, boost: 0, combo: 1, comboT: 0,
      shake: 0, parts: [], decals: [], halves: [], pops: [], rings: [],
      props: [], propCd: 20, lampDist: BALANCE.LAMP_STEP, lampSide: -1,
      obs: [], t: 0, spawn: 0.4, scroll: 0, msg: '', msgT: 0,
      coinCd: 0.9, coinStreak: 0, bestCoinStreak: 0, runCoins: 0,
      banner: null, flash: null, auraT: 0,
      lvlMistakes: { crashes: 0, sides: 0, oils: 0, roughs: 0, peds: 0 },
      runCash: startCash, lastPayout: null, partialPayout: 0, levelSummary: null
    };
    seedProps(S);
    lastReportedScore = Math.floor(startScore);
    store.setRun(S);
    store.setScreen('play');
    return S;
  }

  function blockedLanes(S) {
    let mask = 0;
    for (const o of S.obs) if ((o.k === 'car' || o.k === 'oil' || o.k === 'rough') && o.y < 300) mask |= (1 << laneOf(o.x));
    return mask;
  }

  function addPart(S, x, y, vx, vy, c, life, sz = 4, force = false) {
    if (S.parts.length >= (force ? 120 : BALANCE.MAX_PARTS)) return;
    S.parts.push({ x, y, vx, vy, c, life, max: life, sz });
  }

  function addRing(S, x, y, maxR, c, life = 0.5, lw = 3) {
    if (S.rings.length >= 16) S.rings.shift();
    S.rings.push({ x, y, r: 8, maxR, c, life, max: life, lw });
  }

  function breakCoinStreak(S) {
    if (S.coinStreak <= 0) return;
    const hadHigh = S.coinStreak >= 5;
    S.coinStreak = 0;
    if (hadHigh) {
      addPop(S, S.x, 442, L().msgs.streakLost, '#ff6b6b');
      bus.emit('sfx_streak_lost');
    }
  }

  function spawnCoinLine(S) {
    if (S.obs.some(o => o.k === 'cw' && o.y < 140)) return;
    const freeLanes = [];
    for (let i = 0; i < VIEW.LANES; i++) {
      const lx = laneX(i);
      const busy = S.obs.some(o =>
        (o.k === 'car' || o.k === 'oil' || o.k === 'rough' || o.k === 'coin') &&
        Math.abs(o.x - lx) < 28 && o.y < 240
      );
      if (!busy) freeLanes.push(i);
    }
    if (!freeLanes.length) return;
    const ln = pick(freeLanes);
    const cnt = 3 + Math.floor(rnd(0, 3));
    const lx = laneX(ln);
    for (let i = 0; i < cnt; i++) {
      S.obs.push({ k: 'coin', x: lx, y: -30 - i * 38, w: 22, h: 22, phase: i * 0.45 });
    }
  }

  function triggerCoinTierFx(S, rew) {
    const py = VIEW.PLAYER_Y;
    const bannerTexts = [null, L().msgs.coinTier1, L().msgs.coinTier2, L().msgs.coinTier3, L().msgs.coinTier4];
    const dur = [0, 1.6, 1.9, 2.2, 2.8][rew.tier] || 1.6;
    S.banner = { text: bannerTexts[rew.tier], c: rew.color, t: dur, max: dur, tier: rew.tier };

    if (rew.tier === 1) {
      addRing(S, S.x, py, 90, '#ffd84d', 0.45, 3);
      for (let i = 0; i < 18; i++) addPart(S, S.x, py, rnd(-130, 130), rnd(-140, 90), '#ffd84d', rnd(0.3, 0.55), 4, true);
      S.flash = { c: 'rgba(255,216,77,0.18)', t: 0.25, max: 0.25 };
      S.shake = Math.max(S.shake, 4);
    } else if (rew.tier === 2) {
      addRing(S, S.x, py, 95, '#ffd84d', 0.45, 3);
      addRing(S, S.x, py, 135, '#38e8ff', 0.58, 3.5);
      for (let i = 0; i < 28; i++) addPart(S, S.x, py, rnd(-170, 170), rnd(-170, 110), i % 2 ? '#38e8ff' : '#ffd84d', rnd(0.35, 0.7), 4.5, true);
      S.flash = { c: 'rgba(56,232,255,0.24)', t: 0.32, max: 0.32 };
      S.shake = Math.max(S.shake, 6);
    } else if (rew.tier === 3) {
      addRing(S, S.x, py, 100, '#ffd84d', 0.42, 3);
      addRing(S, S.x, py, 145, '#ff7b29', 0.56, 4);
      addRing(S, S.x, py, 190, '#fff3b0', 0.7, 3);
      for (let i = 0; i < 38; i++) addPart(S, S.x, py, rnd(-210, 210), rnd(-210, 130), pick(['#ff7b29', '#ffd84d', '#fff']), rnd(0.4, 0.8), 5, true);
      S.flash = { c: 'rgba(255,123,41,0.3)', t: 0.4, max: 0.4 };
      S.shake = Math.max(S.shake, 8);
    } else {
      addRing(S, S.x, py, 110, '#ffd84d', 0.4, 4);
      addRing(S, S.x, py, 160, '#ff3cf7', 0.56, 4.5);
      addRing(S, S.x, py, 210, '#38e8ff', 0.72, 4);
      addRing(S, S.x, py, 260, '#ffffff', 0.85, 3);
      for (let i = 0; i < 52; i++) addPart(S, S.x, py, rnd(-240, 240), rnd(-240, 150), pick(['#ffd84d', '#ff3cf7', '#38e8ff', '#fff']), rnd(0.45, 0.95), 5.5, true);
      S.flash = { c: 'rgba(255,216,77,0.42)', t: 0.55, max: 0.55 };
      S.shake = Math.max(S.shake, 11);
    }
  }

  function addDecal(S, x, y, r, c) {
    if (S.decals.length >= BALANCE.MAX_DECALS) S.decals.shift();
    S.decals.push({ x, y, r, c });
  }

  function addPop(S, x, y, text, c = '#ff0') {
    S.pops.push({ x, y, text, c, life: 0.95 });
  }

  function damageBike(S, amount) {
    const prev = S.hp;
    const dmg = amount * getLevelProfile(S.lvl).damageMul;
    S.hp = Math.max(0, S.hp - dmg);
    const critHp = S.hpMax * 0.25;
    if (S.hp <= critHp && (!S.lowHpWarned || (prev > 0 && S.hp === 0))) {
      S.lowHpWarned = true;
      S.msg = pick(L().satire.lowHp);
      S.msgT = 1.6;
    }
  }

  function makePedStyle() {
    return {
      coat: pick(PED_STYLES.coats),
      hair: pick(PED_STYLES.hairs),
      accessory: pick(PED_STYLES.accessories)
    };
  }

  function spawnCross(S) {
    const free = Math.floor(rnd(0, VIEW.LANES));
    const r = Math.random();
    const scenario = r < 0.28 ? 'green' : r < 0.66 ? 'mid' : 'red_fresh';
    const cw = {
      k: 'cw', x: VIEW.W / 2, y: -100, w: 0, h: 40,
      state: scenario === 'green' ? 'green' : scenario === 'mid' ? 'red' : 'yellow',
      scenario, yellowT: scenario === 'red_fresh' ? 0.5 : 0,
      free, yielded: scenario === 'green', passed: false, peds: []
    };
    S.obs.push(cw);

    if (scenario === 'green') {
      const n = 1 + Math.floor(rnd(0, 2));
      for (let i = 0; i < n; i++) {
        const side = Math.random() < 0.5 ? -1 : 1;
        const p = {
          k: 'ped', cw, dy: rnd(-12, 12), dir: -side,
          x: side < 0 ? VIEW.RX - 14 : VIEW.RX + VIEW.RW + 14, y: -100,
          w: 16, h: 16, v: 0, delay: 0, waiting: true, nm: false,
          style: makePedStyle()
        };
        cw.peds.push(p);
        S.obs.push(p);
      }
      return;
    }

    const lanes = [0, 1, 2].filter(i => i !== free).sort(() => Math.random() - 0.5).slice(0, Math.random() < 0.5 ? 1 : 2);
    for (const ln of lanes) {
      const c = makeCar(S, ln, -24, 0, cw, Math.random() < 0.5 ? 'sedan' : 'taxi');
      c.y = cw.y + 38 + c.h / 2;
      c.braking = true;
      S.obs.push(c);
    }

    const T = 600 / Math.max(95, baseSpeed(S));
    const fa = VIEW.RX + VIEW.LW * free - 14;
    const fb = VIEW.RX + VIEW.LW * (free + 1) + 14;
    const n = 1 + Math.floor(rnd(0, 3));

    if (scenario === 'mid') {
      for (let i = 0; i < n; i++) {
        const v = Math.max(38, Math.min(115, baseSpeed(S) * 0.42 + S.lvl * 4));
        let dir, x0;
        if (free === 0) {
          dir = 1; x0 = rnd(fb + 10, VIEW.RX + VIEW.RW - 24);
        } else if (free === 2) {
          dir = -1; x0 = rnd(VIEW.RX + 24, fa - 10);
        } else {
          dir = Math.random() < 0.5 ? 1 : -1;
          x0 = dir > 0 ? rnd(fb + 8, VIEW.RX + VIEW.RW - 24) : rnd(VIEW.RX + 24, fa - 8);
        }
        const p = { k: 'ped', cw, dy: rnd(-12, 12), dir, x: x0, y: -100, w: 16, h: 16, v, delay: 0, waiting: false, nm: false, style: makePedStyle() };
        cw.peds.push(p);
        S.obs.push(p);
      }
      return;
    }

    for (let i = 0; i < n; i++) {
      const dir = Math.random() < 0.5 ? 1 : -1;
      const v = Math.max(38, Math.min(115, baseSpeed(S) * 0.42 + S.lvl * 4));
      const x0 = dir > 0 ? VIEW.RX - 12 : VIEW.RX + VIEW.RW + 12;
      let delay = rnd(0, 0.9);
      const tin = 0.5 + delay + (dir > 0 ? (fa - x0) / v : (x0 - fb) / v);
      const tout = tin + (fb - fa) / v;
      if (tin < T + 0.45 && tout > T - 0.45) delay += T + 0.45 - tin;
      const p = { k: 'ped', cw, dy: rnd(-12, 12), dir, x: x0, y: -100, w: 16, h: 16, v, delay, waiting: false, nm: false, style: makePedStyle() };
      cw.peds.push(p);
      S.obs.push(p);
    }
  }

  function spawn(S) {
    const l = S.lvl, r = Math.random(), lane = Math.floor(rnd(0, VIEW.LANES));
    const prof = getLevelProfile(l);
    if (S.obs.some(o => o.k === 'cw' && o.y < 230)) { S.spawn = 0.3; return; }
    const mask = blockedLanes(S);
    const cnt = (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1);
    if (r < prof.crossProb) { if (cnt === 0) { spawnCross(S); S.spawn = 2.1; } else S.spawn = 0.3; return; }
    const hpRatio = S.hpMax > 0 ? S.hp / S.hpMax : 1;
    const wrenchMin = hpRatio < 0.70 ? 0.80 : 0.85;
    if (r > wrenchMin && r <= 0.89 && !(mask & (1 << lane))) {
      S.obs.push({ k: 'wrench', x: laneX(lane), y: -40, w: 26, h: 28 });
      S.spawn = 0.52;
      return;
    }
    if (r > 0.89 && !(mask & (1 << lane))) {
      S.obs.push({ k: 'fuel', x: laneX(lane), y: -40, w: 26, h: 30 });
      S.spawn = 0.52;
      return;
    }
    if (!(mask & (1 << lane)) && cnt >= 2) { S.spawn = 0.3; return; }
    const rh = Math.random();
    if (rh < prof.oilProb) {
      S.obs.push({ k: 'oil', x: laneX(lane), y: -40, w: 56, h: 36 });
    } else if (rh < prof.oilProb + prof.roughProb) {
      S.obs.push({ k: 'rough', x: laneX(lane), y: -40, w: 58, h: 38, hitCd: 0 });
    } else {
      S.obs.push(makeCar(S, lane, -95, null));
    }
    const spFactor = Math.max(0.65, Math.min(2.8, Math.max(80, S.curSp) / 210));
    S.spawn = Math.max(0.20, (1.0 - 0.05 * l) / spFactor) * prof.spawnMul * rnd(0.8, 1.2);
  }

  function deployCopsFromCar(S) {
    S.copsDeployed = true;
    S.cops.length = 0;
    for (let i = 0; i < 2; i++) {
      const c = {
        x: Math.max(VIEW.RX + 8, Math.min(VIEW.RX + VIEW.RW - 8, S.pol.x + (i ? 24 : -24))),
        y: S.pol.y - 4,
        angle: -Math.PI / 2,
        delay: 0.22 + i * 0.12
      };
      pushOutCars(c, carsBuf);
      S.cops.push(c);
    }
  }

  function startCrash(S, car) {
    S.boost = 0; S.slip = 0; S.spin = 0; S.roughT = 0; S.trap = null;
    S.vx = 0; S.lean = 0;
    S.combo = 1; S.comboT = 0; S.shake = 11;
    S.gap = Math.max(8, S.gap - BALANCE.CRASH_GAP_PENALTY);
    S.wanted = Math.min(5, S.wanted + 1);
    S.lvlMistakes.crashes++;
    breakCoinStreak(S);
    damageBike(S, BALANCE.HP_REAR_LOSS);
    if (S.hp > S.hpMax * 0.25) {
      S.msg = pick(L().satire.rearCrash);
      S.msgT = 1.4;
    }
    bus.emit('sfx_crash');

    const cars = [];
    for (const o of S.obs) if (o.k === 'car') cars.push(o);
    const prefSide = S.x < VIEW.W / 2 ? 1 : -1;
    let tx = Math.max(VIEW.RX + 18, Math.min(VIEW.RX + VIEW.RW - 18, S.x + prefSide * 54));
    const altTx = Math.max(VIEW.RX + 18, Math.min(VIEW.RX + VIEW.RW - 18, S.x - prefSide * 54));
    const hitsCar = (px, py) => cars.some(c => Math.abs(px - c.x) < c.w / 2 + 12 && Math.abs(py - c.y) < c.h / 2 + 12);
    let side = prefSide;
    if (hitsCar(tx, VIEW.PLAYER_Y + 6) && !hitsCar(altTx, VIEW.PLAYER_Y + 6)) {
      tx = altTx;
      side = -prefSide;
    }

    S.wreck = {
      x: S.x, y: VIEW.PLAYER_Y, vx: side * rnd(120, 175), vy: rnd(-35, 25),
      a: 0, va: side * 7, tx, ty: VIEW.PLAYER_Y + 6, sparkT: 0.35, fxT: 0
    };
    pushOutCars(S.wreck, cars);
    const landSpot = { x: S.x + rnd(-18, 18), y: Math.max(405, car.y - car.h / 2 - 14) };
    pushOutCars(landSpot, cars);
    S.rider = {
      phase: 'fly', t: 0, flyDur: 0.35,
      sx: S.x, sy: VIEW.PLAYER_Y, tx: landSpot.x, ty: landSpot.y,
      x: S.x, y: VIEW.PLAYER_Y, a: 0, angle: -Math.PI / 2,
      runSpeed: BALANCE.RIDER_RUN_SPEED, runT: 0, z: 0,
      mountT: BALANCE.MOUNT_DUR, mountMax: BALANCE.MOUNT_DUR
    };
    S.copsDeployed = false;
    S.cops.length = 0;
    for (let i = 0; i < 14; i++) addPart(S, S.x, 495, rnd(-150, 150), rnd(-150, 100), i % 2 ? '#fa3' : '#fff', rnd(0.25, 0.55), 4);
  }

  function hitPedestrian(S, o) {
    o.dead = true;
    S.slow = 0.45; S.shake = 6; S.gap = Math.max(8, S.gap - 6);
    S.wanted = Math.min(5, S.wanted + 2);
    S.lvlMistakes.peds++;
    breakCoinStreak(S);
    S.combo = 1; S.comboT = 0;
    damageBike(S, BALANCE.HP_PED_LOSS);
    if (S.hp > S.hpMax * 0.25) {
      S.msg = pick(L().satire.pedHit);
      S.msgT = 1.3;
    }
    bus.emit('sfx_ped');
    const coat = (o.style && o.style.coat) || '#e94';
    for (let i = 0; i < 18; i++) addPart(S, o.x, o.y, rnd(-150, 150), rnd(-110, 160), i % 3 ? '#b11' : '#f22', rnd(0.35, 0.8), rnd(3, 6));
    for (let i = 0; i < 4; i++) addDecal(S, o.x + rnd(-16, 16), o.y + rnd(-12, 12), rnd(6, 13), 'rgba(155,15,15,0.75)');
    S.halves.push({ x: o.x, y: o.y, vx: rnd(-140, -60), vy: rnd(-90, 40), a: 0, va: rnd(-10, -5), top: true, coat, life: 1.1 });
    S.halves.push({ x: o.x, y: o.y, vx: rnd(60, 140), vy: rnd(-90, 40), a: 0, va: rnd(5, 10), top: false, coat, life: 1.1 });
  }

  function finishGame(S) {
    const score = Math.floor(S.score);
    const prog = Math.min(0.95, S.lvlDist / goalMeters(S.lvl));
    if (prog >= 0.25) {
      const part = calcLevelPayout(S.lvl, S.lvlMistakes, S.stats.surfaceResist, prog * 0.35);
      store.addMoney(part.total);
      S.runCash = Math.round((S.runCash + part.total) * 100) / 100;
      S.partialPayout = part.total;
    }
    S.runCash = Math.round(S.runCash * 100) / 100;
    store.setBikeHp(S.bikeId, Math.max(Math.round(S.hpMax * 0.3), S.hp));
    bus.emit('sfx_over');
    store.saveRecord(score, S.lvl, S.catchReason);
    store.setScreen('over');
    bus.emit('score_changed', { score });
    bus.emit('game_over', {
      score,
      level: S.lvl,
      reason: S.catchReason,
      runCash: S.runCash,
      money: store.getMoney()
    });
  }

  function useNitro() {
    const S = getS();
    if (!S || store.getScreen() !== 'play' || S.rider || S.boost > 0) return;
    const need = S.trap ? BALANCE.TRAP_NITRO_NEED : BALANCE.NITRO_NEED;
    if (S.nitro < need) return;
    S.boost = BALANCE.NITRO_DUR;
    S.nitro = Math.max(0, S.nitro - (S.trap ? BALANCE.TRAP_NITRO_COST : BALANCE.NITRO_COST));
    S.slip = 0; S.spin = 0; S.slow = 0; S.shake = 5;
    bus.emit('sfx_nitro');
    if (S.trap) {
      S.trap = null;
      S.trapCd = Math.max(4.5, 9 - S.wanted * 0.7);
      S.score += 150 * S.combo;
      S.gap = Math.min(115, S.gap + 22);
      addPop(S, S.x, 455, L().msgs.escapedTrap, '#3ff');
    } else {
      addPop(S, S.x, 460, L().msgs.nitroPop, '#3cf');
    }
  }

  function steer(dir) {
    const S = getS();
    if (!S || store.getScreen() !== 'play') return;
    if (S.rider) {
      if (S.rider.phase === 'run' && S.wreck) {
        carsBuf.length = 0;
        for (const o of S.obs) if (o.k === 'car') carsBuf.push(o);
        moveAroundCars(S.rider, S.wreck.x, S.wreck.y, 12, carsBuf);
      } else if (S.rider.phase === 'mount') {
        S.rider.mountT = Math.max(0, S.rider.mountT - BALANCE.MOUNT_TAP_REDUCE);
      }
      return;
    }
    if (S.slip > 0) {
      S.x += dir * 18;
      S.slip = Math.max(0, S.slip - 0.28);
      return;
    }
    const prev = S.lane;
    S.lane = Math.max(0, Math.min(VIEW.LANES - 1, S.lane + dir));
    if (S.lane !== prev) bus.emit('sfx_steer');
  }

  function updatePoliceUnit(S, unit, dt, targetLane, targetY, canYield) {
    const halt = S.obs.find(o =>
      o.k === 'cw' && o.state !== 'green' &&
      o.peds.some(p => !p.dead && !p.waiting && p.x > VIEW.RX - 6 && p.x < VIEW.RX + VIEW.RW + 6) &&
      o.y < unit.y && o.y + 72 >= unit.y
    );
    if (halt) {
      if (canYield && !halt.yielded) {
        halt.yielded = true;
        S.wanted = Math.max(0, S.wanted - 1);
        S.msg = pick(L().satire.policeYield);
        S.msgT = 1.4;
      }
      unit.y = Math.max(unit.y, halt.y + 72);
      if (canYield) S.gap = Math.min(82, Math.max(S.gap, (unit.y - 560) / 1.35));
    } else {
      let rate;
      if (S.rider && targetY < unit.y) {
        rate = unit.y > VIEW.H + 20 ? 3.5 : 2.8;
      } else {
        rate = targetY < unit.y ? (unit.y > VIEW.H + 20 ? 6.5 : 4.5) : 3.4;
      }
      unit.y += (targetY - unit.y) * lerpK(rate, dt);
    }

    const ahead = ln => S.obs.some(o => o.k === 'car' && Math.abs(o.x - laneX(ln)) < 34 && o.y > unit.y - 170 && o.y < unit.y + 90);
    const beside = ln => S.obs.some(o => o.k === 'car' && Math.abs(o.x - laneX(ln)) < 34 && o.y > unit.y - 110 && o.y < unit.y + 100);
    let tl = halt ? unit.lane : targetLane;
    if (ahead(tl)) {
      let best = -1, bestD = 9;
      for (let i = 0; i < VIEW.LANES; i++) {
        if (!ahead(i)) {
          const d = Math.abs(i - targetLane);
          if (d < bestD) { bestD = d; best = i; }
        }
      }
      if (best >= 0) tl = best;
    }
    if (!halt && unit.lane !== tl) {
      const nx = unit.lane + Math.sign(tl - unit.lane);
      if (!beside(nx)) unit.lane = nx;
    }
    unit.x += (laneX(unit.lane) - unit.x) * lerpK(5, dt);

    if (S.rider) {
      for (const o of S.obs) {
        if (o.k === 'car' && Math.abs(o.x - unit.x) < 38 && o.y < unit.y && o.y + o.h / 2 + 44 > unit.y) {
          unit.y = Math.max(unit.y, o.y + o.h / 2 + 44);
        }
      }
      if (unit.stun > 0) unit.stun = Math.max(0, unit.stun - dt * 2);
      return;
    }

    if (unit.stun > 0) unit.stun -= dt;
    else if (unit.y < VIEW.H + 50) {
      for (const o of S.obs) if (o.k === 'car' && Math.abs(o.x - unit.x) < 40 && Math.abs(o.y - unit.y) < 75) {
        o.dead = true; unit.stun = 2.0; unit.y += 38;
        if (canYield) {
          S.gap = Math.min(95, S.gap + 16);
          S.wanted = Math.max(0, S.wanted - 1);
          S.msg = pick(L().satire.policeCrash);
          S.msgT = 1.4;
        }
        break;
      }
    }
  }

  function update(dt) {
    const S = getS();
    if (!S || store.getScreen() !== 'play') return;

    S.t += dt;
    if (S.inv > 0) S.inv -= dt;
    if (S.slow > 0) S.slow -= dt;
    if (S.roughT > 0) S.roughT -= dt;
    if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 28);
    if (S.comboT > 0) { S.comboT -= dt; if (S.comboT <= 0) S.combo = 1; }
    if (S.boost > 0) {
      S.boost -= dt;
      S.fxT -= dt;
      if (S.fxT <= 0) {
        S.fxT = 0.032;
        addPart(S, S.x + rnd(-4, 4), 522, rnd(-25, 25), rnd(140, 240), Math.random() < 0.5 ? '#3cf' : '#ff6', 0.22, 5);
      }
    }

    if (!S.rider) {
      if (S.slip > 0) {
        S.slip -= dt; S.spin += dt * 11 * S.sdir;
        S.vx *= Math.exp(-6 * dt);
        const massFactor = Math.sqrt(150 / S.stats.weight);
        S.x += S.sdir * (70 * massFactor * (1 - S.stats.surfaceResist * 0.65)) * dt;
        S.x = Math.max(VIEW.RX + 14, Math.min(VIEW.RX + VIEW.RW - 14, S.x));
        S.lane = Math.max(0, Math.min(VIEW.LANES - 1, Math.floor((S.x - VIEW.RX) / VIEW.LW)));
        S.decalT -= dt;
        if (S.decalT <= 0) { S.decalT = 0.05; addDecal(S, S.x, 514, 3, 'rgba(20,20,25,0.55)'); }
        if (S.slip <= 0) { S.spin = 0; S.lean = 0; }
      } else {
        const tx = laneX(S.lane);
        const mass = Math.max(0.5, S.stats.weight / 150);
        const stiffness = S.stats.handling * S.stats.handling * 0.95;
        const omega = Math.sqrt(stiffness / mass);
        const zeta = Math.max(0.76, Math.min(0.98, 1.0 - (S.stats.weight - 140) * 0.00085));
        const grip = S.roughT > 0 ? (0.45 + 0.55 * S.stats.surfaceResist) : 1;
        const sub = 2, sdt = dt / sub;
        for (let i = 0; i < sub; i++) {
          const ax = (tx - S.x) * (omega * omega * grip) - S.vx * (2 * zeta * omega * Math.sqrt(grip));
          S.vx += ax * sdt;
          S.vx = Math.max(-720, Math.min(720, S.vx));
          S.x += S.vx * sdt;
        }
        S.x = Math.max(VIEW.RX + 14, Math.min(VIEW.RX + VIEW.RW - 14, S.x));
        const targetLean = Math.max(-0.48, Math.min(0.48, S.vx * 0.00145));
        S.lean += (targetLean - S.lean) * lerpK(14 / Math.sqrt(mass), dt);
      }
    }

    const hpRatio = S.hpMax > 0 ? S.hp / S.hpMax : 0;
    const hpMul = hpRatio >= 0.75 ? 1 : (S.hp <= 0 ? 0.58 : BALANCE.HP_MIN_SPEED_MUL + (1 - BALANCE.HP_MIN_SPEED_MUL) * (hpRatio / 0.75));
    const roughMul = S.roughT > 0 ? (1 - 0.34 * (1 - S.stats.surfaceResist)) : 1;
    const speedMul = S.boost > 0 ? 1.25 * (0.85 + 0.15 * hpMul) : hpMul * roughMul * (S.slip > 0 ? (0.5 + 0.32 * S.stats.surfaceResist) : S.slow > 0 ? 0.72 : 1);
    const targetSp = S.rider ? 0 : Math.min(1650, baseSpeed(S) * speedMul);
    S.curSp += (targetSp - S.curSp) * lerpK(S.rider ? 14 : S.stats.accel, dt);
    const sp = S.curSp;

    if (!S.rider && hpRatio < 0.55) {
      S.bikeSmokeT -= dt;
      if (S.bikeSmokeT <= 0) {
        const ratio = hpRatio / 0.55;
        S.bikeSmokeT = 0.045 + 0.065 * ratio;
        const crit = hpRatio < 0.25;
        addPart(S, S.x + rnd(-4, 4), VIEW.PLAYER_Y + 18, rnd(-22, 22), rnd(60, 120), crit ? (Math.random() < 0.25 ? '#fa2' : '#333') : '#999', rnd(0.28, 0.5), crit ? 5 : 4);
      }
    }

    const refKmh = 50 + 22 * (S.lvl - 1);
    const speedAdv = Math.max(-0.25, Math.min(0.65, (S.stats.maxSpeed - refKmh) / 110));
    if (S.rider) {
      S.gap -= dt * (6.8 + S.lvl * 1.2) * (1 + 0.16 * S.wanted);
    } else if (S.boost > 0) {
      S.gap = Math.min(115, S.gap + dt * 26);
    } else if (S.slip > 0) {
      S.gap -= dt * 3.5 * (1 + 0.28 * S.wanted);
    } else if (S.slow > 0) {
      S.gap -= dt * 4.5 * (1 + 0.25 * S.wanted);
    } else {
      S.gap = Math.min(115, S.gap + dt * Math.max(-0.12, 1.7 + speedAdv - 0.36 * S.wanted));
    }

    S.scroll = (S.scroll + sp * dt) % 80;
    const metersStep = (sp / KMH_TO_PX / 3.6) * dt;
    S.dist += metersStep;
    S.lvlDist += metersStep;
    S.score += metersStep * S.combo;
    S.spawn -= dt * (sp > 20 ? 1 : 0);
    if (S.spawn <= 0) spawn(S);
    S.coinCd -= dt * (sp > 20 ? 1 : 0);
    if (S.coinCd <= 0) { spawnCoinLine(S); S.coinCd = rnd(1.4, 2.3); }
    if (!S.rider && S.coinStreak >= 10) {
      S.auraT -= dt;
      if (S.auraT <= 0) {
        S.auraT = S.coinStreak >= 50 ? 0.035 : 0.06;
        const auraCol = S.coinStreak >= 100 ? '#ff3cf7' : S.coinStreak >= 50 ? '#ff7b29' : S.coinStreak >= 25 ? '#38e8ff' : '#ffd84d';
        addPart(S, S.x + rnd(-5, 5), VIEW.PLAYER_Y + 18, rnd(-18, 18), rnd(55, 105), auraCol, 0.25, 3.5);
      }
    }
    if (S.banner) { S.banner.t -= dt; if (S.banner.t <= 0) S.banner = null; }
    if (S.flash) { S.flash.t -= dt; if (S.flash.t <= 0) S.flash = null; }
    S.msgT -= dt;

    for (const p of S.props) p.y += sp * dt;
    compact(S.props, p => p.y < VIEW.H + 90);

    S.lampDist -= sp * dt;
    if (S.lampDist <= 0) {
      S.lampDist += BALANCE.LAMP_STEP;
      const side = S.lampSide;
      S.lampSide = -S.lampSide;
      const nearCw = S.obs.some(o => o.k === 'cw' && Math.abs(o.y + 70) < 65);
      const hasLampNear = S.props.some(p => p.type === 'lamp' && p.side === side && Math.abs(p.y + 70) < BALANCE.LAMP_MIN_GAP);
      if (!nearCw && !hasLampNear && S.props.length < BALANCE.MAX_PROPS) {
        S.props.push({ type: 'lamp', side, x: side < 0 ? VIEW.RX - 14 : VIEW.RX + VIEW.RW + 14, y: -70, sz: 12, c: '#888' });
      }
    }

    S.propCd -= sp * dt;
    if (S.propCd <= 0) {
      S.propCd = rnd(52, 82);
      const nearCw = S.obs.some(o => o.k === 'cw' && Math.abs(o.y + 70) < 55);
      if (!nearCw && S.props.length <= 30) {
        if (!hasPropNear(S, -70, -1, 38)) spawnDecor(S, -70, -1);
        const yR = -70 + rnd(-12, 12);
        if (S.props.length <= 31 && !hasPropNear(S, yR, 1, 38)) spawnDecor(S, yR, 1);
      }
    }

    const py = VIEW.PLAYER_Y, pw = VIEW.PLAYER_W, ph = VIEW.PLAYER_H;
    for (const o of S.obs) {
      if (o.hitCd > 0) o.hitCd -= dt;
      if (o.k === 'cw') {
        o.y += sp * dt;
        if (o.state === 'yellow') {
          o.yellowT -= dt;
          if (o.yellowT <= 0) o.state = 'red';
        } else if (o.state === 'red' && o.peds.every(p => p.dead || p.waiting)) {
          o.state = 'green';
        }
        if (!o.passed && o.y > py + 30) {
          o.passed = true;
          if (!S.rider) S.nitro = Math.min(100, S.nitro + 10);
        }
        continue;
      }
      if (o.k === 'ped') {
        if (!o.waiting && o.cw.state !== 'yellow') {
          if (o.delay > 0) o.delay -= dt; else o.x += o.dir * o.v * dt;
        }
        o.y = o.cw.y + o.dy;
        if (o.dir > 0 ? o.x > VIEW.RX + VIEW.RW + 14 : o.x < VIEW.RX - 14) o.dead = true;
      } else {
        o.y += (sp - (o.v || 0)) * dt;
        if (o.crashed && o.y < VIEW.H) {
          o.smokeT -= dt;
          if (o.smokeT <= 0) {
            o.smokeT = 0.1;
            addPart(S, o.x + rnd(-6, 6), o.y - o.h / 2 + 6, rnd(-12, 12), rnd(-35, -15), '#888', 0.45, 5);
          }
        }
      }

      if (S.rider) continue;
      if (o.k === 'coin') {
        const distToBike = Math.hypot(S.x - o.x, py - o.y);
        if (distToBike < 54 && distToBike > 1) {
          o.x += (S.x - o.x) * lerpK(12, dt);
          o.y += (py - o.y) * lerpK(12, dt);
        }
      }
      const dx = Math.abs(o.x - S.x), dy = Math.abs(o.y - py);
      if (o.k === 'coin' && dx < 26 && dy < 28) {
        o.dead = true;
        S.runCoins++;
        S.coinStreak++;
        if (S.coinStreak > S.bestCoinStreak) S.bestCoinStreak = S.coinStreak;
        store.addMoney(COIN_VALUE);
        S.runCash = Math.round((S.runCash + COIN_VALUE) * 100) / 100;
        S.score += 15 * S.combo;
        addRing(S, o.x, o.y, 24, '#ffd84d', 0.24, 2);
        for (let i = 0; i < 4; i++) addPart(S, o.x, o.y, rnd(-65, 65), rnd(-65, 65), '#ffd84d', 0.25, 3);
        const rew = getCoinTierReward(S.coinStreak);
        if (rew) {
          store.addMoney(rew.bonus);
          S.runCash = Math.round((S.runCash + rew.bonus) * 100) / 100;
          S.nitro = Math.min(100, S.nitro + 12 + rew.tier * 6);
          bus.emit('sfx_coin_tier', { tier: rew.tier, streak: S.coinStreak, bonus: rew.bonus });
          bus.emit('coin_tier', { tier: rew.tier, streak: S.coinStreak, bonus: rew.bonus });
          triggerCoinTierFx(S, rew);
        } else {
          bus.emit('sfx_coin', { streak: S.coinStreak });
          if (S.coinStreak % 2 === 1) addPop(S, o.x, o.y - 10, '+$0.10', '#ffd84d');
        }
        continue;
      }
      if (o.k === 'fuel' && dx < (o.w + pw) / 2 + 4 && dy < (o.h + ph) / 2 + 4) {
        o.dead = true; S.nitro = Math.min(100, S.nitro + 40); S.score += 50 * S.combo;
        bus.emit('sfx_pickup');
        addPop(S, o.x, o.y, L().msgs.nitroFuel, '#3cf'); continue;
      }
      if (o.k === 'wrench' && dx < (o.w + pw) / 2 + 4 && dy < (o.h + ph) / 2 + 4) {
        o.dead = true;
        const heal = Math.max(25, Math.round(S.hpMax * 0.35));
        S.hp = Math.min(S.hpMax, S.hp + heal);
        if (S.hp > S.hpMax * 0.25) S.lowHpWarned = false;
        S.score += 40 * S.combo;
        bus.emit('sfx_pickup');
        addPop(S, o.x, o.y, L().msgs.repair, '#4f8');
        for (let i = 0; i < 8; i++) addPart(S, o.x, o.y, rnd(-80, 80), rnd(-80, 80), '#4f8', 0.35, 3);
        continue;
      }
      if (S.inv <= 0 && dx < (o.w + pw) / 2 && dy < (o.h + ph) / 2) {
        if (o.k === 'oil') {
          if (S.boost > 0) {
            if (!o.skipped) { o.skipped = true; addPop(S, S.x, 470, L().msgs.oilSkip, '#3cf'); }
          } else if (S.slip <= 0) {
            S.slip = Math.max(0.35, 1.45 * (1 - S.stats.surfaceResist * 0.72));
            S.sdir = Math.random() < 0.5 ? -1 : 1;
            S.gap = Math.max(8, S.gap - 3 * (1 - S.stats.surfaceResist * 0.6));
            S.shake = Math.max(S.shake, 5 * (1 - S.stats.surfaceResist * 0.5));
            S.lvlMistakes.oils++;
            breakCoinStreak(S);
            if (S.stats.surfaceResist < 0.65) { S.msg = L().msgs.oil; S.msgT = 1.2; }
            bus.emit('sfx_oil');
          }
        } else if (o.k === 'rough') {
          if (S.boost <= 0 && o.hitCd <= 0) {
            o.hitCd = 0.7;
            const resist = S.stats.surfaceResist;
            S.lvlMistakes.roughs++;
            if (resist >= 0.78) {
              S.roughT = 0.35;
              S.shake = Math.max(S.shake, 1.5);
              if (Math.random() < 0.35) addPop(S, S.x, 470, L().msgs.roughSmooth, '#4f8');
            } else {
              S.roughT = 0.85 * (1 - resist * 0.65);
              S.shake = Math.max(S.shake, 4.5 * (1 - resist * 0.5));
              S.gap = Math.max(8, S.gap - 2.2 * (1 - resist * 0.7));
              breakCoinStreak(S);
              bus.emit('sfx_rough');
              if (resist < 0.4) { S.msg = L().msgs.rough; S.msgT = 0.9; }
            }
          }
        } else if (o.k === 'ped') {
          hitPedestrian(S, o);
        } else if (o.k === 'car' && o.hitCd <= 0) {
          if (dy < (o.h + ph) / 2 - 12 && dx > (o.w + pw) / 2 - 14) {
            const push = S.x < o.x ? -1 : 1;
            const pushPx = Math.max(8, Math.round(15 * (160 / S.stats.weight)));
            S.lane = Math.max(0, Math.min(VIEW.LANES - 1, laneOf(o.x) + push));
            S.x = Math.max(VIEW.RX + 14, Math.min(VIEW.RX + VIEW.RW - 14, S.x + push * pushPx));
            S.vx = push * 140 * (160 / S.stats.weight);
            o.hitCd = 0.45; S.slow = 0.55; S.shake = 5; S.combo = 1; S.comboT = 0;
            S.gap = Math.max(8, S.gap - 5);
            S.lvlMistakes.sides++;
            breakCoinStreak(S);
            damageBike(S, BALANCE.HP_SIDE_LOSS);
            bus.emit('sfx_side');
            const cx = (S.x + o.x) / 2, cy = (py + o.y) / 2;
            for (let i = 0; i < 10; i++) addPart(S, cx, cy, push * rnd(40, 140), rnd(-80, 110), pick(['#ff6', '#fa2', '#fff']), 0.35, 3);
            addPop(S, S.x, 462, pick(L().satire.sideHit), '#fa4');
          } else {
            o.v = 0; o.targetV = 0; o.crashed = true; o.braking = true; o.hitCd = 2.0;
            startCrash(S, o);
          }
        }
      } else if ((o.k === 'car' || o.k === 'ped') && !o.nm && o.y > py + 15 && o.y < py + 70 && dx < (o.w + pw) / 2 + 42) {
        o.nm = true;
        S.combo = Math.min(5, S.combo + 1); S.comboT = 3.5;
        const pts = 25 * S.combo;
        S.score += pts; S.nitro = Math.min(100, S.nitro + 14);
        addPop(S, S.x, 465, `+${pts} x${S.combo}`, '#4f8');
      }
    }

    carsBuf.length = 0; cwsBuf.length = 0;
    for (const o of S.obs) {
      if (o.k === 'car') carsBuf.push(o);
      else if (o.k === 'cw' && (o.state === 'red' || o.state === 'yellow')) cwsBuf.push(o);
    }

    for (const o of carsBuf) {
      if (o.crashed) { o.v = 0; o.braking = true; continue; }
      let desiredV = o.targetV;
      const oLane = laneOf(o.x);
      for (const cw of cwsBuf) {
        if (o.y > cw.y + 24 && o.y < cw.y + 135 && oLane !== cw.free) {
          let mask = 0;
          for (const c of carsBuf) {
            if (c !== o && (c.cw === cw || (c.y > cw.y + 24 && c.y < cw.y + 135 && c.v < 15))) {
              mask |= (1 << laneOf(c.x));
            }
          }
          const cnt = (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1);
          if ((mask & (1 << oLane)) || cnt < 2) {
            desiredV = 0; o.cw = cw; break;
          }
        }
      }
      if (desiredV === 0) {
        o.v += (0 - o.v) * lerpK(7, dt);
        if (o.v < 2) o.v = 0;
      } else {
        o.v += (o.targetV - o.v) * lerpK(3.5, dt);
      }
    }
    for (const o of carsBuf) for (const p of carsBuf) {
      if (o === p || Math.abs(o.x - p.x) > 20) continue;
      const d = o.y - p.y;
      if (d > 0 && d < (o.h + p.h) / 2 + 16) {
        o.v = Math.min(o.v, p.v);
        if (d < (o.h + p.h) / 2 + 4) o.y = p.y + (o.h + p.h) / 2 + 4;
      }
    }
    for (const o of carsBuf) {
      o.braking = Boolean(o.crashed || o.v < o.targetV - 8 || o.v === 0);
    }

    if (S.rider) {
      const w = S.wreck, r = S.rider;
      const wk = lerpK(6, dt);
      w.x += (w.tx - w.x) * wk; w.y += (w.ty - w.y) * wk;
      pushOutCars(w, carsBuf);
      if (r.phase !== 'mount') {
        w.a += w.va * dt; w.va *= Math.exp(-4 * dt);
      }
      if (w.sparkT > 0) {
        w.sparkT -= dt; w.fxT -= dt;
        if (w.fxT <= 0) { w.fxT = 0.033; addPart(S, w.x, w.y, rnd(-60, 60), rnd(-40, 60), '#fa2', 0.25, 3); }
      }
      if (r.phase === 'fly') {
        r.t += dt;
        const u = Math.min(1, r.t / r.flyDur);
        r.x = r.sx + (r.tx - r.sx) * u; r.y = r.sy + (r.ty - r.sy) * u;
        r.z = Math.sin(u * Math.PI) * 18; r.a += dt * 10;
        if (u >= 1) {
          r.phase = 'run'; r.z = 0; r.a = 0;
          pushOutCars(r, carsBuf);
        }
      } else if (r.phase === 'run') {
        r.runT = (r.runT || 0) + dt;
        const runSpd = r.runSpeed * (r.runT > 1.6 ? 1.45 : 1);
        moveAroundCars(r, w.x, w.y, runSpd * dt, carsBuf);
        const d = Math.hypot(w.x - r.x, w.y - r.y);
        if (d < 20) {
          r.phase = 'mount';
          r.x = w.x; r.y = w.y;
        }
      } else if (r.phase === 'mount') {
        r.x = w.x; r.y = w.y;
        w.a += (0 - w.a) * lerpK(12, dt);
        r.mountT -= dt;
        if (r.mountT <= 0) {
          S.x = w.x; S.lane = laneOf(S.x); S.vx = 0; S.lean = 0;
          S.rider = null; S.wreck = null; S.cops.length = 0; S.copsDeployed = false;
          S.inv = 1.4; S.curSp = Math.min(180, kmhToPx(S.stats.maxSpeed) * 0.55);
          addPop(S, S.x, 460, L().msgs.escapedCrash, '#4f8');
        }
      }
    }

    const polTargetY = S.rider
      ? Math.max(S.wreck.y + 74, 560 + Math.max(0, S.gap) * 0.55)
      : (S.boost > 0 ? VIEW.H + 150 : 560 + Math.max(0, S.gap) * 1.35);
    const polTargetLane = S.rider ? laneOf(S.rider.x) : S.lane;
    updatePoliceUnit(S, S.pol, dt, polTargetLane, polTargetY, true);

    S.pol2.active = S.wanted >= 2;
    const pol2Lane = S.lane === 1 ? (S.t % 6 < 3 ? 0 : 2) : 1;
    const pol2TargetY = (!S.pol2.active || S.boost > 0) ? VIEW.H + 170 : polTargetY + 26;
    updatePoliceUnit(S, S.pol2, dt, pol2Lane, pol2TargetY, false);

    if (S.trap) {
      S.trap.t -= dt;
      if (S.trap.t <= 0) {
        S.caught = true;
        S.catchReason = L().ui.caughtTrap.replace('{name}', S.trap.name);
      }
    } else {
      S.trapCd -= dt;
      if (S.pol2.active && S.trapCd <= 0 && !S.rider && S.boost <= 0 && S.gap < 65 && S.pol.y < VIEW.H + 20) {
        if (S.nitro < 22) S.nitro = 22;
        const dur = Math.max(BALANCE.QTE_MIN_DUR, BALANCE.QTE_BASE_DUR - 0.08 * S.wanted);
        S.trap = { t: dur, max: dur, name: pick(L().satire.traps) };
        S.shake = 4;
        bus.emit('sfx_trap');
      }
    }

    if (S.rider) {
      if (!S.copsDeployed && S.pol.y <= S.wreck.y + BALANCE.POL_DEPLOY_DIST && S.pol.y <= VIEW.H + 15) {
        deployCopsFromCar(S);
      }
      if (S.copsDeployed) {
        for (const c of S.cops) {
          if (c.delay > 0) { c.delay -= dt; pushOutCars(c, carsBuf); continue; }
          const v = 68 + 7 * S.lvl + 9 * S.wanted;
          moveAroundCars(c, S.rider.x, S.rider.y, v * dt, carsBuf);
          const d = Math.hypot(S.rider.x - c.x, S.rider.y - c.y);
          if (d < 16) { S.caught = true; S.catchReason = L().ui.caughtAtBike; }
        }
      }
    } else {
      S.cops.length = 0;
      S.copsDeployed = false;
    }

    if (S.caught) { finishGame(S); return; }

    for (const d of S.decals) d.y += sp * dt;
    compact(S.decals, d => d.y < VIEW.H + 30);
    for (const h of S.halves) { h.x += h.vx * dt; h.y += (h.vy + sp * 0.55) * dt; h.a += h.va * dt; h.life -= dt; }
    compact(S.halves, h => h.life > 0);
    for (const p of S.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
    compact(S.parts, p => p.life > 0);
    for (const r of S.rings) { r.r += (r.maxR - r.r) * lerpK(8, dt); r.life -= dt; }
    compact(S.rings, r => r.life > 0);
    for (const p of S.pops) { p.y -= 38 * dt; p.life -= dt; }
    compact(S.pops, p => p.life > 0);
    compact(S.obs, o => !o.dead && o.y < VIEW.H + 90 && (o.x > -50 && o.x < VIEW.W + 50));

    if (S.gap <= 0) { S.caught = true; S.catchReason = L().ui.caught; finishGame(S); return; }

    const floored = Math.floor(S.score);
    if (floored !== lastReportedScore) {
      lastReportedScore = floored;
      bus.emit('score_changed', { score: floored });
    }

    if (S.lvlDist >= goalMeters(S.lvl)) {
      const payout = calcLevelPayout(S.lvl, S.lvlMistakes, S.stats.surfaceResist, 1);
      store.addMoney(payout.total);
      S.runCash = Math.round((S.runCash + payout.total) * 100) / 100;
      S.lastPayout = payout;
      S.score += 200 * S.lvl;

      store.setBikeHp(S.bikeId, S.hp);
      const clearedLvl = S.lvl;
      const nextLvl = clearedLvl + 1;
      store.setLevel(nextLvl);

      const m = S.lvlMistakes;
      const errCnt = m.crashes + m.sides + m.oils + m.roughs + m.peds;
      const stars = errCnt === 0 ? 3 : errCnt <= 2 ? 2 : 1;
      const lvScore = Math.floor(S.score);
      lastReportedScore = lvScore;

      S.levelSummary = {
        clearedLvl,
        nextLvl,
        payout,
        stars,
        mistakes: { ...m },
        runCoins: S.runCoins,
        bestCoinStreak: S.bestCoinStreak,
        score: lvScore
      };
      S.lvlMistakes = { crashes: 0, sides: 0, oils: 0, roughs: 0, peds: 0 };

      store.setScreen('level_clear');
      bus.emit('sfx_level');
      bus.emit('sfx_cash');
      bus.emit('level_up', {
        level: nextLvl,
        clearedLevel: clearedLvl,
        score: lvScore,
        cash: payout.total,
        totalCash: store.getMoney(),
        clean: payout.clean,
        stars
      });
      bus.emit('score_changed', { score: lvScore });
      return;
    }
  }

  const unsubs = [
    bus.on('ui_start', start),
    bus.on('ui_pause', () => { if (store.getScreen() === 'play') store.setScreen('pause'); }),
    bus.on('ui_resume', () => { if (store.getScreen() === 'pause') store.setScreen('play'); }),
    bus.on('ui_menu', () => store.setScreen('menu')),
    bus.on('ui_records', () => store.setScreen('records')),
    bus.on('ui_garage', () => store.setScreen('garage')),
    bus.on('ui_next_level', () => {
      const S = getS();
      start({
        level: store.getLevel(),
        keepScore: S ? S.score : 0,
        keepRunCash: S ? S.runCash : 0,
        fromLevelClear: true
      });
    }),
    bus.on('ui_repair', p => {
      const id = (p && p.bikeId) || store.getSelectedBikeId();
      const r = store.repairBike(id);
      if (r.ok) {
        const S = getS();
        if (S && S.bikeId === id) { S.hp = r.hp; S.lowHpWarned = false; }
        bus.emit('sfx_pickup');
      }
    }),
    bus.on('garage_select', p => { if (p && store.selectBike(p.bikeId)) bus.emit('sfx_steer'); }),
    bus.on('garage_buy', p => { if (p) { const r = store.buyBike(p.bikeId); if (r.ok) bus.emit('sfx_buy'); } }),
    bus.on('garage_upgrade', p => { if (p) { const r = store.upgradeBike(p.bikeId, p.stat); if (r.ok) bus.emit('sfx_buy'); } }),
    bus.on('input_pause_toggle', () => {
      const sc = store.getScreen();
      if (sc === 'play') store.setScreen('pause');
      else if (sc === 'pause') store.setScreen('play');
      else if (sc === 'garage' || sc === 'records') store.setScreen('menu');
    }),
    bus.on('input_confirm', () => {
      const sc = store.getScreen();
      if (sc === 'level_clear') bus.emit('ui_next_level');
      else if (sc !== 'play') start();
    }),
    bus.on('app_hidden', () => { if (store.getScreen() === 'play') store.setScreen('pause'); }),
    bus.on('input_steer', p => steer(p && p.dir ? p.dir : 0)),
    bus.on('input_nitro', useNitro)
  ];

  function destroy() {
    for (const u of unsubs) u();
  }

  return { start, update, steer, useNitro, destroy };
}
