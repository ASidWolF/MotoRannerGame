// Профили, палитры и словарь локалей игры (без игровой логики)

export const VIEW = Object.freeze({
  W: 360,
  H: 640,
  RX: 40,
  RW: 280,
  LANES: 3,
  LW: 280 / 3,
  PLAYER_Y: 500,
  PLAYER_W: 14,
  PLAYER_H: 30,
  METERS_PER_PX: 0.05
});

export const laneX = i => VIEW.RX + VIEW.LW * (i + 0.5);
export const laneOf = x => Math.max(0, Math.min(VIEW.LANES - 1, Math.round((x - VIEW.RX) / VIEW.LW - 0.5)));
export const KMH_TO_PX = 2.1;
export const kmhToPx = kmh => Math.max(0, (kmh || 0) * KMH_TO_PX);
export const speedToKmh = px => Math.max(0, Math.round((px || 0) / KMH_TO_PX));
export const goalMeters = lvl => 260 + 180 * lvl + 25 * lvl * lvl;

export const THEMES = Object.freeze([
  { id: 'suburbs', name: 'ПРИГОРОД', grass: '#2d6a2d', grassTex: '#265b26', road: '#424448', track: '#36383c', side: '#777c80', sideLine: '#5a5f64', curb: '#d9dde0', mark: '#cfd4d8', accent: '#4f8', night: false },
  { id: 'downtown', name: 'ЦЕНТР', grass: '#4f575f', grassTex: '#434a52', road: '#3a3c42', track: '#2f3137', side: '#8b929a', sideLine: '#6b727a', curb: '#eef2f5', mark: '#dde2e6', accent: '#3cf', night: false },
  { id: 'industrial', name: 'ПРОМЗОНА', grass: '#5e5340', grassTex: '#4f4535', road: '#46413b', track: '#39342f', side: '#6c655c', sideLine: '#554f47', curb: '#cbb896', mark: '#dc5', night: false },
  { id: 'night', name: 'НОЧНОЙ РЕЙД', grass: '#15211a', grassTex: '#101813', road: '#25272f', track: '#1c1e25', side: '#3d424d', sideLine: '#2b2f38', curb: '#8e96a8', mark: '#9ab0c8', accent: '#c85a32', night: true }
]);

export const CAR_TYPES = Object.freeze([
  { kind: 'sedan', w: 42, h: 76, cols: ['#c33', '#37c', '#3a5', '#a4c'], vmin: 26, vmax: 46 },
  { kind: 'taxi', w: 42, h: 76, cols: ['#eb2'], vmin: 34, vmax: 56 },
  { kind: 'van', w: 46, h: 96, cols: ['#789', '#a75', '#587'], vmin: 18, vmax: 34 },
  { kind: 'sport', w: 40, h: 74, cols: ['#e33', '#f72', '#3bf'], vmin: 44, vmax: 68 }
]);

export const DECOR_TYPES = Object.freeze(['tree', 'bush', 'house', 'sign', 'bench']);

export const PED_STYLES = Object.freeze({
  coats: ['#d9534f', '#e89038', '#4cae4c', '#5bc0de', '#a569bd', '#d4ac0d'],
  hairs: ['#2c221e', '#6f4e37', '#c89d54', '#a93226', '#7f8c8d'],
  accessories: ['none', 'none', 'bag', 'cap', 'umbrella']
});

export const BALANCE = Object.freeze({
  BASE_SPEED: 275,
  SPEED_PER_LVL: 40,
  LAMP_STEP: 170,
  LAMP_MIN_GAP: 260,
  MAX_PROPS: 34,
  MAX_PARTS: 75,
  MAX_DECALS: 32,
  NITRO_DUR: 2.3,
  NITRO_COST: 35,
  NITRO_NEED: 30,
  TRAP_NITRO_COST: 25,
  TRAP_NITRO_NEED: 20,
  QTE_BASE_DUR: 1.35,
  QTE_MIN_DUR: 0.95,
  CRASH_GAP_PENALTY: 7,
  RIDER_RUN_SPEED: 135,
  COP_DELAY: 0.45,
  HP_MAX: 100,
  HP_SIDE_LOSS: 14,
  HP_REAR_LOSS: 28,
  HP_PED_LOSS: 8,
  HP_WRENCH_HEAL: 35,
  HP_SMOKE_THRESHOLD: 55,
  HP_CRIT_THRESHOLD: 25,
  HP_MIN_SPEED_MUL: 0.65,
  MOUNT_DUR: 0.34,
  MOUNT_TAP_REDUCE: 0.09,
  POL_DEPLOY_DIST: 118
});

export const BIKE_BRANCHES = Object.freeze({
  starter: { id: 'starter', order: 0, requires: null, color: '#c85a32' },
  cruiser: { id: 'cruiser', order: 1, requires: 'classic_250', color: '#a8383b' },
  sport: { id: 'sport', order: 2, requires: 'classic_250', color: '#00b4d8' },
  enduro: { id: 'enduro', order: 3, requires: 'classic_250', color: '#2a9d6e' }
});

export const BIKES = Object.freeze([
  { id: 'moped_50', branch: 'starter', tier: 1, step: 1, req: null, price: 0, bodyStyle: 'moped', color: '#d4a037', accent: '#f6d58e', stats: { maxSpeed: 50, accel: 2.2, handling: 10.2, hp: 75, surfaceResist: 0.15, weight: 85 } },
  { id: 'moped_150', branch: 'starter', tier: 2, step: 2, req: 'moped_50', price: 550, bodyStyle: 'moped150', color: '#2d9cdb', accent: '#90d5ff', stats: { maxSpeed: 72, accel: 3.1, handling: 11.8, hp: 90, surfaceResist: 0.22, weight: 125 } },
  { id: 'classic_250', branch: 'starter', tier: 3, step: 3, req: 'moped_150', price: 1400, bodyStyle: 'classic', color: '#c85a32', accent: '#ffb28c', stats: { maxSpeed: 100, accel: 4.3, handling: 13.5, hp: 105, surfaceResist: 0.30, weight: 165 } },

  { id: 'cruiser_1', branch: 'cruiser', tier: 4, step: 1, req: 'classic_250', price: 3200, bodyStyle: 'cruiser', color: '#7f2b2b', accent: '#e0c097', stats: { maxSpeed: 135, accel: 7.2, handling: 10.6, hp: 150, surfaceResist: 0.32, weight: 255 } },
  { id: 'cruiser_2', branch: 'cruiser', tier: 5, step: 2, req: 'cruiser_1', price: 6800, bodyStyle: 'cruiser', color: '#4a2c5a', accent: '#d8b4fe', stats: { maxSpeed: 195, accel: 10.2, handling: 11.1, hp: 185, surfaceResist: 0.38, weight: 310 } },
  { id: 'cruiser_3', branch: 'cruiser', tier: 6, step: 3, req: 'cruiser_2', price: 13500, bodyStyle: 'cruiser', color: '#262b36', accent: '#f5c542', stats: { maxSpeed: 275, accel: 14.2, handling: 11.6, hp: 225, surfaceResist: 0.42, weight: 375 } },

  { id: 'sport_1', branch: 'sport', tier: 4, step: 1, req: 'classic_250', price: 3400, bodyStyle: 'sport', color: '#e63946', accent: '#ffffff', stats: { maxSpeed: 160, accel: 4.8, handling: 18.5, hp: 85, surfaceResist: 0.18, weight: 168 } },
  { id: 'sport_2', branch: 'sport', tier: 5, step: 2, req: 'sport_1', price: 7200, bodyStyle: 'sport', color: '#00b4d8', accent: '#caf0f8', stats: { maxSpeed: 255, accel: 6.4, handling: 22.0, hp: 94, surfaceResist: 0.20, weight: 185 } },
  { id: 'sport_3', branch: 'sport', tier: 6, step: 3, req: 'sport_2', price: 14500, bodyStyle: 'sport', color: '#ff6b00', accent: '#ffe066', stats: { maxSpeed: 400, accel: 8.5, handling: 26.0, hp: 104, surfaceResist: 0.22, weight: 198 } },

  { id: 'enduro_1', branch: 'enduro', tier: 4, step: 1, req: 'classic_250', price: 3200, bodyStyle: 'enduro', color: '#2a9d6e', accent: '#c9f2d8', stats: { maxSpeed: 148, accel: 5.8, handling: 14.8, hp: 125, surfaceResist: 0.68, weight: 190 } },
  { id: 'enduro_2', branch: 'enduro', tier: 5, step: 2, req: 'enduro_1', price: 7000, bodyStyle: 'enduro', color: '#3d7a4a', accent: '#d9e59f', stats: { maxSpeed: 220, accel: 8.0, handling: 16.4, hp: 145, surfaceResist: 0.80, weight: 220 } },
  { id: 'enduro_3', branch: 'enduro', tier: 6, step: 3, req: 'enduro_2', price: 14000, bodyStyle: 'enduro', color: '#d97706', accent: '#fef08a', stats: { maxSpeed: 325, accel: 11.0, handling: 18.2, hp: 165, surfaceResist: 0.92, weight: 248 } }
]);

export const LEVEL_PROFILES = Object.freeze([
  { id: 'suburbs', oilProb: 0.16, roughProb: 0.12, crossProb: 0.24, spawnMul: 1.0, carSpeedBonus: 0, damageMul: 1.0, favored: 'starter' },
  { id: 'downtown', oilProb: 0.11, roughProb: 0.06, crossProb: 0.29, spawnMul: 0.88, carSpeedBonus: 6, damageMul: 1.0, favored: 'sport' },
  { id: 'industrial', oilProb: 0.23, roughProb: 0.26, crossProb: 0.18, spawnMul: 1.04, carSpeedBonus: -3, damageMul: 1.05, favored: 'enduro' },
  { id: 'night', oilProb: 0.16, roughProb: 0.14, crossProb: 0.22, spawnMul: 0.92, carSpeedBonus: 10, damageMul: 1.18, favored: 'cruiser' }
]);

export const getLevelProfile = lvl => LEVEL_PROFILES[(Math.max(1, lvl) - 1) % LEVEL_PROFILES.length];

export const UPGRADE_KEYS = Object.freeze(['engine', 'handling', 'armor']);
export const UPGRADE_MAX = 3;

export const getBikeById = id => BIKES.find(b => b.id === id) || BIKES[0];
export const getBikesByBranch = branch => BIKES.filter(b => b.branch === branch);

const UPG_TIER_BASE = [30, 65, 130, 260, 520, 950];
const UPG_LVL_MUL = [1, 1.6, 2.4];

export function getUpgradeCost(bikeId, stat, curLvl) {
  if (curLvl >= UPGRADE_MAX) return 0;
  const bike = getBikeById(bikeId);
  return Math.round((UPG_TIER_BASE[bike.tier - 1] || 30) * (UPG_LVL_MUL[curLvl] || 1));
}

export const COIN_VALUE = 0.1;

export const COIN_TIERS = Object.freeze([
  { count: 10, bonus: 10, tier: 1, color: '#ffd84d' },
  { count: 25, bonus: 50, tier: 2, color: '#38e8ff' },
  { count: 50, bonus: 200, tier: 3, color: '#ff7b29' },
  { count: 100, bonus: 1000, tier: 4, color: '#ff3cf7' }
]);

export function getCoinTierReward(streak) {
  if (streak <= 0) return null;
  if (streak === 10) return COIN_TIERS[0];
  if (streak === 25) return COIN_TIERS[1];
  if (streak === 50) return COIN_TIERS[2];
  if (streak >= 100 && streak % 100 === 0) return COIN_TIERS[3];
  return null;
}

export function getNextCoinTier(streak) {
  if (streak < 10) return 10;
  if (streak < 25) return 25;
  if (streak < 50) return 50;
  if (streak < 100) return 100;
  return (Math.floor(streak / 100) + 1) * 100;
}

export function formatMoney(val) {
  const v = Math.round((Number(val) || 0) * 100) / 100;
  return Number.isInteger(v) ? `$${v}` : `$${v.toFixed(2)}`;
}

const REPAIR_PER_HP = [0.25, 0.5, 0.9, 1.5, 2.4, 3.6];

export function getRepairCost(bikeId, curHp, maxHp) {
  const missing = Math.max(0, (maxHp || 0) - (curHp || 0));
  if (missing <= 0.5) return 0;
  const bike = getBikeById(bikeId);
  const rate = REPAIR_PER_HP[bike.tier - 1] || 0.25;
  return Math.max(5, Math.round(missing * rate));
}

export function getEffectiveBikeStats(bikeId, upg = {}) {
  const s = getBikeById(bikeId).stats;
  const eng = Math.max(0, Math.min(UPGRADE_MAX, upg.engine || 0));
  const hnd = Math.max(0, Math.min(UPGRADE_MAX, upg.handling || 0));
  const arm = Math.max(0, Math.min(UPGRADE_MAX, upg.armor || 0));
  return {
    maxSpeed: Math.round(s.maxSpeed * (1 + eng * 0.22)),
    accel: +(s.accel * (1 + eng * 0.15)).toFixed(2),
    handling: +(s.handling * (1 + hnd * 0.10)).toFixed(2),
    hp: Math.round(s.hp * (1 + arm * 0.12)),
    surfaceResist: +Math.min(0.96, s.surfaceResist + hnd * 0.04).toFixed(2),
    weight: Math.round(s.weight * (1 - hnd * 0.04))
  };
}

export function calcLevelPayout(lvl, mistakes = {}, surfaceResist = 0.15, progressRatio = 1) {
  const base = 120 + lvl * 85;
  const crashes = mistakes.crashes || 0;
  const sides = mistakes.sides || 0;
  const oils = mistakes.oils || 0;
  const roughs = mistakes.roughs || 0;
  const peds = mistakes.peds || 0;
  const rawMistakes = crashes + sides + oils + roughs + peds;
  const penalty =
    crashes * 0.22 +
    sides * 0.10 +
    oils * 0.10 * (1 - surfaceResist * 0.6) +
    roughs * 0.06 * (1 - surfaceResist * 0.75) +
    peds * 0.12;
  const clean = rawMistakes === 0;
  const cleanMul = clean ? 1.5 : Math.max(0.35, +(1 - penalty).toFixed(2));
  const total = Math.max(10, Math.round(base * cleanMul * Math.max(0, Math.min(1, progressRatio))));
  return {
    lvl,
    base,
    clean,
    cleanMul,
    penaltyPct: Math.min(65, Math.round(penalty * 100)),
    total
  };
}

export const I18N = Object.freeze({
  ru: {
    themes: ['ПРИГОРОД', 'ЦЕНТР', 'ПРОМЗОНА', 'НОЧНОЙ РЕЙД'],
    hud: {
      lvl: 'УР',
      score: 'ОЧКИ',
      wanted: 'РОЗЫСК',
      hp: 'ПРОЧН',
      goal: 'ЦЕЛЬ',
      nitro: 'НИТРО',
      nitroReady: 'НИТРО ↑',
      nitroBtn: 'НИТРО',
      runToBike: 'ЖМИ ←/→ К БАЙКУ!',
      mounting: 'САДИТСЯ! ЖМИ ←/→',
      qtePrompt: '{name}! ЖМИ НИТРО ↑',
      coinStreak: 'СЕРИЯ',
      kmh: 'км/ч'
    },
    ui: {
      title: 'MOTO RUNNER',
      play: 'ИГРАТЬ',
      garage: 'ГАРАЖ',
      race: 'В ЗАЕЗД',
      records: 'РЕКОРДЫ',
      pause: 'ПАУЗА',
      resume: 'ПРОДОЛЖИТЬ',
      menu: 'МЕНЮ',
      retry: 'ЕЩЁ РАЗ',
      back: 'НАЗАД',
      empty: 'пока пусто',
      caught: 'ПОЙМАН!',
      caughtAtBike: 'СХВАЧЕН У БАЙКА!',
      caughtTrap: 'ЗАДЕРЖАН ({name})!',
      hintMove: '←/→ или тап — полосы | ↑ — нитро',
      hintTrap: 'Уходи от захватов нитрой! M — звук',
      points: 'Очки',
      levelLabel: 'Уровень',
      runCash: 'Заезд',
      balance: 'Баланс',
      cleanBonus: 'ЧИСТО x1.5',
      penaltyTag: 'ШТРАФ -{pct}%',
      levelComplete: 'УРОВЕНЬ {lvl} ПРОЙДЕН!',
      continueLvl: 'ДАЛЬШЕ · УР.{lvl}',
      upgradeOrBuy: 'УЛУЧШИТЬ / КУПИТЬ',
      repairBtn: 'ПОЧИНИТЬ {cost}',
      bikeHealthy: 'БАЙК ЦЕЛ (100%)',
      coinsStat: 'Монет: {n}  ·  Серия: {s}',
      rewardLabel: 'Награда',
      playLvl: 'ИГРАТЬ · УР.{lvl}',
      raceLvl: 'В ЗАЕЗД · УР.{lvl}'
    },
    msgs: {
      oil: 'МАСЛО! РУЛИ ←/→',
      oilSkip: 'ПРОСКОЧИЛ!',
      rough: 'ЯМЫ! ТРЯСКА',
      roughSmooth: 'ПОДВЕСКА ГАСИТ!',
      nitroPop: 'НИТРО!',
      nitroFuel: '+НИТРО',
      repair: '+РЕМОНТ',
      escapedTrap: 'УШЁЛ ОТ ЗАХВАТА! +150',
      escapedCrash: 'УШЁЛ С ДТП! ★+1',
      levelClear: 'ОТОРВАЛИСЬ! {theme} (УР.{lvl})',
      cashEarned: '+${cash} ({tag})',
      streakLost: 'СЕРИЯ МОНЕТ СБИТА!',
      coinTier1: '10 МОНЕТ! +$10',
      coinTier2: '25 БЕЗ ОШИБОК! +$50',
      coinTier3: '50 БЕЗ ОШИБОК! +$200',
      coinTier4: '100 ДЖЕКПОТ! +$1000'
    },
    garage: {
      title: 'ГАРАЖ',
      tabs: { starter: 'БАЗА', cruiser: 'КРУИЗЕР', sport: 'СПОРТ', enduro: 'ЭНДУРО' },
      branchDesc: {
        starter: 'Старт карьеры: от 50cc мопеда до классики 250cc. Открой 250cc, чтобы выбрать ветку.',
        cruiser: 'Тяжёлые байки: быстрый разгон и макс. прочность, но ниже скорость и тугой манёвр.',
        sport: 'Максимум скорости и манёвренности, но слабее разгон и самая хрупкая рама.',
        enduro: 'Сбалансированный класс с длинноходной подвеской: почти не боится масла и ям.'
      },
      branchBest: {
        starter: 'База: пролог и пригород',
        cruiser: 'Силён в жёстком Ночном рейде',
        sport: 'Силён в плотном трафике Центра',
        enduro: 'Силён в ямах и масле Промзоны'
      },
      bikes: {
        moped_50: { name: 'Мопед 50cc', short: '50cc' },
        moped_150: { name: 'Скутер 150cc', short: '150cc' },
        classic_250: { name: 'Классика 250cc', short: '250cc' },
        cruiser_1: { name: 'Боббер 650', short: '650' },
        cruiser_2: { name: 'Чоппер 1100', short: '1100' },
        cruiser_3: { name: 'Валкирия 1800', short: '1800' },
        sport_1: { name: 'Трек 400RR', short: '400RR' },
        sport_2: { name: 'Апекс 600R', short: '600R' },
        sport_3: { name: 'Гипер 1000RR', short: '1000RR' },
        enduro_1: { name: 'Трейл 450', short: '450' },
        enduro_2: { name: 'Ралли 800', short: '800' },
        enduro_3: { name: 'Дакар 1250', short: '1250' }
      },
      stats: {
        maxSpeed: 'Скор.км/ч',
        accel: 'Разгон',
        handling: 'Манёвр',
        hp: 'Прочн.',
        surfaceResist: 'Подвеска'
      },
      upgradesTitle: 'ТЮНИНГ МОДЕЛИ',
      upgradesLocked: 'Купите байк, чтобы открыть тюнинг',
      upgrades: { engine: 'Двигатель', handling: 'Подвеска', armor: 'Рама' },
      selected: 'ВЫБРАН ✓',
      select: 'ВЫБРАТЬ',
      buy: 'КУПИТЬ ${price}',
      need: 'НУЖЕН: {name}',
      max: 'MAX',
      tier: 'ТИР {n}',
      kg: 'кг'
    },
    satire: {
      sideHit: ['МИНУС ЗЕРКАЛО!', 'ОСАГО ПОКРОЕТ!', 'ПРИТЁР МАЖОРА!'],
      rearCrash: ['АВАРИЯ! БЕГИ К БАЙКУ!', 'БАМПЕР ДОРОЖЕ БАЙКА!'],
      pedHit: ['ПЕШЕХОД В КЛОЧЬЯ! ★+2', 'НЕ ПОСМОТРЕЛ НАЛЕВО! ★+2', 'ПЕНСИОННЫЙ ФОНД РАД! ★+2'],
      policeYield: ['КОПЫ ЗА ПДД! ★-1', 'ПОКАЗУХА НА КАМЕРУ ★-1'],
      policeCrash: ['СЛУЖЕБНЫЙ БРАК! ★-1', 'СПИШУТ НА ПОГОНЮ ★-1'],
      traps: ['ШИПЫ', 'СЕТЬ', 'КОРОБОЧКА'],
      lowHp: ['ДВИЖОК ЗАКИПЕЛ! ИЩИ КЛЮЧ!', 'БАЙК ЕЛЕ ЕДЕТ!']
    }
  },
  en: {
    themes: ['SUBURBS', 'DOWNTOWN', 'INDUSTRIAL', 'NIGHT RAID'],
    hud: {
      lvl: 'LVL',
      score: 'SCORE',
      wanted: 'WANTED',
      hp: 'ARMOR',
      goal: 'GOAL',
      nitro: 'NITRO',
      nitroReady: 'NITRO ↑',
      nitroBtn: 'NITRO',
      runToBike: 'TAP ←/→ TO BIKE!',
      mounting: 'MOUNTING! TAP ←/→',
      qtePrompt: '{name}! HIT NITRO ↑',
      coinStreak: 'STREAK',
      kmh: 'km/h'
    },
    ui: {
      title: 'MOTO RUNNER',
      play: 'PLAY',
      garage: 'GARAGE',
      race: 'RACE',
      records: 'RECORDS',
      pause: 'PAUSED',
      resume: 'RESUME',
      menu: 'MENU',
      retry: 'RETRY',
      back: 'BACK',
      empty: 'no records yet',
      caught: 'BUSTED!',
      caughtAtBike: 'BUSTED AT BIKE!',
      caughtTrap: 'BUSTED ({name})!',
      hintMove: '←/→ or tap — lanes | ↑ — nitro',
      hintTrap: 'Dodge traps with nitro! M — sound',
      points: 'Score',
      levelLabel: 'Level',
      runCash: 'Run',
      balance: 'Cash',
      cleanBonus: 'CLEAN x1.5',
      penaltyTag: 'PENALTY -{pct}%',
      levelComplete: 'LEVEL {lvl} COMPLETE!',
      continueLvl: 'NEXT · LVL {lvl}',
      upgradeOrBuy: 'UPGRADE / BUY',
      repairBtn: 'REPAIR {cost}',
      bikeHealthy: 'BIKE OK (100%)',
      coinsStat: 'Coins: {n}  ·  Streak: {s}',
      rewardLabel: 'Reward',
      playLvl: 'PLAY · LVL {lvl}',
      raceLvl: 'RACE · LVL {lvl}'
    },
    msgs: {
      oil: 'OIL! STEER ←/→',
      oilSkip: 'CLEAN PASS!',
      rough: 'ROUGH ROAD!',
      roughSmooth: 'SMOOTH RIDE!',
      nitroPop: 'NITRO!',
      nitroFuel: '+NITRO',
      repair: '+REPAIR',
      escapedTrap: 'ESCAPED TRAP! +150',
      escapedCrash: 'FLED CRASH! ★+1',
      levelClear: 'ESCAPED! {theme} (LVL {lvl})',
      cashEarned: '+${cash} ({tag})',
      streakLost: 'COIN STREAK LOST!',
      coinTier1: '10 COINS! +$10',
      coinTier2: '25 ROCK STREAK! +$50',
      coinTier3: '50 SUPER STREAK! +$200',
      coinTier4: '100 JACKPOT! +$1000'
    },
    garage: {
      title: 'GARAGE',
      tabs: { starter: 'STARTER', cruiser: 'CRUISER', sport: 'SPORT', enduro: 'ENDURO' },
      branchDesc: {
        starter: 'Career start: from 50cc moped to 250cc classic. Unlock 250cc to choose a branch.',
        cruiser: 'Heavy iron: rapid acceleration and top armor, lower top speed and wider turns.',
        sport: 'Highest top speed and sharpest agility, but slower launch and fragile frame.',
        enduro: 'Balanced all-rounder with plush suspension: shrugs off oil slicks and potholes.'
      },
      branchBest: {
        starter: 'Base: Suburbs & prologue',
        cruiser: 'Shines in brutal Night Raid',
        sport: 'Shines in tight Downtown traffic',
        enduro: 'Shines in oily Industrial roads'
      },
      bikes: {
        moped_50: { name: 'Moped 50cc', short: '50cc' },
        moped_150: { name: 'Scooter 150cc', short: '150cc' },
        classic_250: { name: 'Classic 250cc', short: '250cc' },
        cruiser_1: { name: 'Bobber 650', short: '650' },
        cruiser_2: { name: 'Chopper 1100', short: '1100' },
        cruiser_3: { name: 'Valkyrie 1800', short: '1800' },
        sport_1: { name: 'Track 400RR', short: '400RR' },
        sport_2: { name: 'Apex 600R', short: '600R' },
        sport_3: { name: 'Hyper 1000RR', short: '1000RR' },
        enduro_1: { name: 'Trail 450', short: '450' },
        enduro_2: { name: 'Rally 800', short: '800' },
        enduro_3: { name: 'Dakar 1250', short: '1250' }
      },
      stats: {
        maxSpeed: 'Top km/h',
        accel: 'Accel',
        handling: 'Agility',
        hp: 'Armor',
        surfaceResist: 'Grip'
      },
      upgradesTitle: 'MODEL TUNING',
      upgradesLocked: 'Buy this bike to unlock tuning',
      upgrades: { engine: 'Engine', handling: 'Suspension', armor: 'Frame' },
      selected: 'SELECTED ✓',
      select: 'SELECT',
      buy: 'BUY ${price}',
      need: 'NEED: {name}',
      max: 'MAX',
      tier: 'TIER {n}',
      kg: 'kg'
    },
    satire: {
      sideHit: ['LOST A MIRROR!', 'INSURANCE PAYS!', 'SCRAPED A VIP!'],
      rearCrash: ['CRASH! RUN TO BIKE!', 'BUMPER COSTS MORE!'],
      pedHit: ['PEDESTRIAN OBLITERATED! ★+2', 'DIDNT LOOK LEFT! ★+2', 'PENSION FUND HAPPY! ★+2'],
      policeYield: ['COPS OBEY LAW! ★-1', 'PR STUNT ON CAM ★-1'],
      policeCrash: ['POLICE SCRAP! ★-1', 'CHARGED TO BUDGET ★-1'],
      traps: ['SPIKES', 'NET', 'BOX-IN'],
      lowHp: ['ENGINE BOILING! FIND WRENCH!', 'BIKE BARELY RUNS!']
    }
  }
});

export const getLocaleData = lang => (lang === 'en' ? I18N.en : I18N.ru);

export const SATIRE = Object.freeze({
  SIDE_HIT: I18N.ru.satire.sideHit,
  REAR_CRASH: I18N.ru.satire.rearCrash,
  PED_HIT: I18N.ru.satire.pedHit,
  POLICE_YIELD: I18N.ru.satire.policeYield,
  POLICE_CRASH: I18N.ru.satire.policeCrash,
  TRAPS: I18N.ru.satire.traps,
  LOW_HP: I18N.ru.satire.lowHp
});
