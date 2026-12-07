// Хранилище состояния экрана, активного забега, настроек, рекордов и гаража (без игровых правил)
import {
  BIKES, UPGRADE_KEYS, UPGRADE_MAX,
  getBikeById, getUpgradeCost, getEffectiveBikeStats, getRepairCost
} from './profiles.js';

const roundCents = v => Math.round((Number(v) || 0) * 100) / 100;

function defaultGarage() {
  return {
    money: 0,
    level: 1,
    owned: ['moped_50'],
    selected: 'moped_50',
    upgrades: { moped_50: { engine: 0, handling: 0, armor: 0 } },
    hp: {}
  };
}

function normalizeUpgrades(rawUpg) {
  const out = {};
  for (const k of UPGRADE_KEYS) {
    const v = rawUpg && typeof rawUpg[k] === 'number' ? Math.floor(rawUpg[k]) : 0;
    out[k] = Math.max(0, Math.min(UPGRADE_MAX, v));
  }
  return out;
}

export function createStore({ bus, storageKey = 'motoRecs', storage = null, locale = 'ru', muted } = {}) {
  const storeRef = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  const garageKey = `${storageKey}_garage`;
  let screen = 'menu';
  let run = null;
  let curLocale = locale === 'en' ? 'en' : 'ru';

  let curMuted = false;
  if (muted !== undefined) {
    curMuted = Boolean(muted);
  } else if (storeRef) {
    try {
      curMuted = storeRef.getItem(`${storageKey}_muted`) === '1';
    } catch (_) {}
  }

  let garage = defaultGarage();
  if (storeRef) {
    try {
      const raw = storeRef.getItem(garageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          const validIds = new Set(BIKES.map(b => b.id));
          const ownedSet = new Set(['moped_50']);
          if (Array.isArray(parsed.owned)) {
            for (const id of parsed.owned) if (validIds.has(id)) ownedSet.add(id);
          }
          const upgMap = {};
          const hpMap = {};
          for (const id of ownedSet) {
            upgMap[id] = normalizeUpgrades(parsed.upgrades && parsed.upgrades[id]);
            const rawHp = parsed.hp && typeof parsed.hp[id] === 'number' && Number.isFinite(parsed.hp[id]) ? parsed.hp[id] : null;
            if (rawHp !== null) {
              const mHp = getEffectiveBikeStats(id, upgMap[id]).hp;
              hpMap[id] = Math.max(0, Math.min(mHp, Math.round(rawHp)));
            }
          }
          const sel = typeof parsed.selected === 'string' && ownedSet.has(parsed.selected) ? parsed.selected : 'moped_50';
          const money = typeof parsed.money === 'number' && Number.isFinite(parsed.money) && parsed.money >= 0 ? roundCents(parsed.money) : 0;
          const level = typeof parsed.level === 'number' && Number.isFinite(parsed.level) && parsed.level >= 1 ? Math.floor(parsed.level) : 1;
          garage = { money, level, owned: [...ownedSet], selected: sel, upgrades: upgMap, hp: hpMap };
        }
      }
    } catch (_) {}
  }

  function cloneGarage() {
    const upgCopy = {};
    for (const id of Object.keys(garage.upgrades)) {
      upgCopy[id] = { ...garage.upgrades[id] };
    }
    return {
      money: garage.money,
      level: garage.level,
      owned: garage.owned.slice(),
      selected: garage.selected,
      upgrades: upgCopy,
      hp: { ...garage.hp }
    };
  }

  function persistGarage() {
    if (storeRef) {
      try { storeRef.setItem(garageKey, JSON.stringify(garage)); } catch (_) {}
    }
    if (bus) bus.emit('garage_changed', cloneGarage());
  }

  function getScreen() {
    return screen;
  }

  function setScreen(next) {
    if (screen === next) return;
    const prev = screen;
    screen = next;
    if (bus) bus.emit('screen_changed', { screen: next, prev });
  }

  function getRun() {
    return run;
  }

  function setRun(nextRun) {
    run = nextRun;
  }

  function getLocale() {
    return curLocale;
  }

  function setLocale(lang) {
    const next = lang === 'en' ? 'en' : 'ru';
    if (curLocale === next) return;
    curLocale = next;
    if (bus) bus.emit('locale_changed', { locale: next });
  }

  function isMuted() {
    return curMuted;
  }

  function setMuted(val) {
    const next = Boolean(val);
    if (curMuted === next) return;
    curMuted = next;
    if (storeRef) {
      try { storeRef.setItem(`${storageKey}_muted`, next ? '1' : '0'); } catch (_) {}
    }
    if (bus) bus.emit('mute_changed', { muted: next });
  }

  function getGarage() {
    return cloneGarage();
  }

  function getMoney() {
    return garage.money;
  }

  function getLevel() {
    return garage.level;
  }

  function setLevel(lvl) {
    const next = Math.max(1, Math.floor(lvl || 1));
    if (garage.level === next) return next;
    garage.level = next;
    persistGarage();
    return garage.level;
  }

  function getBikeMaxHp(id) {
    return getEffectiveBikeStats(id, getBikeUpgrades(id)).hp;
  }

  function getBikeHp(id) {
    const maxHp = getBikeMaxHp(id);
    if (typeof garage.hp[id] === 'number' && Number.isFinite(garage.hp[id])) {
      return Math.max(0, Math.min(maxHp, garage.hp[id]));
    }
    return maxHp;
  }

  function setBikeHp(id, val) {
    const maxHp = getBikeMaxHp(id);
    const next = Math.max(0, Math.min(maxHp, Math.round(val)));
    garage.hp[id] = next;
    persistGarage();
    return next;
  }

  function repairBike(id) {
    if (!isBikeOwned(id)) return { ok: false, reason: 'not_owned' };
    const maxHp = getBikeMaxHp(id);
    const curHp = getBikeHp(id);
    const cost = getRepairCost(id, curHp, maxHp);
    if (cost <= 0) return { ok: false, reason: 'full' };
    if (garage.money + 1e-9 < cost) return { ok: false, reason: 'funds', cost };
    garage.money = roundCents(Math.max(0, garage.money - cost));
    garage.hp[id] = maxHp;
    persistGarage();
    return { ok: true, bikeId: id, cost, hp: maxHp, money: garage.money };
  }

  function addMoney(amount) {
    const add = Math.max(0, roundCents(amount || 0));
    garage.money = roundCents(garage.money + add);
    persistGarage();
    return garage.money;
  }

  function getSelectedBikeId() {
    return garage.selected;
  }

  function isBikeOwned(id) {
    return garage.owned.includes(id);
  }

  function isBikeUnlocked(id) {
    const b = getBikeById(id);
    if (b.id !== id) return false;
    return !b.req || garage.owned.includes(b.req);
  }

  function getBikeUpgrades(id) {
    return garage.upgrades[id] ? { ...garage.upgrades[id] } : { engine: 0, handling: 0, armor: 0 };
  }

  function selectBike(id) {
    if (!isBikeOwned(id)) return false;
    if (garage.selected === id) return true;
    garage.selected = id;
    persistGarage();
    return true;
  }

  function buyBike(id) {
    const b = BIKES.find(x => x.id === id);
    if (!b) return { ok: false, reason: 'invalid' };
    if (isBikeOwned(id)) return { ok: false, reason: 'owned' };
    if (!isBikeUnlocked(id)) return { ok: false, reason: 'locked' };
    if (garage.money + 1e-9 < b.price) return { ok: false, reason: 'funds' };
    garage.money = roundCents(Math.max(0, garage.money - b.price));
    garage.owned.push(id);
    garage.upgrades[id] = { engine: 0, handling: 0, armor: 0 };
    garage.hp[id] = getBikeMaxHp(id);
    garage.selected = id;
    persistGarage();
    return { ok: true, bikeId: id, money: garage.money };
  }

  function upgradeBike(id, stat) {
    if (!UPGRADE_KEYS.includes(stat)) return { ok: false, reason: 'invalid' };
    if (!isBikeOwned(id)) return { ok: false, reason: 'not_owned' };
    const cur = garage.upgrades[id] || { engine: 0, handling: 0, armor: 0 };
    const lvl = cur[stat] || 0;
    if (lvl >= UPGRADE_MAX) return { ok: false, reason: 'max' };
    const cost = getUpgradeCost(id, stat, lvl);
    if (garage.money + 1e-9 < cost) return { ok: false, reason: 'funds' };
    const oldMaxHp = getBikeMaxHp(id);
    const curHp = getBikeHp(id);
    garage.money = roundCents(Math.max(0, garage.money - cost));
    cur[stat] = lvl + 1;
    garage.upgrades[id] = cur;
    if (stat === 'armor') {
      const newMaxHp = getBikeMaxHp(id);
      garage.hp[id] = Math.min(newMaxHp, curHp + Math.max(0, newMaxHp - oldMaxHp));
    }
    persistGarage();
    return { ok: true, bikeId: id, stat, level: cur[stat], cost, money: garage.money };
  }

  function resetGarage() {
    garage = defaultGarage();
    persistGarage();
  }

  function getRecords() {
    if (!storeRef) return [];
    try {
      const raw = storeRef.getItem(storageKey);
      const parsed = JSON.parse(raw || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveRecord(score, level, reason) {
    const recs = getRecords().slice();
    const dateLoc = curLocale === 'en' ? 'en-US' : 'ru';
    recs.push({ s: score, d: new Date().toLocaleDateString(dateLoc) });
    recs.sort((a, b) => b.s - a.s);
    const top = recs.slice(0, 10);
    if (storeRef) {
      try { storeRef.setItem(storageKey, JSON.stringify(top)); } catch (_) {}
    }
    if (bus) bus.emit('record_saved', { score, level, reason, records: top });
    return top;
  }

  return {
    getScreen, setScreen,
    getRun, setRun,
    getLocale, setLocale,
    isMuted, setMuted,
    getGarage, getMoney, addMoney,
    getLevel, setLevel, getBikeMaxHp, getBikeHp, setBikeHp, repairBike,
    getSelectedBikeId, isBikeOwned, isBikeUnlocked, getBikeUpgrades,
    selectBike, buyBike, upgradeBike, resetGarage,
    getRecords, saveRecord
  };
}
