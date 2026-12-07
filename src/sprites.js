// Процедурные векторные модельки и offscreen-кэш спрайтов (Canvas2D без внешних ассетов)

function rrect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function gradLinear(ctx, x0, y0, x1, y1, stops, fallback) {
  if (typeof ctx.createLinearGradient !== 'function') return fallback;
  const gr = ctx.createLinearGradient(x0, y0, x1, y1);
  if (!gr || typeof gr.addColorStop !== 'function') return fallback;
  for (let i = 0; i < stops.length; i++) gr.addColorStop(stops[i][0], stops[i][1]);
  return gr;
}

function gradRadial(ctx, x0, y0, r0, x1, y1, r1, stops, fallback) {
  if (typeof ctx.createRadialGradient !== 'function') return fallback;
  const gr = ctx.createRadialGradient(x0, y0, r0, x1, y1, r1);
  if (!gr || typeof gr.addColorStop !== 'function') return fallback;
  for (let i = 0; i < stops.length; i++) gr.addColorStop(stops[i][0], stops[i][1]);
  return gr;
}

export function createSpriteBank(doc = null) {
  const d = doc || (typeof document !== 'undefined' ? document : null);
  const canCache = Boolean(d && typeof d.createElement === 'function');
  const cache = new Map();

  function paintCarBase(ctx, w, h, color, kind, police) {
    const hw = w / 2, hh = h / 2;

    // Мягкая тень
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    rrect(ctx, -hw + 3, -hh + 5, w + 1, h + 1, 8);
    ctx.fill();

    // Колёса по углам
    ctx.fillStyle = '#141418';
    const wy = hh - 16;
    ctx.fillRect(-hw - 2, -wy - 5, 4, 12);
    ctx.fillRect(hw - 2, -wy - 5, 4, 12);
    ctx.fillRect(-hw - 2, wy - 7, 4, 12);
    ctx.fillRect(hw - 2, wy - 7, 4, 12);

    // Боковые зеркала
    ctx.fillStyle = '#222';
    ctx.fillRect(-hw - 3, -hh + 18, 4, 5);
    ctx.fillRect(hw - 1, -hh + 18, 4, 5);

    // Основной кузов с объёмным градиентом
    const bodyGrad = gradLinear(ctx, -hw, 0, hw, 0, [
      [0, 'rgba(0,0,0,0.22)'],
      [0.25, 'rgba(255,255,255,0.14)'],
      [0.75, 'rgba(255,255,255,0.06)'],
      [1, 'rgba(0,0,0,0.28)']
    ], color);
    ctx.fillStyle = color;
    if (kind === 'sport') {
      ctx.beginPath();
      ctx.moveTo(-hw + 6, -hh);
      ctx.lineTo(hw - 6, -hh);
      ctx.quadraticCurveTo(hw, -hh + 6, hw, -hh + 16);
      ctx.lineTo(hw, hh - 6);
      ctx.quadraticCurveTo(hw, hh, hw - 6, hh);
      ctx.lineTo(-hw + 6, hh);
      ctx.quadraticCurveTo(-hw, hh, -hw, hh - 6);
      ctx.lineTo(-hw, -hh + 16);
      ctx.quadraticCurveTo(-hw, -hh + 6, -hw + 6, -hh);
      ctx.closePath();
      ctx.fill();
    } else {
      rrect(ctx, -hw, -hh, w, h, kind === 'van' ? 5 : 8);
      ctx.fill();
    }
    if (bodyGrad !== color) {
      ctx.fillStyle = bodyGrad;
      ctx.fill();
    }

    // Линии капота и крыши
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-hw + 3, -hh + 4, w - 6, h - 8);

    if (kind === 'sport') {
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.fillRect(-4, -hh + 1, 3, h - 2);
      ctx.fillRect(1, -hh + 1, 3, h - 2);
      // Задний спойлер
      ctx.fillStyle = '#18181e';
      rrect(ctx, -hw + 2, hh - 8, w - 4, 5, 2);
      ctx.fill();
    } else if (kind === 'van') {
      // Крыша грузового отсека с рёбрами жёсткости
      ctx.fillStyle = '#e7eaee';
      rrect(ctx, -hw + 4, -hh + 26, w - 8, h - 34, 3);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      for (let ry = -hh + 34; ry < hh - 14; ry += 10) ctx.fillRect(-hw + 7, ry, w - 14, 2);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(-1, hh - 8, 2, 7);
    }

    // Ливрея полиции
    if (police) {
      ctx.fillStyle = '#f2f4f8';
      ctx.fillRect(-hw + 1, -12, w - 2, 26);
      ctx.fillStyle = '#1a1e2a';
      ctx.fillRect(-hw + 3, -hh + 20, w - 6, h - 38);
      ctx.fillStyle = '#f2f4f8';
      ctx.fillRect(-hw + 4, -8, w - 8, 18);
      // Силовой кенгурятник спереди
      ctx.fillStyle = '#adb5bd';
      ctx.fillRect(-hw + 6, -hh - 2, w - 12, 3);
      ctx.fillRect(-hw + 9, -hh - 2, 2, 4);
      ctx.fillRect(hw - 11, -hh - 2, 2, 4);
    }

    // Лобовое и заднее стёкла с градиентом и бликом
    const winGrad = gradLinear(ctx, 0, -hh + 10, 0, -hh + 28, [
      [0, '#1e3852'],
      [1, '#78b4e6']
    ], '#4a7ea8');
    ctx.fillStyle = winGrad;
    const frontY = kind === 'van' ? -hh + 9 : -hh + 13;
    rrect(ctx, -hw + 5, frontY, w - 10, 14, 3);
    ctx.fill();

    // Блик на лобовом стекле
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.beginPath();
    ctx.moveTo(-hw + 7, frontY + 1);
    ctx.lineTo(-hw + 15, frontY + 1);
    ctx.lineTo(-hw + 9, frontY + 13);
    ctx.lineTo(-hw + 6, frontY + 13);
    ctx.closePath();
    ctx.fill();

    if (kind !== 'van') {
      ctx.fillStyle = '#1e2c3a';
      rrect(ctx, -hw + 6, hh - 21, w - 12, 10, 2);
      ctx.fill();
    }

    // Крыша / шашки такси / люстра
    if (kind === 'taxi') {
      ctx.fillStyle = '#1c1c20';
      ctx.fillRect(-hw + 1, -2, 6, 4);
      ctx.fillRect(hw - 7, -2, 6, 4);
      ctx.fillStyle = '#ffdf33';
      rrect(ctx, -11, -5, 22, 8, 2);
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.fillRect(-7, -3, 3, 4);
      ctx.fillRect(-1, -3, 3, 4);
      ctx.fillRect(5, -3, 3, 4);
    }

    if (police) {
      ctx.fillStyle = '#222';
      rrect(ctx, -14, -13, 28, 7, 2);
      ctx.fill();
    }

    // Передние фары
    ctx.fillStyle = '#fff5b8';
    ctx.fillRect(-hw + 4, -hh + 1, 7, 3);
    ctx.fillRect(hw - 11, -hh + 1, 7, 3);
  }

  function getCachedCar(w, h, color, kind, police) {
    const key = `${kind}:${color}:${police ? 1 : 0}`;
    if (cache.has(key)) return cache.get(key);
    if (!canCache) return null;
    const scale = 2;
    const cw = w + 20, ch = h + 20;
    const c = d.createElement('canvas');
    c.width = cw * scale;
    c.height = ch * scale;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    if (typeof ctx.setTransform === 'function') {
      ctx.setTransform(scale, 0, 0, scale, cw * scale / 2, ch * scale / 2);
    }
    paintCarBase(ctx, w, h, color, kind, police);
    const entry = { canvas: c, cw, ch };
    cache.set(key, entry);
    return entry;
  }

  function drawCarModel(g, x, y, w, h, color, kind = 'sedan', opts = {}) {
    if (y > 700) return;
    const { police = false, t = 0, crashed = false, braking = false, doorsOpen = false, night = false } = opts;
    const hw = w / 2, hh = h / 2;

    // Ночной конус фар под передним бампером
    if (night) {
      const cone = gradLinear(g, x, y - hh, x, y - hh - 72, [
        [0, 'rgba(255,244,175,0.22)'],
        [1, 'rgba(255,244,175,0)']
      ], 'rgba(255,244,175,0.12)');
      g.fillStyle = cone;
      g.beginPath();
      g.moveTo(x - hw + 5, y - hh);
      g.lineTo(x - hw - 14, y - hh - 72);
      g.lineTo(x + hw + 14, y - hh - 72);
      g.lineTo(x + hw - 5, y - hh);
      g.closePath();
      g.fill();
    }

    const cached = typeof g.drawImage === 'function' ? getCachedCar(w, h, color, kind, police) : null;
    if (cached) {
      g.drawImage(cached.canvas, x - cached.cw / 2, y - cached.ch / 2, cached.cw, cached.ch);
    } else {
      g.save();
      g.translate(x, y);
      paintCarBase(g, w, h, color, kind, police);
      g.restore();
    }

    // Стоп-сигналы сзади (яркие при торможении)
    if (braking) {
      g.fillStyle = 'rgba(255,40,40,0.42)';
      g.beginPath(); g.arc(x - hw + 7, y + hh, 9, 0, 7); g.fill();
      g.beginPath(); g.arc(x + hw - 7, y + hh, 9, 0, 7); g.fill();
      g.fillStyle = '#ff3838';
    } else {
      g.fillStyle = '#922';
    }
    g.fillRect(x - hw + 3, y + hh - 4, 8, 4);
    g.fillRect(x + hw - 11, y + hh - 4, 8, 4);

    // Повреждения и аварийка после ДТП
    if (crashed) {
      g.fillStyle = '#1a1a1d';
      g.fillRect(x - hw + 6, y + hh - 7, w - 12, 4);
      g.strokeStyle = 'rgba(230,240,255,0.75)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x - 6, y + hh - 19); g.lineTo(x + 2, y + hh - 14); g.lineTo(x + 8, y + hh - 18);
      g.stroke();
      if (Math.floor(t * 6) % 2) {
        g.fillStyle = 'rgba(255,175,0,0.45)';
        g.beginPath(); g.arc(x - hw + 2, y + hh - 2, 7, 0, 7); g.fill();
        g.beginPath(); g.arc(x + hw - 2, y + hh - 2, 7, 0, 7); g.fill();
        g.fillStyle = '#ffb400';
        g.fillRect(x - hw, y + hh - 5, 5, 5); g.fillRect(x + hw - 5, y + hh - 5, 5, 5);
        g.fillRect(x - hw, y - hh, 5, 5); g.fillRect(x + hw - 5, y - hh, 5, 5);
      }
    }

    // Люстра и открытые двери полиции
    if (police) {
      const redActive = Math.floor(t * 10) % 2 === 0;
      g.fillStyle = redActive ? '#ff2b2b' : '#2f6bff';
      g.fillRect(x - 13, y - 12, 12, 5);
      g.fillStyle = redActive ? '#2f6bff' : '#ff2b2b';
      g.fillRect(x + 1, y - 12, 12, 5);

      const gx = redActive ? x - 7 : x + 7;
      const glow = gradRadial(g, gx, y - 10, 2, gx, y - 10, 26, [
        [0, redActive ? 'rgba(255,40,40,0.55)' : 'rgba(50,120,255,0.55)'],
        [1, 'rgba(0,0,0,0)']
      ], 'rgba(255,40,40,0.2)');
      g.fillStyle = glow;
      g.beginPath(); g.arc(gx, y - 10, 26, 0, 7); g.fill();

      if (doorsOpen) {
        g.fillStyle = '#151822';
        g.beginPath(); g.moveTo(x - hw, y - 12); g.lineTo(x - hw - 15, y - 24); g.lineTo(x - hw - 13, y - 18); g.lineTo(x - hw, y - 7); g.closePath(); g.fill();
        g.beginPath(); g.moveTo(x + hw, y - 12); g.lineTo(x + hw + 15, y - 24); g.lineTo(x + hw + 13, y - 18); g.lineTo(x + hw, y - 7); g.closePath(); g.fill();
        g.fillStyle = '#eef2f5';
        g.fillRect(x - hw - 12, y - 21, 5, 2);
        g.fillRect(x + hw + 7, y - 21, 5, 2);
      }
    }
  }

  function drawBikeModel(g, x, y, tilt, opts = {}) {
    const { down = false, boost = false, night = false, inv = false, t = 0, bike = null } = opts;
    if (inv && Math.floor(t * 16) % 2) return;

    const style = (bike && bike.bodyStyle) || 'classic';
    const baseColor = boost ? '#2bc4ff' : ((bike && bike.color) || '#d62828');
    const accentColor = boost ? '#a3e8ff' : ((bike && bike.accent) || '#f77f7f');

    g.save();
    g.translate(x, y);
    g.rotate(down ? 1.3 : tilt);
    if (style === 'moped') g.scale(0.88, 0.88);

    // Конус фары в ночной теме
    if (night && !down) {
      const beamY = style === 'cruiser' ? -27 : -22;
      const beam = gradLinear(g, 0, beamY, 0, -128, [
        [0, 'rgba(255,248,185,0.34)'],
        [1, 'rgba(255,248,185,0)']
      ], 'rgba(255,245,170,0.18)');
      g.fillStyle = beam;
      g.beginPath();
      g.moveTo(-4, beamY); g.lineTo(-34, -128); g.lineTo(34, -128); g.lineTo(4, beamY);
      g.closePath();
      g.fill();
    }

    // Тень
    g.fillStyle = 'rgba(0,0,0,0.36)';
    g.beginPath(); g.ellipse(3, 4, style === 'cruiser' ? 12 : 10, style === 'cruiser' ? 25 : 22, 0, 0, 7); g.fill();

    // Выхлоп при нитро
    if (boost && !down) {
      const fLen = 18 + Math.sin(t * 45) * 6;
      const pipes = style === 'moped' ? [4] : [-5, 3];
      for (const ex of pipes) {
        g.fillStyle = 'rgba(50,210,255,0.85)';
        g.beginPath(); g.moveTo(ex, 22); g.lineTo(ex + 2, 22); g.lineTo(ex + 1, 22 + fLen); g.closePath(); g.fill();
        g.fillStyle = '#fff59d';
        g.beginPath(); g.moveTo(ex + 0.5, 22); g.lineTo(ex + 1.5, 22); g.lineTo(ex + 1, 22 + fLen * 0.55); g.closePath(); g.fill();
      }
    }

    // Глушители
    g.fillStyle = '#adb5bd';
    if (style === 'moped') {
      g.fillRect(4, 8, 2, 11);
    } else if (style === 'cruiser') {
      g.fillStyle = '#dee2e6';
      g.fillRect(-8, 6, 3, 18);
      g.fillRect(5, 6, 3, 18);
    } else {
      g.fillRect(-6, 10, 2, 12);
      g.fillRect(4, 10, 2, 12);
    }

    // Колёса
    g.fillStyle = '#101216';
    if (style === 'cruiser') {
      rrect(g, -4, -27, 8, 13, 3); g.fill();
      rrect(g, -5.5, 9, 11, 15, 3); g.fill();
      g.fillStyle = '#adb5bd';
      g.fillRect(-1, -24, 2, 7);
      g.fillRect(-1, 12, 2, 8);
    } else if (style === 'sport') {
      rrect(g, -4, -23, 8, 13, 3); g.fill();
      rrect(g, -5, 9, 10, 14, 3); g.fill();
      g.fillStyle = accentColor;
      g.fillRect(-1, -20, 2, 7);
      g.fillRect(-1, 12, 2, 8);
    } else if (style === 'enduro') {
      rrect(g, -4.5, -24, 9, 14, 2); g.fill();
      rrect(g, -4.5, 9, 9, 15, 2); g.fill();
      // Зубастый протектор
      g.fillStyle = '#3a3f47';
      g.fillRect(-4.5, -21, 9, 2); g.fillRect(-4.5, -16, 9, 2);
      g.fillRect(-4.5, 13, 9, 2); g.fillRect(-4.5, 18, 9, 2);
    } else {
      const tw = style === 'moped' ? 6 : 8;
      rrect(g, -tw / 2, -23, tw, 14, 3); g.fill();
      rrect(g, -tw / 2, 9, tw, 14, 3); g.fill();
      g.fillStyle = '#6c757d';
      g.fillRect(-1, -20, 2, 8);
      g.fillRect(-1, 12, 2, 8);
    }

    // Вилка и руль
    let handleW = 22, handleY = -13;
    if (style === 'cruiser') {
      // Вынесенная хромированная вилка и широкий изогнутый руль
      g.fillStyle = '#e9ecef';
      g.fillRect(-2, -21, 4, 10);
      handleW = 26; handleY = -12;
      g.fillStyle = '#dee2e6';
      g.beginPath();
      g.moveTo(-13, handleY + 2);
      g.quadraticCurveTo(0, handleY - 3, 13, handleY + 2);
      g.lineWidth = 3;
      g.strokeStyle = '#dee2e6';
      g.stroke();
    } else if (style === 'sport') {
      g.fillStyle = '#adb5bd';
      g.fillRect(-2, -16, 4, 6);
      handleW = 16; handleY = -12;
      g.fillStyle = '#1d1f24';
      g.fillRect(-8, handleY, 16, 3);
    } else if (style === 'enduro') {
      g.fillStyle = '#ced4da';
      g.fillRect(-2, -18, 4, 8);
      handleW = 25; handleY = -13;
      g.fillStyle = '#222';
      g.fillRect(-12.5, handleY, 25, 3);
      // Защита рук (handguards)
      g.fillStyle = accentColor;
      rrect(g, -13.5, handleY - 2, 5, 4, 1); g.fill();
      rrect(g, 8.5, handleY - 2, 5, 4, 1); g.fill();
    } else {
      g.fillStyle = '#ced4da';
      g.fillRect(-2, -16, 4, 6);
      g.fillStyle = '#222';
      g.fillRect(-11, -13, 22, 3);
    }
    if (style !== 'enduro') {
      g.fillStyle = '#111';
      g.fillRect(-handleW / 2 - 1, handleY - 1, 3, 4);
      g.fillRect(handleW / 2 - 2, handleY - 1, 3, 4);
    }
    g.fillStyle = '#8ecae6';
    g.fillRect(-handleW / 2, handleY - 3, 3, 2);
    g.fillRect(handleW / 2 - 3, handleY - 3, 3, 2);

    // Кузов по классу
    if (style === 'moped') {
      // Площадка для ног + компактный щиток и сиденье
      g.fillStyle = '#252930';
      rrect(g, -5.5, -10, 11, 16, 3); g.fill();
      g.fillStyle = baseColor;
      rrect(g, -7, -15, 14, 7, 3); g.fill();
      rrect(g, -5.5, 4, 11, 14, 4); g.fill();
      g.fillStyle = '#1b1d22';
      rrect(g, -4, 3, 8, 11, 3); g.fill();
    } else if (style === 'moped150') {
      // Макси-скутер с широким обтекателем и мини-ветровиком
      g.fillStyle = baseColor;
      rrect(g, -8, -17, 16, 35, 6); g.fill();
      g.fillStyle = '#20262e';
      rrect(g, -5, -7, 10, 14, 3); g.fill();
      g.fillStyle = accentColor;
      g.fillRect(-2, -15, 4, 9);
      g.fillStyle = 'rgba(130,210,255,0.65)';
      rrect(g, -5, -18, 10, 5, 2); g.fill();
    } else if (style === 'cruiser') {
      // Кожаные боковые кофры
      g.fillStyle = '#3b2517';
      rrect(g, -11.5, 4, 5, 13, 2); g.fill();
      rrect(g, 6.5, 4, 5, 13, 2); g.fill();
      // Широкий каплевидный бак и массивный корпус
      g.fillStyle = baseColor;
      g.beginPath();
      g.moveTo(0, -17);
      g.quadraticCurveTo(9, -11, 8, 1);
      g.lineTo(5, 18);
      g.lineTo(-5, 18);
      g.lineTo(-8, 1);
      g.quadraticCurveTo(-9, -11, 0, -17);
      g.closePath();
      g.fill();
      g.fillStyle = accentColor;
      rrect(g, -3, -10, 6, 9, 2); g.fill();
    } else if (style === 'sport') {
      // Острый аэродинамический обтекатель и узкий хвост
      g.fillStyle = baseColor;
      g.beginPath();
      g.moveTo(0, -22);
      g.lineTo(8, -11);
      g.lineTo(6.5, 2);
      g.lineTo(3.5, 19);
      g.lineTo(-3.5, 19);
      g.lineTo(-6.5, 2);
      g.lineTo(-8, -11);
      g.closePath();
      g.fill();
      // Ветровое стекло + гоночные полосы
      g.fillStyle = '#122230';
      rrect(g, -4, -18, 8, 7, 2); g.fill();
      g.fillStyle = accentColor;
      g.fillRect(-2.5, -10, 2, 27);
      g.fillRect(0.5, -10, 2, 27);
    } else if (style === 'enduro') {
      // Алюминиевые кофры и защитные дуги
      g.fillStyle = '#aeb6bf';
      rrect(g, -11.5, 4, 5.5, 13, 1); g.fill();
      rrect(g, 6, 4, 5.5, 13, 1); g.fill();
      g.strokeStyle = '#dee2e6';
      g.lineWidth = 1.5;
      g.strokeRect(-8, -7, 16, 10);
      // Клюв и корпус
      g.fillStyle = baseColor;
      g.beginPath();
      g.moveTo(0, -22);
      g.lineTo(3.5, -16);
      g.lineTo(7, -8);
      g.lineTo(5, 18);
      g.lineTo(-5, 18);
      g.lineTo(-7, -8);
      g.lineTo(-3.5, -16);
      g.closePath();
      g.fill();
      g.fillStyle = accentColor;
      g.fillRect(-3, -9, 6, 8);
    } else {
      // Классический дорожный байк
      g.fillStyle = baseColor;
      ctxBikeBody(g);
      g.fillStyle = accentColor;
      g.fillRect(-2, -9, 4, 8);
    }

    // Фара и задний габарит
    const headY = style === 'cruiser' ? -22 : -21;
    g.fillStyle = '#fff3b0';
    rrect(g, -3, headY, 6, 3, 1); g.fill();
    g.fillStyle = '#ff2a2a';
    g.fillRect(-3, 18, 6, 2);

    // Байкер за рулём
    if (!down) {
      g.strokeStyle = '#1b1d22';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(-7, -3); g.lineTo(-handleW / 2 + 2, handleY + 1);
      g.moveTo(7, -3); g.lineTo(handleW / 2 - 2, handleY + 1);
      g.stroke();

      g.fillStyle = '#1b2028';
      rrect(g, -8, -5, 16, 12, 4); g.fill();
      g.fillStyle = style === 'sport' ? accentColor : (style === 'cruiser' ? '#5c3a21' : '#2a9d6e');
      g.fillRect(-6, -3, 12, 7);

      g.fillStyle = '#f1f3f5';
      g.beginPath(); g.arc(0, -5, 6.5, 0, 7); g.fill();
      g.fillStyle = '#16202a';
      g.beginPath(); g.arc(0, -7, 5, Math.PI * 1.15, Math.PI * 1.85); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.75)';
      g.fillRect(-3, -10, 3, 2);
    }
    g.restore();
  }

  function ctxBikeBody(ctx) {
    ctx.beginPath();
    ctx.moveTo(0, -19);
    ctx.quadraticCurveTo(7, -12, 6, 0);
    ctx.lineTo(4, 18);
    ctx.lineTo(-4, 18);
    ctx.lineTo(-6, 0);
    ctx.quadraticCurveTo(-7, -12, 0, -19);
    ctx.closePath();
    ctx.fill();
  }

  function drawPedestrian(g, x, y, dir, style = {}, walkPhase = 0) {
    const coat = style.coat || '#e94';
    const hair = style.hair || '#3a281d';
    const acc = style.accessory || 'none';
    const stride = Math.sin(walkPhase) * 3.5;

    g.save();
    g.translate(x, y);

    // Тень
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.beginPath(); g.ellipse(2, 4, 8, 5, 0, 0, 7); g.fill();

    // Поворот по направлению движения
    g.rotate(dir > 0 ? 0 : Math.PI);

    // Шагающие ноги
    g.fillStyle = '#263238';
    g.fillRect(-2 + stride, 2, 4, 5);
    g.fillRect(-2 - stride, -7, 4, 5);

    // Руки
    g.fillStyle = coat;
    g.fillRect(0 - stride * 0.6, -8, 4, 3);
    g.fillRect(0 + stride * 0.6, 5, 4, 3);

    // Куртка и плечи
    g.fillStyle = coat;
    rrect(g, -5, -7, 10, 14, 4); g.fill();

    // Сумка через плечо
    if (acc === 'bag') {
      g.fillStyle = '#5c3a21';
      g.fillRect(-6, 3, 5, 6);
    }

    // Голова и причёска
    g.fillStyle = '#ffd1a3';
    g.beginPath(); g.arc(1, 0, 5, 0, 7); g.fill();
    g.fillStyle = hair;
    g.beginPath(); g.arc(-1, 0, 4.8, Math.PI * 0.4, Math.PI * 1.6); g.fill();

    if (acc === 'cap') {
      g.fillStyle = '#2b589c';
      g.beginPath(); g.arc(0, 0, 5, 0, 7); g.fill();
      g.fillRect(2, -3, 5, 6);
    } else if (acc === 'umbrella') {
      g.fillStyle = 'rgba(40,145,230,0.9)';
      g.beginPath(); g.arc(0, 0, 10, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.45)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(-9, 0); g.lineTo(9, 0); g.moveTo(0, -9); g.lineTo(0, 9); g.stroke();
      g.fillStyle = '#eee';
      g.beginPath(); g.arc(0, 0, 1.5, 0, 7); g.fill();
    }
    g.restore();
  }

  function drawOfficer(g, x, y, angle = -Math.PI / 2, walkPhase = 0) {
    const stride = Math.sin(walkPhase) * 3.8;
    g.save();
    g.translate(x, y);

    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.beginPath(); g.ellipse(2, 5, 7, 5, 0, 0, 7); g.fill();

    g.rotate(angle);
    // Ноги
    g.fillStyle = '#11192e';
    g.fillRect(-3 + stride, 2, 5, 5);
    g.fillRect(-3 - stride, -7, 5, 5);

    // Дубинка в вытянутой руке
    g.fillStyle = '#1c3e8a';
    g.fillRect(1, 5, 6, 3);
    g.fillStyle = '#111';
    g.fillRect(5, 6, 8, 2);
    g.fillStyle = '#eee';
    g.fillRect(9, 6, 2, 2);

    // Синяя форма и золотые погоны
    g.fillStyle = '#1f499c';
    rrect(g, -5, -7, 10, 14, 3); g.fill();
    g.fillStyle = '#ffd43b';
    g.fillRect(-2, -7, 3, 2);
    g.fillRect(-2, 5, 3, 2);

    // Голова + фуражка с козырьком и кокардой
    g.fillStyle = '#ffd1a3';
    g.beginPath(); g.arc(1, 0, 4.6, 0, 7); g.fill();
    g.fillStyle = '#122854';
    g.beginPath(); g.arc(0, 0, 5.2, 0, 7); g.fill();
    g.fillStyle = '#111';
    g.fillRect(3, -3, 4, 6);
    g.fillStyle = '#ffd43b';
    g.fillRect(2, -1, 2, 2);

    g.restore();
  }

  function drawRiderOnFoot(g, x, y, z, angle, phase, walkPhase) {
    const stride = phase === 'run' ? Math.sin(walkPhase) * 3.8 : 0;
    const sc = 1 + z * 0.03;

    // Отбрасываемая тень на асфальте
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.beginPath(); g.ellipse(x + 2, y + 6, 7 + z * 0.12, 4.5 + z * 0.08, 0, 0, 7); g.fill();

    g.save();
    g.translate(x, y - z);
    g.rotate(angle);
    g.scale(sc, sc);

    if (phase === 'run') {
      g.fillStyle = '#181a1f';
      g.fillRect(-2 + stride, 2, 4, 5);
      g.fillRect(-2 - stride, -7, 4, 5);
    }
    g.fillStyle = '#1b2028';
    rrect(g, -5, -7, 10, 14, 4); g.fill();
    g.fillStyle = '#2a9d6e';
    g.fillRect(-3, -5, 6, 10);

    // Шлем с визором
    g.fillStyle = '#f1f3f5';
    g.beginPath(); g.arc(1, 0, 5.2, 0, 7); g.fill();
    g.fillStyle = '#16202a';
    g.fillRect(3, -3, 3, 6);
    g.restore();
  }

  function drawOilPuddle(g, x, y, w, h) {
    const rx = w / 2, ry = h / 2;
    g.fillStyle = '#0e0f14';
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, 7);
    g.ellipse(x - rx * 0.45, y + ry * 0.2, rx * 0.45, ry * 0.42, 0.3, 0, 7);
    g.ellipse(x + rx * 0.48, y - ry * 0.15, rx * 0.4, ry * 0.45, -0.2, 0, 7);
    g.fill();

    // Бензиновый радужный перелив
    g.fillStyle = 'rgba(130,65,190,0.55)';
    g.beginPath(); g.ellipse(x - 5, y - 2, rx * 0.5, ry * 0.4, 0.2, 0, 7); g.fill();
    g.fillStyle = 'rgba(40,195,180,0.45)';
    g.beginPath(); g.ellipse(x + 4, y + 2, rx * 0.35, ry * 0.28, -0.3, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.22)';
    g.beginPath(); g.ellipse(x - 8, y - 5, 5, 2.5, 0.1, 0, 7); g.fill();
  }

  function drawRoughPatch(g, x, y, w, h) {
    const rx = w / 2, ry = h / 2;
    g.fillStyle = 'rgba(46,43,39,0.88)';
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, 7);
    g.fill();
    g.strokeStyle = '#1f1d1a';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(x - rx * 0.7, y - 3);
    g.lineTo(x - rx * 0.2, y + 4);
    g.lineTo(x + rx * 0.35, y - 4);
    g.lineTo(x + rx * 0.75, y + 2);
    g.stroke();
    // Ямки и камушки гравия
    g.fillStyle = '#191715';
    g.beginPath(); g.ellipse(x - rx * 0.35, y + 2, 7, 4, 0.2, 0, 7); g.fill();
    g.beginPath(); g.ellipse(x + rx * 0.28, y - 3, 6, 3.5, -0.2, 0, 7); g.fill();
    g.fillStyle = '#8b8378';
    g.fillRect(x - rx * 0.5, y - 6, 3, 2);
    g.fillRect(x + 2, y + 5, 3, 2);
    g.fillRect(x + rx * 0.45, y + 1, 2, 2);
  }

  function drawCoin(g, x, y, t, phase = 0) {
    const spin = Math.cos(t * 7 + phase);
    const sx = Math.max(0.22, Math.abs(spin));
    g.fillStyle = 'rgba(255, 215, 60, 0.24)';
    g.beginPath(); g.arc(x, y, 13, 0, 7); g.fill();
    g.save();
    g.translate(x, y);
    g.scale(sx, 1);
    g.fillStyle = '#b8860b';
    g.beginPath(); g.arc(0, 0, 9.5, 0, 7); g.fill();
    g.fillStyle = '#ffd84d';
    g.beginPath(); g.arc(0, 0, 7.6, 0, 7); g.fill();
    g.fillStyle = 'rgba(255, 255, 255, 0.65)';
    g.fillRect(-3, -5, 2.5, 4);
    if (sx > 0.45) {
      g.fillStyle = '#7a4f00';
      g.font = 'bold 10px monospace';
      g.textAlign = 'center';
      g.fillText('$', 0, 3.5);
    }
    g.restore();
  }

  function drawPickup(g, kind, x, y, t) {
    const pulse = 1 + Math.sin(t * 7) * 0.08;
    g.save();
    g.translate(x, y);
    g.scale(pulse, pulse);

    if (kind === 'fuel') {
      g.fillStyle = 'rgba(30,175,255,0.26)';
      g.beginPath(); g.arc(0, 0, 17, 0, 7); g.fill();
      g.fillStyle = '#0b84e6';
      rrect(g, -9, -11, 18, 23, 5); g.fill();
      g.fillStyle = '#80d4ff';
      g.fillRect(-6, -8, 3, 17);
      g.fillStyle = '#ced4da';
      g.fillRect(-4, -14, 8, 4);
      g.fillStyle = '#fff';
      g.font = 'bold 13px monospace';
      g.textAlign = 'center';
      g.fillText('N', 1, 5);
    } else {
      g.fillStyle = 'rgba(45,215,95,0.26)';
      g.beginPath(); g.arc(0, 0, 17, 0, 7); g.fill();
      g.fillStyle = 'rgba(28,175,72,0.94)';
      g.beginPath(); g.arc(0, 0, 12, 0, 7); g.fill();
      g.strokeStyle = '#d8ffe4';
      g.lineWidth = 1.5;
      g.stroke();

      g.rotate(-0.75);
      g.fillStyle = '#f1f3f5';
      g.fillRect(-2, -7, 4, 14);
      g.beginPath(); g.arc(0, -7, 4.5, 0, 7); g.fill();
      g.beginPath(); g.arc(0, 7, 4.5, 0, 7); g.fill();
      g.fillStyle = 'rgba(28,175,72,0.94)';
      g.fillRect(-1.8, -11, 3.6, 4.5);
      g.fillRect(-1.8, 6.5, 3.6, 4.5);
    }
    g.restore();
  }

  function drawPropModel(g, p, night) {
    if (p.type === 'tree') {
      g.fillStyle = 'rgba(0,0,0,0.28)';
      g.beginPath(); g.arc(p.x + 4, p.y + 5, p.sz, 0, 7); g.fill();
      g.fillStyle = '#4a2e16';
      g.fillRect(p.x - 2, p.y - 2, 4, 8);
      if (p.variant === 'pine') {
        g.fillStyle = night ? '#132a1a' : '#1d4d27';
        g.beginPath(); g.arc(p.x, p.y, p.sz, 0, 7); g.fill();
        g.fillStyle = night ? '#1d3c25' : '#2c6e37';
        g.beginPath(); g.arc(p.x - 1, p.y - 1, p.sz * 0.72, 0, 7); g.fill();
        g.fillStyle = night ? '#2b5234' : '#40914c';
        g.beginPath(); g.arc(p.x - 2, p.y - 2, p.sz * 0.4, 0, 7); g.fill();
      } else {
        g.fillStyle = p.c;
        g.beginPath(); g.arc(p.x, p.y, p.sz, 0, 7); g.fill();
        g.beginPath(); g.arc(p.x - p.sz * 0.35, p.y + 2, p.sz * 0.65, 0, 7); g.fill();
        g.fillStyle = night ? '#273d27' : '#53a64b';
        g.beginPath(); g.arc(p.x - 3, p.y - 3, p.sz * 0.58, 0, 7); g.fill();
      }
    } else if (p.type === 'bush') {
      g.fillStyle = 'rgba(0,0,0,0.22)';
      g.beginPath(); g.arc(p.x + 2, p.y + 3, p.sz, 0, 7); g.fill();
      g.fillStyle = p.c;
      g.beginPath(); g.arc(p.x - 4, p.y, p.sz * 0.75, 0, 7); g.fill();
      g.beginPath(); g.arc(p.x + 4, p.y + 2, p.sz * 0.7, 0, 7); g.fill();
      g.beginPath(); g.arc(p.x, p.y - 3, p.sz * 0.7, 0, 7); g.fill();
      g.fillStyle = night ? '#2d472d' : '#65b85a';
      g.beginPath(); g.arc(p.x - 2, p.y - 4, p.sz * 0.35, 0, 7); g.fill();
    } else if (p.type === 'lamp') {
      const dir = p.side < 0 ? 1 : -1;
      const lx = p.x + dir * 24;
      const halo = gradRadial(g, lx, p.y, 2, lx, p.y, night ? 36 : 26, [
        [0, night ? 'rgba(255,235,140,0.34)' : 'rgba(255,240,160,0.16)'],
        [1, 'rgba(255,235,140,0)']
      ], 'rgba(255,235,140,0.14)');
      g.fillStyle = halo;
      g.beginPath(); g.arc(lx, p.y, night ? 36 : 26, 0, 7); g.fill();
      g.fillStyle = '#6c757d';
      g.beginPath(); g.arc(p.x, p.y, 3, 0, 7); g.fill();
      g.fillRect(p.side < 0 ? p.x : p.x - 16, p.y - 1.5, 16, 3);
      g.fillStyle = '#fff3b0';
      rrect(g, p.side < 0 ? p.x + 12 : p.x - 18, p.y - 2.5, 6, 5, 2); g.fill();
    } else if (p.type === 'house') {
      g.fillStyle = 'rgba(0,0,0,0.32)';
      rrect(g, p.x - 10 + 3, p.y - 21 + 4, 21, 42, 2); g.fill();
      g.fillStyle = p.c;
      rrect(g, p.x - 10, p.y - 21, 21, 42, 2); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.2)';
      g.fillRect(p.x - 10, p.y - 1, 21, 3);
      g.fillStyle = '#3d434a';
      g.fillRect(p.x - 5, p.y - 15, 7, 7);
      g.fillStyle = '#222';
      g.fillRect(p.x + 3, p.y - 12, 4, 4);
      g.fillStyle = night ? '#ffe066' : '#ffd166';
      g.fillRect(p.side < 0 ? p.x + 4 : p.x - 8, p.y + 6, 4, 6);
      g.fillRect(p.side < 0 ? p.x + 4 : p.x - 8, p.y + 14, 4, 5);
    } else if (p.type === 'sign') {
      g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(p.x, p.y - 3, 3, 9);
      g.fillStyle = '#868e96'; g.fillRect(p.x - 1, p.y - 4, 2, 8);
      g.fillStyle = '#1c7ed6'; rrect(g, p.x - 7, p.y - 9, 14, 9, 2); g.fill();
      g.fillStyle = '#fff'; g.fillRect(p.x - 4, p.y - 6, 8, 2);
      g.fillRect(p.x - 2, p.y - 3, 4, 1.5);
    } else {
      g.fillStyle = 'rgba(0,0,0,0.24)'; g.fillRect(p.x - 3, p.y - 9, 9, 20);
      g.fillStyle = '#8d5524'; rrect(g, p.x - 4, p.y - 10, 7, 18, 1); g.fill();
      g.fillStyle = '#6c3e16'; g.fillRect(p.x - 2, p.y - 10, 1, 18);
      g.fillStyle = '#343a40'; g.fillRect(p.x - 4, p.y - 8, 7, 2); g.fillRect(p.x - 4, p.y + 5, 7, 2);
    }
  }

  return {
    drawCarModel,
    drawBikeModel,
    drawPedestrian,
    drawOfficer,
    drawRiderOnFoot,
    drawOilPuddle,
    drawRoughPatch,
    drawCoin,
    drawPickup,
    drawPropModel,
    clearCache: () => cache.clear()
  };
}
