// Исполнитель Canvas2D-отрисовки: процедурные модельки, Z-order слои, гараж и HUD в стиле сайта (без правил игры)
import {
  VIEW, THEMES, BALANCE, BIKES, BIKE_BRANCHES, UPGRADE_KEYS, UPGRADE_MAX,
  getLocaleData, laneX, goalMeters,
  getBikeById, getBikesByBranch, getUpgradeCost, getEffectiveBikeStats,
  getRepairCost, speedToKmh, formatMoney, getNextCoinTier
} from './profiles.js';
import { createSpriteBank } from './sprites.js';

const rnd = (a, b) => a + Math.random() * (b - a);

export function createRenderer({ canvas, container = null, store, bus, doc = null, win = null }) {
  const d = doc || (typeof document !== 'undefined' ? document : null);
  const w = win || (typeof window !== 'undefined' ? window : globalThis);
  const g = canvas.getContext('2d');
  const sprites = createSpriteBank(d);
  const btns = [];
  let DPR = 1;
  let viewBikeId = store.getSelectedBikeId();
  let viewBranch = getBikeById(viewBikeId).branch;

  function fit() {
    const dpr = typeof devicePixelRatio !== 'undefined' ? Math.min(2, devicePixelRatio) : 1;
    const isBody = !container || (d && (container === d.body || container === d.documentElement));
    const cw = isBody ? (typeof innerWidth !== 'undefined' ? innerWidth : VIEW.W) : (container.clientWidth || 0);
    const ch = isBody ? (typeof innerHeight !== 'undefined' ? innerHeight : VIEW.H) : (container.clientHeight || 0);
    if (cw <= 0 || ch <= 0) return false;
    DPR = dpr;
    canvas.width = VIEW.W * dpr;
    canvas.height = VIEW.H * dpr;
    const s = Math.min(cw / VIEW.W, ch / VIEW.H);
    canvas.style.width = VIEW.W * s + 'px';
    canvas.style.height = VIEW.H * s + 'px';
    canvas.style.left = (cw - VIEW.W * s) / 2 + 'px';
    canvas.style.top = (ch - VIEW.H * s) / 2 + 'px';
    canvas.style.margin = 0;
    bus.emit('renderer_resized');
    return true;
  }
  fit();

  const theme = S => THEMES[S ? (S.lvl - 1) % THEMES.length : 0];
  const L = () => getLocaleData(store.getLocale());

  function drawRoad(S) {
    const th = theme(S);
    const sc = S ? S.scroll : 0;
    g.fillStyle = th.grass; g.fillRect(0, 0, VIEW.W, VIEW.H);
    g.fillStyle = th.grassTex;
    for (let y = -80 + sc; y < VIEW.H; y += 80) {
      g.fillRect(8, y + 14, 12, 4); g.fillRect(VIEW.W - 22, y + 48, 12, 4);
    }
    g.fillStyle = th.side; g.fillRect(VIEW.RX - 11, 0, 11, VIEW.H); g.fillRect(VIEW.RX + VIEW.RW, 0, 11, VIEW.H);
    g.fillStyle = th.sideLine;
    for (let y = -80 + sc; y < VIEW.H; y += 40) {
      g.fillRect(VIEW.RX - 11, y, 11, 2); g.fillRect(VIEW.RX + VIEW.RW, y, 11, 2);
    }
    g.fillStyle = th.road; g.fillRect(VIEW.RX, 0, VIEW.RW, VIEW.H);
    // Колея износа по центру каждой полосы
    g.fillStyle = th.track;
    for (let i = 0; i < VIEW.LANES; i++) {
      const lx = laneX(i);
      g.fillRect(lx - 18, 0, 10, VIEW.H);
      g.fillRect(lx + 8, 0, 10, VIEW.H);
    }
    g.fillStyle = th.curb; g.fillRect(VIEW.RX - 2, 0, 2, VIEW.H); g.fillRect(VIEW.RX + VIEW.RW, 0, 2, VIEW.H);
    g.fillStyle = th.mark;
    for (let i = 1; i < VIEW.LANES; i++)
      for (let y = -80 + sc; y < VIEW.H; y += 80) g.fillRect(VIEW.RX + VIEW.LW * i - 2, y, 4, 40);
  }

  function drawCrosswalkGround(o) {
    g.fillStyle = 'rgba(255,210,40,0.65)';
    for (let i = 0; i < VIEW.LANES; i++) {
      const lx = laneX(i);
      g.beginPath(); g.moveTo(lx, o.y + 68); g.lineTo(lx - 8, o.y + 82); g.lineTo(lx + 8, o.y + 82); g.closePath(); g.fill();
    }
    g.fillStyle = '#dfe3e8';
    for (let x = VIEW.RX + 6; x < VIEW.RX + VIEW.RW - 6; x += 22) g.fillRect(x, o.y - 18, 12, 36);
    g.fillStyle = '#f1f3f5'; g.fillRect(VIEW.RX + 2, o.y + 34, VIEW.RW - 4, 4);
  }

  function drawCrosswalkLights(o, night) {
    for (const sx of [VIEW.RX - 13, VIEW.RX + VIEW.RW + 3]) {
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(sx + 1, o.y - 43, 10, 28);
      g.fillStyle = '#181c22'; g.fillRect(sx, o.y - 44, 10, 28);
      g.fillStyle = o.state === 'red' ? '#ff3b3b' : '#3a1414'; g.fillRect(sx + 2, o.y - 42, 6, 7);
      g.fillStyle = o.state === 'yellow' ? '#ffcc22' : '#3a3014'; g.fillRect(sx + 2, o.y - 34, 6, 7);
      g.fillStyle = o.state === 'green' ? '#36e86c' : '#14381c'; g.fillRect(sx + 2, o.y - 26, 6, 7);
      if (night || o.state === 'red') {
        const ly = o.state === 'red' ? o.y - 38 : o.state === 'yellow' ? o.y - 30 : o.y - 22;
        g.fillStyle = o.state === 'red' ? 'rgba(255,50,50,0.22)' : o.state === 'yellow' ? 'rgba(255,200,40,0.2)' : 'rgba(50,230,100,0.18)';
        g.beginPath(); g.arc(sx + 5, ly, 12, 0, 7); g.fill();
      }
    }
  }

  function drawPanel(x, y, w, h) {
    g.fillStyle = 'rgba(22, 30, 35, 0.86)';
    g.fillRect(x, y, w, h);
    g.strokeStyle = '#c85a32';
    g.lineWidth = 2;
    g.strokeRect(x, y, w, h);
  }

  function drawPlay(S) {
    if (g.setTransform) g.setTransform(DPR, 0, 0, DPR, 0, 0);
    const th = theme(S), loc = L(), walkClock = S.t * 14;
    g.save();
    if (S.shake > 0) g.translate(rnd(-S.shake, S.shake), rnd(-S.shake, S.shake));

    // Слой 1: дорога и колея
    drawRoad(S);
    // Слой 2: разметка переходов
    for (const o of S.obs) if (o.k === 'cw') drawCrosswalkGround(o);
    // Слой 3: декали, лужи масла и разбитый асфальт
    for (const d of S.decals) { g.fillStyle = d.c; g.beginPath(); g.arc(d.x, d.y, d.r, 0, 7); g.fill(); }
    for (const o of S.obs) {
      if (o.k === 'oil') sprites.drawOilPuddle(g, o.x, o.y, o.w, o.h);
      else if (o.k === 'rough') sprites.drawRoughPatch(g, o.x, o.y, o.w, o.h);
    }
    // Слой 4: бонусы, монетки и половинки сбитых пешеходов
    for (const o of S.obs) {
      if (o.k === 'coin') sprites.drawCoin(g, o.x, o.y, S.t, o.phase || 0);
      else if (o.k === 'fuel' || o.k === 'wrench') sprites.drawPickup(g, o.k, o.x, o.y, S.t);
    }
    for (const h of S.halves) {
      g.save(); g.translate(h.x, h.y); g.rotate(h.a);
      g.fillStyle = h.top ? '#ffd1a3' : (h.coat || '#e94'); g.fillRect(-5, -4, 10, 7);
      g.fillStyle = '#b11'; g.fillRect(-4, 2, 8, 3);
      g.restore();
    }
    // Слой 5: пешеходы, выбежавшие офицеры, байк и бегущий байкер в ДТП
    for (const o of S.obs) if (o.k === 'ped') {
      const moving = !(o.waiting || o.cw.state === 'yellow');
      sprites.drawPedestrian(g, o.x, o.y, o.dir, o.style, moving ? walkClock : 0);
    }
    for (const c of S.cops) {
      sprites.drawOfficer(g, c.x, c.y, c.angle !== undefined ? c.angle : -Math.PI / 2, walkClock);
    }
    if (S.wreck) {
      sprites.drawBikeModel(g, S.wreck.x, S.wreck.y, S.wreck.a, {
        down: !S.rider || S.rider.phase !== 'mount',
        night: th.night,
        t: S.t,
        bike: S.bike
      });
    }
    if (S.rider) {
      const r = S.rider;
      if (r.phase !== 'mount') {
        const ang = r.phase === 'fly' ? r.a : (r.angle !== undefined ? r.angle : 0);
        sprites.drawRiderOnFoot(g, r.x, r.y, r.z, ang, r.phase, walkClock);
        g.fillStyle = '#4f8'; g.font = 'bold 11px monospace'; g.textAlign = 'center';
        g.fillText(loc.hud.runToBike, S.wreck.x, S.wreck.y - 26);
      } else {
        const pct = Math.max(0, Math.min(1, 1 - r.mountT / r.mountMax));
        g.fillStyle = '#000'; g.fillRect(S.wreck.x - 26, S.wreck.y - 34, 52, 8);
        g.fillStyle = '#4f8'; g.fillRect(S.wreck.x - 25, S.wreck.y - 33, 50 * pct, 6);
        g.fillStyle = '#ff0'; g.font = 'bold 11px monospace'; g.textAlign = 'center';
        g.fillText(loc.hud.mounting, S.wreck.x, S.wreck.y - 40);
      }
    }
    // Слой 6: транспорт и полиция
    for (const o of S.obs) if (o.k === 'car') {
      sprites.drawCarModel(g, o.x, o.y, o.w, o.h, o.c, o.kind, {
        t: S.t,
        crashed: o.crashed,
        braking: o.braking,
        night: th.night
      });
    }
    if (!S.rider) {
      const tilt = S.slip > 0 ? S.spin : (S.lean || 0);
      sprites.drawBikeModel(g, S.x, VIEW.PLAYER_Y, tilt, {
        down: false,
        boost: S.boost > 0,
        night: th.night,
        inv: S.inv > 0,
        t: S.t,
        hp: S.hp,
        bike: S.bike
      });
    }
    sprites.drawCarModel(g, S.pol.x, S.pol.y, 46, 80, '#1f232e', 'sedan', {
      police: true,
      t: S.t,
      doorsOpen: Boolean(S.copsDeployed && S.rider),
      night: th.night
    });
    if (S.pol2.y < VIEW.H + 55) {
      sprites.drawCarModel(g, S.pol2.x, S.pol2.y, 46, 80, '#1f232e', 'sedan', {
        police: true,
        t: S.t + 0.3,
        night: th.night
      });
    }
    // Слой 7: придорожный декор и корпуса светофоров
    for (const p of S.props) sprites.drawPropModel(g, p, th.night);
    for (const o of S.obs) if (o.k === 'cw') drawCrosswalkLights(o, th.night);
    // Слой 8: ударные волны, частицы и всплывающий текст
    if (S.rings) {
      for (const r of S.rings) {
        g.save();
        g.globalAlpha = Math.max(0, r.life / r.max);
        g.strokeStyle = r.c;
        g.lineWidth = r.lw || 3;
        g.beginPath(); g.arc(r.x, r.y, r.r, 0, 7); g.stroke();
        g.restore();
      }
    }
    for (const p of S.parts) { g.fillStyle = p.c; g.fillRect(p.x - p.sz / 2, p.y - p.sz / 2, p.sz, p.sz); }
    g.font = 'bold 15px monospace'; g.textAlign = 'center';
    for (const p of S.pops) { g.fillStyle = p.c; g.fillText(p.text, p.x, p.y); }
    g.restore();

    // Слой 9: вспышка комбо-тира, эффекты скорости, баннер, QTE-захват, мигалка, HUD
    if (S.flash) {
      g.save();
      g.globalAlpha = Math.max(0, S.flash.t / S.flash.max);
      g.fillStyle = S.flash.c;
      g.fillRect(0, 84, VIEW.W, VIEW.H - 84);
      g.restore();
    }
    if (S.boost > 0 || S.curSp > 340) {
      const cnt = S.boost > 0 ? 7 : Math.min(7, 2 + Math.floor((S.curSp - 340) / 70));
      g.fillStyle = S.boost > 0 ? 'rgba(120,230,255,0.38)' : 'rgba(220,235,245,0.22)';
      const lineSp = S.boost > 0 ? 920 : 520 + S.curSp * 0.65;
      for (let i = 0; i < cnt; i++) {
        const lx = i % 2 ? rnd(4, 34) : rnd(VIEW.W - 36, VIEW.W - 6);
        g.fillRect(lx, (S.t * lineSp + i * 95) % VIEW.H, 2, 42);
      }
    }
    if (S.trap) {
      g.strokeStyle = Math.floor(S.t * 14) % 2 ? '#f22' : '#ff0'; g.lineWidth = 6;
      g.strokeRect(3, 87, VIEW.W - 6, VIEW.H - 90);
      drawPanel(45, 240, VIEW.W - 90, 74);
      g.fillStyle = '#ff4d4d'; g.font = 'bold 18px monospace'; g.textAlign = 'center';
      g.fillText(loc.hud.qtePrompt.replace('{name}', S.trap.name), VIEW.W / 2, 266);
      g.fillStyle = '#334'; g.fillRect(65, 282, VIEW.W - 130, 14);
      g.fillStyle = '#3cf'; g.fillRect(65, 282, (VIEW.W - 130) * (S.trap.t / S.trap.max), 14);
    }
    if (S.gap < 30 && S.boost <= 0) {
      g.fillStyle = Math.floor(S.t * 10) % 2 ? 'rgba(255,30,30,0.22)' : 'rgba(30,90,255,0.22)';
      g.fillRect(0, VIEW.H - 18, VIEW.W, 18);
    }

    // Шапка HUD в стиле сайта
    g.fillStyle = 'rgba(22, 30, 35, 0.86)'; g.fillRect(0, 0, VIEW.W, 84);
    g.fillStyle = '#c85a32'; g.fillRect(0, 82, VIEW.W, 2);

    const thName = loc.themes[(S.lvl - 1) % THEMES.length];
    g.fillStyle = '#fff'; g.font = 'bold 13px monospace'; g.textAlign = 'left';
    g.fillText(`${loc.hud.lvl} ${S.lvl} · ${thName}`, 10, 19);
    g.fillText(`${loc.hud.score} ${Math.floor(S.score)}${S.combo > 1 ? ' x' + S.combo : ''}`, 10, 38);
    g.fillStyle = '#fc3'; g.font = '13px monospace';
    g.fillText(`${loc.hud.wanted} ${'★'.repeat(S.wanted)}${'☆'.repeat(5 - S.wanted)}`, 10, 57);

    // Прочность байка
    const hpMax = S.hpMax || BALANCE.HP_MAX;
    const hpRatio = Math.max(0, Math.min(1, S.hp / hpMax));
    g.fillStyle = '#ccc'; g.font = '11px monospace'; g.fillText(loc.hud.hp, 10, 75);
    g.fillStyle = '#364148'; g.fillRect(54, 67, 102, 8);
    g.fillStyle = hpRatio > 0.55 ? '#4c4' : hpRatio > 0.25 ? '#fc3' : '#f33';
    g.fillRect(54, 67, 102 * hpRatio, 8);

    // Прогресс, дистанция полиции и нитро
    g.textAlign = 'right'; g.fillStyle = '#fff'; g.font = 'bold 12px monospace';
    g.fillText(loc.hud.goal, VIEW.W - 76, 17);
    g.fillStyle = '#364148'; g.fillRect(VIEW.W - 182, 22, 106, 8);
    g.fillStyle = '#4c4'; g.fillRect(VIEW.W - 182, 22, 106 * Math.min(1, S.lvlDist / goalMeters(S.lvl)), 8);
    g.fillStyle = '#364148'; g.fillRect(VIEW.W - 182, 35, 106, 6);
    g.fillStyle = S.gap < 25 ? '#f33' : '#fc3'; g.fillRect(VIEW.W - 182, 35, 106 * Math.min(1, Math.max(0, S.gap) / 80), 6);
    g.fillStyle = '#364148'; g.fillRect(VIEW.W - 182, 48, 106, 8);
    const nitroNeed = S.trap ? BALANCE.TRAP_NITRO_NEED : BALANCE.NITRO_NEED;
    g.fillStyle = S.nitro >= nitroNeed ? '#3cf' : '#578'; g.fillRect(VIEW.W - 182, 48, 106 * S.nitro / 100, 8);
    g.fillStyle = '#9ef'; g.font = '11px monospace';
    g.fillText(S.nitro >= nitroNeed ? loc.hud.nitroReady : loc.hud.nitro, VIEW.W - 76, 69);

    // Кнопка звука (x: W-66..W-40, y: 10..36)
    const muted = store.isMuted();
    g.fillStyle = muted ? '#4b2a2a' : '#2d3a42'; g.fillRect(VIEW.W - 66, 10, 26, 26);
    g.strokeStyle = '#c85a32'; g.lineWidth = 1; g.strokeRect(VIEW.W - 66, 10, 26, 26);
    g.fillStyle = '#fff';
    g.fillRect(VIEW.W - 60, 19, 4, 8);
    g.beginPath(); g.moveTo(VIEW.W - 56, 19); g.lineTo(VIEW.W - 50, 14); g.lineTo(VIEW.W - 50, 32); g.lineTo(VIEW.W - 56, 27); g.closePath(); g.fill();
    if (muted) {
      g.strokeStyle = '#ff5252'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(VIEW.W - 48, 16); g.lineTo(VIEW.W - 43, 29); g.moveTo(VIEW.W - 43, 16); g.lineTo(VIEW.W - 48, 29); g.stroke();
    } else {
      g.strokeStyle = '#8ef'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(VIEW.W - 50, 23, 5, -0.8, 0.8); g.stroke();
    }

    // Кнопка паузы (x: W-36..W-10, y: 10..36)
    g.fillStyle = '#2d3a42'; g.fillRect(VIEW.W - 36, 10, 26, 26);
    g.strokeStyle = '#c85a32'; g.lineWidth = 1; g.strokeRect(VIEW.W - 36, 10, 26, 26);
    g.fillStyle = '#fff'; g.fillRect(VIEW.W - 29, 15, 4, 16); g.fillRect(VIEW.W - 21, 15, 4, 16);

    // Баланс игрока и спидометр в правом нижнем углу шапки HUD
    g.textAlign = 'right';
    g.fillStyle = '#ffd84d'; g.font = 'bold 12px monospace';
    g.fillText(formatMoney(store.getMoney()), VIEW.W - 10, 61);
    const kmh = speedToKmh(S.curSp);
    g.fillStyle = kmh > 240 ? '#ff5252' : kmh > 160 ? '#ffd84d' : '#cfd8dc';
    g.font = 'bold 11px monospace';
    g.fillText(`${kmh} ${loc.hud.kmh}`, VIEW.W - 10, 77);

    // Плашка серии монеток без ошибок
    if (S.coinStreak > 0) {
      const nextT = getNextCoinTier(S.coinStreak);
      const streakCol = S.coinStreak >= 50 ? '#ff7b29' : S.coinStreak >= 25 ? '#38e8ff' : '#ffd84d';
      g.fillStyle = 'rgba(22, 30, 35, 0.85)';
      g.fillRect(8, 92, 130, 26);
      g.strokeStyle = streakCol;
      g.lineWidth = 1.5;
      g.strokeRect(8, 92, 130, 26);
      g.fillStyle = '#ffd84d';
      g.beginPath(); g.arc(20, 102, 5.5, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.font = 'bold 11px monospace'; g.textAlign = 'left';
      g.fillText(`${loc.hud.coinStreak}: ${S.coinStreak}/${nextT}`, 30, 105);
      g.fillStyle = '#25313a';
      g.fillRect(14, 111, 118, 4);
      g.fillStyle = streakCol;
      g.fillRect(14, 111, 118 * Math.min(1, S.coinStreak / nextT), 4);
    }

    // Баннер комбо-тира
    if (S.banner) {
      const b = S.banner;
      const age = b.max - b.t;
      const popScale = age < 0.14 ? 0.65 + (age / 0.14) * 0.45 : 1 + Math.sin(S.t * 14) * 0.03;
      g.save();
      g.translate(VIEW.W / 2, 148);
      g.scale(popScale, popScale);
      if (b.tier >= 3 && Math.floor(S.t * 16) % 2 === 0) {
        g.strokeStyle = '#fff'; g.lineWidth = 2;
        g.strokeRect(-146, -24, 292, 48);
      }
      g.fillStyle = 'rgba(18, 25, 30, 0.92)';
      g.fillRect(-140, -20, 280, 40);
      g.strokeStyle = b.c; g.lineWidth = 2.5;
      g.strokeRect(-140, -20, 280, 40);
      g.fillStyle = b.c; g.font = `bold ${b.tier >= 3 ? 17 : 15}px monospace`; g.textAlign = 'center';
      g.fillText(b.text, 0, 6);
      g.restore();
    }

    if (S.nitro >= nitroNeed && !S.rider) {
      g.fillStyle = S.trap ? '#ff3' : 'rgba(30,180,255,0.88)'; g.fillRect(VIEW.W - 74, VIEW.H - 74, 62, 46);
      g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.strokeRect(VIEW.W - 74, VIEW.H - 74, 62, 46);
      g.fillStyle = '#000'; g.font = 'bold 13px monospace'; g.textAlign = 'center';
      g.fillText(loc.hud.nitroBtn, VIEW.W - 43, VIEW.H - 46);
    }
    if (S.msgT > 0) { g.textAlign = 'center'; g.fillStyle = '#ff0'; g.font = 'bold 17px monospace'; g.fillText(S.msg, VIEW.W / 2, 195); }
  }

  function addBtn(x, y, w, h, label, action, opts = {}) {
    const {
      payload = null,
      bg = '#c85a32',
      border = '#ff9c6e',
      fg = '#fff',
      font = 'bold 18px monospace',
      disabled = false
    } = opts;
    g.save();
    if (disabled) g.globalAlpha = 0.45;
    g.fillStyle = bg; g.fillRect(x, y, w, h);
    g.strokeStyle = border; g.lineWidth = 1.5; g.strokeRect(x, y, w, h);
    g.fillStyle = fg; g.font = font; g.textAlign = 'center';
    g.fillText(label, x + w / 2, y + h / 2 + 6);
    g.restore();
    btns.push({ x, y, w, h, action, payload, disabled });
  }

  function btn(label, y, action, h = 50) {
    addBtn(70, y, 220, h, label, action, { font: 'bold 20px monospace' });
  }

  function title(t, c, y = 122) { g.fillStyle = c; g.font = 'bold 27px monospace'; g.textAlign = 'center'; g.fillText(t, VIEW.W / 2, y); }

  function drawWrappedText(text, x, y, maxW, lineH) {
    const words = String(text).split(' ');
    let line = '';
    let cy = y;
    for (const wWord of words) {
      const test = line ? `${line} ${wWord}` : wWord;
      const metrics = typeof g.measureText === 'function' ? g.measureText(test) : null;
      const mw = metrics && typeof metrics.width === 'number' ? metrics.width : test.length * 6.5;
      if (mw > maxW && line) {
        g.fillText(line, x, cy);
        line = wWord;
        cy += lineH;
      } else {
        line = test;
      }
    }
    if (line) g.fillText(line, x, cy);
  }

  function hasAffordableAction() {
    const money = store.getMoney();
    for (const b of BIKES) {
      if (!store.isBikeOwned(b.id) && store.isBikeUnlocked(b.id) && money + 1e-9 >= b.price) return true;
    }
    const sel = store.getSelectedBikeId();
    const upg = store.getBikeUpgrades(sel);
    for (const stat of UPGRADE_KEYS) {
      const lv = upg[stat] || 0;
      if (lv < UPGRADE_MAX && money + 1e-9 >= getUpgradeCost(sel, stat, lv)) return true;
    }
    return false;
  }

  function drawMenu() {
    if (g.setTransform) g.setTransform(DPR, 0, 0, DPR, 0, 0);
    const loc = L();
    const curBike = getBikeById(store.getSelectedBikeId());
    drawRoad(null); g.fillStyle = 'rgba(15,20,24,.68)'; g.fillRect(0, 0, VIEW.W, VIEW.H);
    drawPanel(26, 76, VIEW.W - 52, 434);
    title(loc.ui.title, '#ffdf4d', 114);
    sprites.drawBikeModel(g, VIEW.W / 2, 178, 0, { down: false, t: 0, bike: curBike });
    g.fillStyle = '#fff'; g.font = 'bold 13px monospace'; g.textAlign = 'center';
    g.fillText(`${loc.garage.bikes[curBike.id].name}  ·  ${formatMoney(store.getMoney())}`, VIEW.W / 2, 232);
    g.fillStyle = '#d5dde2'; g.font = '12px monospace';
    g.fillText(loc.ui.hintMove, VIEW.W / 2, 260);
    g.fillText(loc.ui.hintTrap, VIEW.W / 2, 282);
    btn(loc.ui.playLvl.replace('{lvl}', store.getLevel()), 310, 'ui_start', 48);
    addBtn(70, 370, 220, 48, loc.ui.garage, 'ui_garage', { bg: '#2c5364', border: '#8ecae6', font: 'bold 20px monospace' });
    btn(loc.ui.records, 430, 'ui_records', 48);
  }

  function drawGarage() {
    if (g.setTransform) g.setTransform(DPR, 0, 0, DPR, 0, 0);
    const loc = L();
    const money = store.getMoney();
    const selId = store.getSelectedBikeId();
    const branchList = getBikesByBranch(viewBranch);
    const bike = branchList.find(b => b.id === viewBikeId) || branchList[0];
    viewBikeId = bike.id;

    const brMeta = BIKE_BRANCHES[viewBranch] || BIKE_BRANCHES.starter;
    const owned = store.isBikeOwned(bike.id);
    const unlocked = store.isBikeUnlocked(bike.id);
    const isSelected = selId === bike.id;
    const upg = store.getBikeUpgrades(bike.id);
    const eff = getEffectiveBikeStats(bike.id, upg);
    const baseSt = bike.stats;

    drawRoad(null);
    g.fillStyle = 'rgba(12, 18, 22, 0.86)';
    g.fillRect(0, 0, VIEW.W, VIEW.H);

    // Шапка
    g.fillStyle = 'rgba(22, 30, 35, 0.94)'; g.fillRect(0, 0, VIEW.W, 48);
    g.fillStyle = '#c85a32'; g.fillRect(0, 46, VIEW.W, 2);
    addBtn(10, 10, 54, 28, '←', 'ui_menu', { bg: '#2d3a42', border: '#c85a32', font: 'bold 16px monospace' });
    g.fillStyle = '#ffdf4d'; g.font = 'bold 20px monospace'; g.textAlign = 'center';
    g.fillText(loc.garage.title, VIEW.W / 2, 30);
    g.fillStyle = '#ffd84d'; g.font = 'bold 15px monospace'; g.textAlign = 'right';
    g.fillText(formatMoney(money), VIEW.W - 12, 30);

    // 4 вкладки веток
    const branchOrder = ['starter', 'cruiser', 'sport', 'enduro'];
    branchOrder.forEach((bId, i) => {
      const bm = BIKE_BRANCHES[bId];
      const active = viewBranch === bId;
      const locked = Boolean(bm.requires && !store.isBikeOwned(bm.requires));
      const label = `${locked ? '🔒' : ''}${loc.garage.tabs[bId]}`;
      addBtn(10 + i * 86, 54, 82, 30, label, 'garage_tab', {
        payload: { branch: bId },
        bg: active ? '#c85a32' : '#243038',
        border: active ? '#ffdf4d' : bm.color,
        font: 'bold 11px monospace'
      });
    });

    // Описание ветки
    drawPanel(10, 90, 340, 56);
    g.fillStyle = '#d5dde2'; g.font = '11px monospace'; g.textAlign = 'left';
    drawWrappedText(loc.garage.branchDesc[viewBranch], 18, 105, 324, 13);
    g.fillStyle = '#ffdf4d'; g.font = 'bold 11px monospace';
    g.fillText(loc.garage.branchBest[viewBranch], 18, 139);

    // Переключатель 3 версий ветки
    branchList.forEach((b, i) => {
      const bOwned = store.isBikeOwned(b.id);
      const bUnlocked = store.isBikeUnlocked(b.id);
      const active = b.id === bike.id;
      const mark = selId === b.id ? '★' : bOwned ? '✓' : bUnlocked ? '' : '🔒';
      const lbl = `${mark}${loc.garage.bikes[b.id].short}`;
      addBtn(10 + i * 116, 152, 108, 32, lbl, 'garage_view', {
        payload: { bikeId: b.id },
        bg: active ? '#324856' : '#1b242b',
        border: active ? '#ffdf4d' : (bOwned ? '#4f8' : '#566470'),
        font: 'bold 12px monospace'
      });
    });

    // Карточка модели и статов
    drawPanel(10, 190, 340, 198);
    // Подиум с моделькой слева
    g.fillStyle = '#11171c'; g.fillRect(18, 198, 96, 138);
    g.strokeStyle = brMeta.color; g.lineWidth = 1.5; g.strokeRect(18, 198, 96, 138);
    g.save();
    g.translate(66, 254);
    g.scale(1.65, 1.65);
    sprites.drawBikeModel(g, 0, 0, 0, { down: false, t: 0, bike });
    g.restore();
    g.fillStyle = '#9fb0bc'; g.font = 'bold 11px monospace'; g.textAlign = 'center';
    g.fillText(`${loc.garage.tier.replace('{n}', bike.tier)} · ${eff.weight}${loc.garage.kg}`, 66, 300);
    g.fillStyle = owned ? '#4f8' : '#ffd84d'; g.font = 'bold 12px monospace';
    g.fillText(owned ? loc.garage.selected.replace('✓', '').trim() : `$${bike.price}`, 66, 315);
    const bikeHp = store.getBikeHp(bike.id);
    if (owned) {
      const hpFrac = eff.hp > 0 ? Math.max(0, Math.min(1, bikeHp / eff.hp)) : 1;
      g.fillStyle = '#25313a'; g.fillRect(26, 322, 80, 7);
      g.fillStyle = hpFrac > 0.55 ? '#4c4' : hpFrac > 0.25 ? '#fc3' : '#f33';
      g.fillRect(26, 322, 80 * hpFrac, 7);
    }

    // Название и 5 полосок статов справа
    g.fillStyle = '#fff'; g.font = 'bold 14px monospace'; g.textAlign = 'left';
    g.fillText(loc.garage.bikes[bike.id].name, 124, 212);

    const statRows = [
      ['maxSpeed', baseSt.maxSpeed, eff.maxSpeed, 670, v => `${v}`],
      ['accel', baseSt.accel, eff.accel, 21, v => `${v.toFixed(1)}`],
      ['handling', baseSt.handling, eff.handling, 34, v => `${v.toFixed(1)}`],
      ['hp', baseSt.hp, eff.hp, 310, v => `${v}`],
      ['surfaceResist', baseSt.surfaceResist, eff.surfaceResist, 1, v => `${Math.round(v * 100)}%`]
    ];
    statRows.forEach(([key, bVal, eVal, maxV, fmt], idx) => {
      const sy = 228 + idx * 22;
      g.fillStyle = '#b9c6cf'; g.font = '11px monospace'; g.textAlign = 'left';
      g.fillText(loc.garage.stats[key], 124, sy);
      const bx = 190, bw = 110;
      g.fillStyle = '#25313a'; g.fillRect(bx, sy - 8, bw, 8);
      const baseFrac = Math.min(1, bVal / maxV);
      const effFrac = Math.min(1, eVal / maxV);
      if (effFrac > baseFrac) {
        g.fillStyle = '#4f8'; g.fillRect(bx, sy - 8, bw * effFrac, 8);
      }
      g.fillStyle = brMeta.color; g.fillRect(bx, sy - 8, bw * baseFrac, 8);
      g.fillStyle = effFrac > baseFrac ? '#7aff9e' : '#e2eaef';
      g.font = '11px monospace'; g.textAlign = 'right';
      g.fillText(fmt(eVal), 342, sy);
    });

    // Главная кнопка карточки модели
    if (isSelected) {
      addBtn(20, 346, 320, 32, loc.garage.selected, 'ui_garage', { bg: '#224433', border: '#4f8', fg: '#9ef', font: 'bold 14px monospace', disabled: true });
    } else if (owned) {
      addBtn(20, 346, 320, 32, loc.garage.select, 'garage_select', { payload: { bikeId: bike.id }, bg: '#2e8b57', border: '#6ee7b7', font: 'bold 14px monospace' });
    } else if (!unlocked) {
      const reqName = bike.req ? loc.garage.bikes[bike.req].short : '';
      addBtn(20, 346, 320, 32, loc.garage.need.replace('{name}', reqName), 'ui_garage', { bg: '#2c333a', border: '#6c757d', fg: '#adb5bd', font: 'bold 13px monospace', disabled: true });
    } else {
      const canBuy = money >= bike.price;
      addBtn(20, 346, 320, 32, loc.garage.buy.replace('{price}', bike.price), 'garage_buy', {
        payload: { bikeId: bike.id },
        bg: canBuy ? '#c85a32' : '#4a2f28',
        border: canBuy ? '#ffdf4d' : '#7a5248',
        font: 'bold 14px monospace',
        disabled: !canBuy
      });
    }

    // Блок тюнинга и платной починки
    drawPanel(10, 394, 340, 162);
    const repCostGarage = owned ? getRepairCost(bike.id, bikeHp, eff.hp) : 0;
    g.fillStyle = '#ffdf4d'; g.font = 'bold 13px monospace';
    if (repCostGarage > 0) {
      g.textAlign = 'left';
      g.fillText(loc.garage.upgradesTitle, 22, 414);
      const canRepG = money + 1e-9 >= repCostGarage;
      addBtn(218, 398, 118, 22, `🔧 ${formatMoney(repCostGarage)}`, 'ui_repair', {
        payload: { bikeId: bike.id },
        bg: canRepG ? '#2e8b57' : '#3a4248',
        border: canRepG ? '#6ee7b7' : '#6c757d',
        font: 'bold 11px monospace',
        disabled: !canRepG
      });
    } else {
      g.textAlign = 'center';
      g.fillText(loc.garage.upgradesTitle, VIEW.W / 2, 414);
    }

    if (!owned) {
      g.fillStyle = '#9fb0bc'; g.font = '12px monospace';
      g.fillText(loc.garage.upgradesLocked, VIEW.W / 2, 480);
    } else {
      UPGRADE_KEYS.forEach((stat, idx) => {
        const uy = 428 + idx * 42;
        const curLvl = upg[stat] || 0;
        g.fillStyle = '#e5edf2'; g.font = 'bold 12px monospace'; g.textAlign = 'left';
        g.fillText(loc.garage.upgrades[stat], 22, uy + 18);

        for (let j = 0; j < UPGRADE_MAX; j++) {
          g.fillStyle = j < curLvl ? '#4f8' : '#26323a';
          g.fillRect(138 + j * 22, uy + 6, 16, 16);
          g.strokeStyle = j < curLvl ? '#b5ffd0' : '#50606b';
          g.lineWidth = 1;
          g.strokeRect(138 + j * 22, uy + 6, 16, 16);
        }

        if (curLvl >= UPGRADE_MAX) {
          addBtn(218, uy, 118, 28, loc.garage.max, 'ui_garage', {
            bg: '#243c2e', border: '#4f8', fg: '#9ef', font: 'bold 12px monospace', disabled: true
          });
        } else {
          const cost = getUpgradeCost(bike.id, stat, curLvl);
          const canUpg = money >= cost;
          addBtn(218, uy, 118, 28, `+1 $${cost}`, 'garage_upgrade', {
            payload: { bikeId: bike.id, stat },
            bg: canUpg ? '#c85a32' : '#4a2f28',
            border: canUpg ? '#ff9c6e' : '#6c5650',
            font: 'bold 12px monospace',
            disabled: !canUpg
          });
        }
      });
    }

    // В заезд
    addBtn(60, 568, 240, 52, loc.ui.raceLvl.replace('{lvl}', store.getLevel()), 'ui_start', {
      bg: '#2e8b57', border: '#6ee7b7', font: 'bold 20px monospace'
    });
  }

  function drawLevelClear(S) {
    const loc = L();
    drawPlay(S);
    g.fillStyle = 'rgba(10, 16, 20, 0.78)';
    g.fillRect(0, 0, VIEW.W, VIEW.H);
    drawPanel(16, 54, VIEW.W - 32, 540);

    const sum = (S && S.levelSummary) || {
      clearedLvl: store.getLevel(),
      nextLvl: store.getLevel() + 1,
      payout: { total: 0, clean: true, penaltyPct: 0 },
      stars: 3,
      runCoins: 0,
      bestCoinStreak: 0
    };
    const thName = loc.themes[(sum.clearedLvl - 1) % THEMES.length];

    g.fillStyle = '#ffdf4d'; g.font = 'bold 21px monospace'; g.textAlign = 'center';
    g.fillText(loc.ui.levelComplete.replace('{lvl}', sum.clearedLvl), VIEW.W / 2, 88);
    g.fillStyle = '#9fb0bc'; g.font = 'bold 12px monospace';
    g.fillText(thName, VIEW.W / 2, 108);

    g.fillStyle = '#ffd84d'; g.font = 'bold 26px monospace';
    g.fillText(`${'★'.repeat(sum.stars)}${'☆'.repeat(3 - sum.stars)}`, VIEW.W / 2, 138);

    // Блок награды
    g.fillStyle = 'rgba(16, 24, 28, 0.9)'; g.fillRect(28, 150, 304, 112);
    g.strokeStyle = '#3a4a54'; g.lineWidth = 1.5; g.strokeRect(28, 150, 304, 112);
    g.fillStyle = '#4f8'; g.font = 'bold 20px monospace';
    g.fillText(`${loc.ui.rewardLabel}: +${formatMoney(sum.payout.total)}`, VIEW.W / 2, 178);
    const tag = sum.payout.clean ? loc.ui.cleanBonus : loc.ui.penaltyTag.replace('{pct}', sum.payout.penaltyPct);
    g.fillStyle = sum.payout.clean ? '#7aff9e' : '#fc3'; g.font = 'bold 12px monospace';
    g.fillText(tag, VIEW.W / 2, 200);
    g.fillStyle = '#d5dde2'; g.font = '12px monospace';
    g.fillText(loc.ui.coinsStat.replace('{n}', sum.runCoins).replace('{s}', sum.bestCoinStreak), VIEW.W / 2, 224);
    g.fillStyle = '#ffd84d'; g.font = 'bold 15px monospace';
    g.fillText(`${loc.ui.balance}: ${formatMoney(store.getMoney())}`, VIEW.W / 2, 248);

    // Блок состояния байка и платной починки
    const selId = store.getSelectedBikeId();
    const curHp = store.getBikeHp(selId);
    const maxHp = store.getBikeMaxHp(selId);
    const repCost = getRepairCost(selId, curHp, maxHp);
    const hpFrac = maxHp > 0 ? Math.max(0, Math.min(1, curHp / maxHp)) : 1;

    g.fillStyle = 'rgba(16, 24, 28, 0.9)'; g.fillRect(28, 272, 304, 88);
    g.strokeStyle = repCost > 0 ? '#c85a32' : '#2a9d6e'; g.lineWidth = 1.5; g.strokeRect(28, 272, 304, 88);
    g.fillStyle = '#fff'; g.font = 'bold 13px monospace'; g.textAlign = 'left';
    g.fillText(loc.garage.bikes[selId].name, 38, 293);
    g.fillStyle = '#25313a'; g.fillRect(196, 282, 124, 10);
    g.fillStyle = hpFrac > 0.55 ? '#4c4' : hpFrac > 0.25 ? '#fc3' : '#f33';
    g.fillRect(196, 282, 124 * hpFrac, 10);
    g.fillStyle = '#b9c6cf'; g.font = '11px monospace'; g.textAlign = 'right';
    g.fillText(`${Math.round(curHp)}/${maxHp}`, 320, 306);

    if (repCost > 0) {
      const canRep = store.getMoney() + 1e-9 >= repCost;
      addBtn(40, 316, 280, 34, loc.ui.repairBtn.replace('{cost}', formatMoney(repCost)), 'ui_repair', {
        payload: { bikeId: selId },
        bg: canRep ? '#2e8b57' : '#3a4248',
        border: canRep ? '#6ee7b7' : '#6c757d',
        font: 'bold 14px monospace',
        disabled: !canRep
      });
    } else {
      g.fillStyle = '#4f8'; g.font = 'bold 13px monospace'; g.textAlign = 'center';
      g.fillText(loc.ui.bikeHealthy, VIEW.W / 2, 338);
    }

    // 3 главные кнопки: дальше / улучшить или купить / меню
    const canAct = hasAffordableAction();
    addBtn(36, 376, 288, 52, loc.ui.continueLvl.replace('{lvl}', sum.nextLvl), 'ui_next_level', {
      bg: '#2e8b57', border: '#6ee7b7', font: 'bold 19px monospace'
    });
    addBtn(36, 440, 288, 50, `${canAct ? '★ ' : ''}${loc.ui.upgradeOrBuy}`, 'ui_garage', {
      bg: '#c85a32', border: canAct ? '#ffdf4d' : '#ff9c6e', font: 'bold 17px monospace'
    });
    addBtn(76, 502, 208, 42, loc.ui.menu, 'ui_menu', {
      bg: '#2d3a42', border: '#8ecae6', font: 'bold 16px monospace'
    });
  }

  function drawPause(S) {
    const loc = L();
    drawPlay(S); g.fillStyle = 'rgba(10,15,18,.68)'; g.fillRect(0, 0, VIEW.W, VIEW.H);
    drawPanel(36, 92, VIEW.W - 72, 376);
    title(loc.ui.pause, '#ffdf4d');
    btn(loc.ui.resume, 270, 'ui_resume');
    btn(loc.ui.menu, 350, 'ui_menu');
  }

  function drawRecords() {
    if (g.setTransform) g.setTransform(DPR, 0, 0, DPR, 0, 0);
    const loc = L();
    drawRoad(null); g.fillStyle = 'rgba(15,20,24,.76)'; g.fillRect(0, 0, VIEW.W, VIEW.H);
    drawPanel(32, 86, VIEW.W - 64, 526);
    title(loc.ui.records, '#ffdf4d'); g.font = '17px monospace'; g.fillStyle = '#fff';
    const r = store.getRecords();
    if (!r.length) g.fillText(loc.ui.empty, VIEW.W / 2, 205);
    r.forEach((e, i) => {
      g.textAlign = 'left'; g.fillText((i + 1) + '. ' + e.s, 64, 190 + i * 31);
      g.textAlign = 'right'; g.fillText(e.d, VIEW.W - 64, 190 + i * 31);
    });
    btn(loc.ui.back, 534, 'ui_menu');
  }

  function drawOver(S) {
    const loc = L();
    drawPlay(S); g.fillStyle = 'rgba(10,15,18,.72)'; g.fillRect(0, 0, VIEW.W, VIEW.H);
    drawPanel(28, 76, VIEW.W - 56, 444);
    title((S && S.catchReason) || loc.ui.caught, '#ff5252', 120);
    g.fillStyle = '#fff'; g.font = '17px monospace'; g.textAlign = 'center';
    g.fillText(`${loc.ui.points}: ${Math.floor(S ? S.score : 0)}`, VIEW.W / 2, 168);
    g.fillText(`${loc.ui.levelLabel}: ${S ? S.lvl : 1}`, VIEW.W / 2, 194);
    g.fillStyle = '#4f8';
    g.fillText(`${loc.ui.runCash}: +${formatMoney(S ? (S.runCash || 0) : 0)}`, VIEW.W / 2, 224);
    g.fillStyle = '#ffd84d';
    g.fillText(`${loc.ui.balance}: ${formatMoney(store.getMoney())}`, VIEW.W / 2, 250);
    btn(loc.ui.retry, 298, 'ui_start', 48);
    addBtn(70, 360, 220, 48, loc.ui.garage, 'ui_garage', { bg: '#2c5364', border: '#8ecae6', font: 'bold 20px monospace' });
    btn(loc.ui.menu, 422, 'ui_menu', 48);
  }

  function render() {
    btns.length = 0;
    const screen = store.getScreen();
    const S = store.getRun();
    if (screen === 'play' && S) drawPlay(S);
    else if (screen === 'level_clear' && S) drawLevelClear(S);
    else if (screen === 'menu') drawMenu();
    else if (screen === 'garage') drawGarage();
    else if (screen === 'records') drawRecords();
    else if (screen === 'over') drawOver(S);
    else if (screen === 'pause' && S) drawPause(S);
  }

  function handlePress(px, py) {
    const screen = store.getScreen();
    if (screen === 'play') {
      const S = store.getRun();
      if (px > VIEW.W - 68 && px <= VIEW.W - 38 && py < 42) { bus.emit('ui_mute_toggle'); return; }
      if (px > VIEW.W - 40 && py < 42) { bus.emit('ui_pause'); return; }
      const nitroNeed = S && S.trap ? BALANCE.TRAP_NITRO_NEED : BALANCE.NITRO_NEED;
      if (S && px > VIEW.W - 78 && py > VIEW.H - 80 && S.nitro >= nitroNeed && !S.rider) {
        bus.emit('input_nitro');
        return;
      }
      bus.emit('input_steer', { dir: px < VIEW.W / 2 ? -1 : 1 });
      return;
    }
    for (const b of btns) {
      if (!b.disabled && px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
        bus.emit(b.action, b.payload);
        break;
      }
    }
  }

  const unsubs = [
    bus.on('input_press', p => { if (p) handlePress(p.x, p.y); }),
    bus.on('screen_changed', p => {
      if (p && p.screen === 'garage') {
        viewBikeId = store.getSelectedBikeId();
        viewBranch = getBikeById(viewBikeId).branch;
      }
    }),
    bus.on('garage_tab', p => {
      if (!p || !BIKE_BRANCHES[p.branch]) return;
      viewBranch = p.branch;
      const list = getBikesByBranch(viewBranch);
      const ownedInBranch = list.filter(b => store.isBikeOwned(b.id));
      viewBikeId = ownedInBranch.length ? ownedInBranch[ownedInBranch.length - 1].id : list[0].id;
      bus.emit('garage_ui_dirty');
    }),
    bus.on('garage_view', p => {
      if (!p || !p.bikeId) return;
      viewBikeId = p.bikeId;
      bus.emit('garage_ui_dirty');
    })
  ];

  if (w && w.addEventListener) w.addEventListener('resize', fit);
  let ro = null;
  if (typeof ResizeObserver !== 'undefined' && container) {
    ro = new ResizeObserver(fit);
    ro.observe(container);
  }

  function destroy() {
    for (const u of unsubs) u();
    sprites.clearCache();
    if (ro) ro.disconnect();
    if (w && w.removeEventListener) w.removeEventListener('resize', fit);
  }

  return { fit, render, handlePress, destroy, _sprites: sprites };
}
