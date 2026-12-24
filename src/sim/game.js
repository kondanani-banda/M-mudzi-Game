// The simulation layer. Pure JavaScript with no DOM or rendering dependencies.
// State is a plain JSON object so it can be saved and loaded directly.

import {
  BUILDINGS, CROPS, ENERGY, GOODS, MONTHS, PAVE_COST, PLOUGH, TIERS, TRANSPORT,
  isAuctionOpen, isLean, isRainy,
} from './data.js';
import { T, MAP_W, MAP_H, inMap, terrainAt, touchesWater } from './map.js';

export const FERT_SUBSIDISED = 15000;
export const FERT_COMMERCIAL = 75000;
export const BAGS_PER_FIELD = 6;
export const FUEL_PRICE = 2500;
export const MILL_FUEL = 60;
export const GANYU_GANG = 40;
export const SAVE_VERSION = 1;

const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
export const fmt = (n) => Math.round(n).toLocaleString('en-US');

// Player actions receive whatever the HUD hands them, so every quantity is
// validated before it touches the state: a bad argument must never be able to
// create money, erase stock or turn the whole simulation into NaN.
const amount = (v) => (Number.isFinite(v) ? Math.floor(v) : 0);

// Small seeded generator so games (and tests) are reproducible.
function rand(state) {
  state.seed = (state.seed + 0x6d2b79f5) | 0;
  let t = state.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function log(state, text, level = 'info', icon = 'info') {
  state.log.unshift({ id: state.nextId++, text, level, icon, year: state.year, month: state.month });
  state.log.length = Math.min(state.log.length, 40);
}

// ---------------------------------------------------------------- Buildings

export function canPlace(state, type, x, z) {
  const def = BUILDINGS[type];
  if (!def) return { ok: false, reason: 'Unknown building' };
  for (let j = z; j < z + def.h; j++) {
    for (let i = x; i < x + def.w; i++) {
      if (!inMap(i, j)) return { ok: false, reason: 'Outside the village boundary' };
      const t = terrainAt(i, j);
      if (t !== T.GRASS) {
        return { ok: false, reason: t === T.HILL ? 'Too steep and rocky' : t === T.ROAD ? 'Blocks the road' : 'In the river' };
      }
    }
  }
  const hit = state.buildings.some((b) => {
    const d = BUILDINGS[b.type];
    return x < b.x + d.w && x + def.w > b.x && z < b.z + d.h && z + def.h > b.z;
  });
  if (hit) return { ok: false, reason: 'Space already occupied' };
  if (def.nearWater && !touchesWater(x, z, def.w, def.h)) return { ok: false, reason: 'Must be beside the river' };
  return { ok: true };
}

export function affordability(state, type) {
  const def = BUILDINGS[type];
  if (!def) return { ok: false, reason: 'Unknown building' };
  if (def.tier > state.tier) return { ok: false, reason: `Unlocks at tier ${def.tier}` };
  if (state.money < def.cost) return { ok: false, reason: 'Not enough kwacha' };
  if (state.bricks < (def.bricks || 0)) return { ok: false, reason: 'Not enough bricks (build a kiln)' };
  return { ok: true };
}

function addBuilding(state, type, x, z, extra = {}) {
  const b = { id: state.nextId++, type, x, z, progress: 1, broken: false, ...extra };
  if (type === 'field') Object.assign(b, { crop: extra.crop || 'maize', fertilise: true, fertilised: false, planted: false, growth: 0 });
  state.buildings.push(b);
  return b;
}

export function build(state, type, x, z) {
  const money = affordability(state, type);
  if (!money.ok) return money;
  const place = canPlace(state, type, x, z);
  if (!place.ok) return place;
  const def = BUILDINGS[type];
  state.money -= def.cost;
  state.bricks -= def.bricks || 0;
  const b = addBuilding(state, type, x, z, { progress: 0 });
  log(state, `Construction started: ${def.name}`, 'info', 'build');
  refresh(state);
  return { ok: true, building: b };
}

export function demolish(state, id) {
  const i = state.buildings.findIndex((b) => b.id === id);
  if (i < 0) return { ok: false, reason: 'Nothing there' };
  const [b] = state.buildings.splice(i, 1);
  const def = BUILDINGS[b.type];
  if (b.progress < 1 && def) state.money += Math.round(def.cost / 2);
  log(state, `Demolished: ${def ? def.name : 'building'}`, 'warn', 'build');
  refresh(state);
  return { ok: true };
}

export const countDone = (state, type) => state.buildings.filter((b) => b.type === type && b.progress >= 1).length;
const done = (state) => state.buildings.filter((b) => b.progress >= 1);

export function isPlantingWindow(month) {
  return month === 10 || month === 11;
}

export function setCrop(state, id, crop) {
  const b = state.buildings.find((v) => v.id === id && v.type === 'field');
  if (!b || !CROPS[crop]) return { ok: false, reason: 'No such field' };
  if (b.planted && !isPlantingWindow(state.month)) return { ok: false, reason: 'This crop is already in the ground' };
  b.crop = crop;
  return { ok: true };
}

export function repair(state, id) {
  const b = state.buildings.find((v) => v.id === id);
  if (!b || !b.broken) return { ok: false, reason: 'Nothing to repair' };
  if (state.money < 80000) return { ok: false, reason: 'Repairs cost MK 80,000' };
  state.money -= 80000;
  b.broken = false;
  log(state, `${BUILDINGS[b.type] ? BUILDINGS[b.type].name : 'Building'} repaired`, 'good', 'build');
  refresh(state);
  return { ok: true };
}

// ---------------------------------------------------------------- Derived stats

export function labour(state) {
  const workforce = Math.round(state.pop * 0.45);
  const plough = PLOUGH[state.plough].labor;
  const busyMonth = [10, 11, 0, 3].includes(state.month);
  let demand = 0;
  for (const b of done(state)) {
    let w = BUILDINGS[b.type].workers || 0;
    if (b.type === 'field') w = (busyMonth ? w * 1.4 : w * 0.4) * plough;
    demand += w;
  }
  const available = Math.max(0, workforce + state.ganyu * GANYU_GANG);
  return { workforce, demand: Math.round(demand), available, ratio: demand ? Math.min(1, available / demand) : 1 };
}

// Recomputes the indicators that depend only on the current buildings and stocks.
export function refresh(state) {
  const list = done(state);
  const pop = Math.max(1, state.pop);
  const power = list.some((b) => b.type === 'solargrid');
  state.power = power;
  state.housing = list.reduce((s, b) => s + (BUILDINGS[b.type].housing || 0), 0);
  const lateDry = state.month >= 8 && state.month <= 9;
  const waterCap = list.reduce((s, b) => {
    const d = BUILDINGS[b.type];
    if (!d.water || b.broken || (d.needsPower && !power)) return s;
    return s + d.water * (b.type === 'well' && lateDry ? 0.4 : 1);
  }, 0);
  state.water = Math.round(clamp(30 + (waterCap / pop) * 100));
  const sanitation = Math.min(1, list.reduce((s, b) => s + (BUILDINGS[b.type].sanitation || 0), 0) / pop);
  const care = Math.min(1, list.reduce((s, b) => s + (BUILDINGS[b.type].health || 0), 0) / pop);
  const has = (t) => list.some((b) => b.type === t);
  const education = (has('school') || has('brickschool') ? 0.6 : 0) + (has('secondary') ? 0.4 : 0);
  state.health = Math.round(clamp(20 + state.water * 0.32 + care * 25 + sanitation * 15 + (state.drive > 0 ? 8 : 0)
    - (isRainy(state.month) ? 6 : 0) - state.hunger * 40));
  const milled = has('chigayo') && (power || state.fuel > 0);
  state.foodHappiness = Math.round(clamp((1 - state.hunger) * 80 + (milled ? 15 : 0) + (has('stalls') || has('market') ? 5 : 0)));
  state.education = Math.round(education * 100);
  state.happiness = Math.round(clamp(state.foodHappiness * 0.45 + state.water * 0.2 + state.health * 0.2
    + education * 10 + (has('police') ? 4 : 0) + (has('hall') ? 3 : 0)));
  state.storage = 8000 + list.reduce((s, b) => s + (BUILDINGS[b.type].storage || 0), 0);
  return state;
}

export function storageLossRate(state) {
  const base = countDone(state, 'silo') ? 0.008 : countDone(state, 'crib') ? 0.018 : 0.045;
  return isRainy(state.month) ? base * 1.5 : base;
}

export function salePrice(state, good) {
  let p = GOODS[good].price * state.prices[good] * TRANSPORT[state.transport].bonus;
  if (countDone(state, 'market')) p *= 1.08;
  if ((good === 'tobacco' || good === 'cotton') && countDone(state, 'auction')) p *= 1.15;
  if (good === 'tobacco' && !isAuctionOpen(state.month)) p *= 0.6; // private vendors lowball
  if (isRainy(state.month)) p *= 0.85 + 0.15 * TRANSPORT[state.transport].mud;
  if (state.paved) p *= 1.08;
  return p;
}

// ---------------------------------------------------------------- Player actions

export function sell(state, good, kg) {
  if (!GOODS[good] || !(amount(kg) > 0)) return { ok: false, reason: 'Nothing in storage to sell' };
  const inStore = Math.floor(state.stock[good] ?? 0);
  const sale = Math.min(inStore, amount(kg));
  if (sale <= 0) return { ok: false, reason: 'Nothing in storage to sell' };
  const income = Math.round(sale * salePrice(state, good));
  state.stock[good] -= sale;
  state.money += income;
  log(state, `Sold ${fmt(sale)} kg of ${GOODS[good].name} for MK ${fmt(income)}`, 'good', 'money');
  refresh(state);
  return { ok: true, income };
}

export function maizeBuyPrice(state) {
  return Math.round(GOODS.maize.price * state.prices.maize * (isLean(state.month) ? 1.6 : 1.15));
}

export function buyMaize(state, kg) {
  const quantity = amount(kg);
  if (!(quantity > 0)) return { ok: false, reason: 'Choose how much maize to buy' };
  const cost = quantity * maizeBuyPrice(state);
  if (state.money < cost) return { ok: false, reason: 'Not enough kwacha' };
  if (state.stock.maize + quantity > state.storage) return { ok: false, reason: 'No storage space left' };
  state.money -= cost;
  state.stock.maize += quantity;
  log(state, `Bought ${fmt(quantity)} kg of maize from ADMARC`, 'info', 'food');
  refresh(state);
  return { ok: true };
}

export function fertiliserPrice(state, subsidised) {
  if (subsidised) return FERT_SUBSIDISED;
  return Math.round(FERT_COMMERCIAL * (countDone(state, 'depot') ? 0.85 : 1));
}

export function buyFertiliser(state, bags, subsidised) {
  const quantity = amount(bags);
  if (!(quantity > 0)) return { ok: false, reason: 'Choose how many bags to buy' };
  if (subsidised && quantity > state.vouchers) return { ok: false, reason: 'Not enough FISP vouchers left' };
  const cost = quantity * fertiliserPrice(state, subsidised);
  if (state.money < cost) return { ok: false, reason: 'Not enough kwacha' };
  state.money -= cost;
  state.fertiliser += quantity;
  if (subsidised) state.vouchers -= quantity;
  log(state, `${quantity} bags of fertilizer delivered`, 'good', 'farm');
  return { ok: true };
}

export function buyFuel(state, litres) {
  const quantity = amount(litres);
  if (!(quantity > 0)) return { ok: false, reason: 'Choose how much diesel to buy' };
  const cost = quantity * FUEL_PRICE;
  if (state.money < cost) return { ok: false, reason: 'Not enough kwacha' };
  state.money -= cost;
  state.fuel += quantity;
  refresh(state);
  return { ok: true };
}

export function setGanyu(state, delta) {
  const step = amount(delta);
  if (!step) return { ok: false, reason: 'No change' };
  state.ganyu = Math.max(-3, Math.min(5, state.ganyu + step));
  refresh(state);
  return { ok: true };
}

export const loanLimit = (state) => (countDone(state, 'hall') ? 1.5 : 1) * (state.microfinance ? 3000000 : 900000);
export const interestRate = (state) => (state.microfinance ? 0.025 : 0.05);

export function takeLoan(state, value) {
  const loan = amount(value);
  if (!(loan > 0)) return { ok: false, reason: 'Choose an amount to borrow' };
  if (state.debt + loan > loanLimit(state)) return { ok: false, reason: 'The savings pool cannot lend that much' };
  state.debt += loan;
  state.money += loan;
  log(state, `VSLA loan of MK ${fmt(loan)} received`, 'info', 'money');
  return { ok: true };
}

export function repayLoan(state, value) {
  const offer = amount(value);
  if (!(offer > 0)) return { ok: false, reason: 'Nothing to repay' };
  const pay = Math.min(offer, state.debt, state.money);
  if (pay <= 0) return { ok: false, reason: 'Nothing to repay' };
  state.debt -= pay;
  state.money -= pay;
  return { ok: true, paid: pay };
}

function upgrade(state, key, list) {
  const next = list[state[key] + 1];
  if (!next) return { ok: false, reason: 'Already at the best level' };
  if (next.tier > state.tier) return { ok: false, reason: `Unlocks at tier ${next.tier}` };
  if (next.needs && !countDone(state, next.needs)) return { ok: false, reason: `Requires a ${BUILDINGS[next.needs].name}` };
  if (state.money < next.cost) return { ok: false, reason: 'Not enough kwacha' };
  state.money -= next.cost;
  state[key] += 1;
  log(state, `Upgraded to ${next.name}`, 'good', 'tech');
  checkProgress(state);
  return { ok: true };
}

export const upgradeTransport = (state) => upgrade(state, 'transport', TRANSPORT);
export const upgradePlough = (state) => upgrade(state, 'plough', PLOUGH);
export const upgradeEnergy = (state) => upgrade(state, 'energy', ENERGY);

export function buyFlag(state, flag) {
  const offers = {
    irrigation: { cost: 1600000, tier: 2, text: 'Treadle pumps and canals: a second dry-season (dimba) harvest' },
    microfinance: { cost: 1200000, tier: 2, text: 'A microfinance branch opens: larger, cheaper loans' },
    paved: { cost: PAVE_COST, tier: 3, text: 'The main road is now tarmac' },
  };
  const o = offers[flag];
  if (!o) return { ok: false, reason: 'Unknown upgrade' };
  if (state[flag]) return { ok: false, reason: 'Already done' };
  if (state.tier < o.tier) return { ok: false, reason: `Unlocks at tier ${o.tier}` };
  if (state.money < o.cost) return { ok: false, reason: 'Not enough kwacha' };
  state.money -= o.cost;
  state[flag] = true;
  log(state, o.text, 'good', 'tech');
  checkProgress(state);
  return { ok: true };
}

export function healthDrive(state) {
  if (state.drive > 0) return { ok: false, reason: 'A drive is already under way' };
  if (state.money < 150000) return { ok: false, reason: 'A drive costs MK 150,000' };
  state.money -= 150000;
  state.drive = 4;
  log(state, 'Immunisation and bed-net drive launched', 'good', 'health');
  refresh(state);
  return { ok: true };
}

export function sprayArmyworm(state) {
  if (!state.armyworm) return { ok: false, reason: 'No outbreak' };
  if (state.money < 120000) return { ok: false, reason: 'Spraying costs MK 120,000' };
  state.money -= 120000;
  state.armyworm = false;
  log(state, 'Fields sprayed — fall armyworm contained', 'good', 'farm');
  return { ok: true };
}

// ---------------------------------------------------------------- Progression

export function milestones(state) {
  // Clamped, because a hand-edited or truncated save could carry any tier.
  const at = Math.min(TIERS.length, Math.max(1, Math.round(state.tier) || 1)) - 1;
  return TIERS[at].milestones.map((m) => ({
    ...m,
    done: m.need ? countDone(state, m.need) > 0 : m.pop ? state.pop >= m.pop : Boolean(state[m.flag]),
  }));
}

export function checkProgress(state) {
  if (state.won || !milestones(state).every((m) => m.done)) return;
  if (state.tier < TIERS.length) {
    state.tier += 1;
    log(state, `The community has grown into a ${TIERS[state.tier - 1].name}!`, 'good', 'star');
  } else {
    state.won = true;
    log(state, 'Zikomo! Your boma is a thriving, self-sustaining trading hub.', 'good', 'star');
  }
}

// ---------------------------------------------------------------- Monthly tick

function farm(state, ratio) {
  const m = state.month;
  const fields = done(state).filter((b) => b.type === 'field');
  for (const f of fields) {
    const crop = CROPS[f.crop];
    const planting = isPlantingWindow(m) || (m === 0 && !f.planted);
    if (!f.planted && planting) {
      Object.assign(f, { planted: true, growth: 0.15, care: 0, months: 0, fertilised: false, offSeason: false });
    } else if (!f.planted && m === 4 && state.irrigation) {
      Object.assign(f, { planted: true, growth: 0.15, care: 0, months: 0, fertilised: false, offSeason: true });
    }
    if (!f.planted) continue;
    f.months += 1;
    f.care += ratio;
    f.growth = Math.min(1, f.growth + 0.2);
    if (f.fertilise && !f.fertilised && state.fertiliser >= BAGS_PER_FIELD && f.months <= 3) {
      state.fertiliser -= BAGS_PER_FIELD;
      f.fertilised = true;
    }
    const harvestNow = f.offSeason ? m === 8 : m === crop.harvest;
    if (!harvestNow) continue;
    const soil = 0.45 + state.soil / 125;
    let kg = crop.yield * soil * (f.care / f.months) * PLOUGH[state.plough].yield;
    kg *= f.fertilised ? 1.3 : 0.85;
    if (state.drought && !crop.hardy && !state.irrigation) kg *= 0.65;
    if (state.armyworm && f.crop === 'maize') kg *= 0.6;
    if (f.offSeason) kg *= 0.5;
    kg = Math.round(kg * Math.min(1, f.months / 4));
    if (crop.store === 'maize') state.stock.maize += Math.round(kg * crop.feeds);
    else state.stock[crop.store] += kg;
    state.harvested += kg;
    let soilChange = crop.legume ? 1.2 : -1.1 * (crop.drains || 1);
    if (f.fertilised) soilChange += 0.6;
    // Fertility is an average across the district's fields.
    state.soil = clamp(state.soil + soilChange * (6 / Math.max(6, fields.length)), 15, 100);
    f.planted = false;
    f.growth = 0;
    log(state, `Harvest in: ${fmt(kg)} kg of ${crop.name}`, 'good', 'farm');
  }
}

function feed(state) {
  const perHead = isLean(state.month) ? 3 : 2; // net draw on community stores
  let need = state.pop * perHead;
  if (!countDone(state, 'chigayo')) need *= 1.08; // pounding in the mtondo wastes grain
  const eaten = Math.min(need, state.stock.maize);
  state.stock.maize -= eaten;
  let shortfall = 1 - eaten / need;
  if (shortfall > 0 && state.stock.chambo > 0) {
    const fish = Math.min(state.stock.chambo, need * shortfall * 0.5);
    state.stock.chambo -= fish;
    shortfall -= (fish * 2) / need;
  }
  const was = state.hunger;
  state.hunger = Math.max(0, shortfall);
  if (state.hunger > 0.15 && was <= 0.15) log(state, 'Njala! Food stores are empty — families are going hungry', 'bad', 'food');
  state.stock.maize *= 1 - storageLossRate(state);
  const spare = state.stock.maize - state.storage;
  if (spare > 0) {
    state.stock.maize = state.storage;
    log(state, `${fmt(spare)} kg of maize spoiled: build more grain storage`, 'warn', 'food');
  }
}

function economy(state, ratio) {
  const rainy = isRainy(state.month);
  let income = Math.round(state.pop * 90); // market levies and household contributions
  let upkeep = 0;
  for (const b of done(state)) {
    const d = BUILDINGS[b.type];
    upkeep += d.upkeep || 0;
    let earn = (d.income || 0) * ratio * (0.6 + state.happiness / 250);
    b.profit = 0;
    if (b.type === 'chigayo') {
      const fuelUse = state.fuel / MILL_FUEL;
      if (state.power) {
        earn *= 1.25;
        state.millDry = false;
      } else if (state.fuel >= MILL_FUEL) {
        state.fuel -= MILL_FUEL;
        state.millDry = false;
      } else {
        // Run the mill as far as the remaining diesel allows, then stop it.
        earn *= fuelUse;
        state.fuel = 0;
        if (!state.millDry) log(state, 'Maize Mill has run out of diesel', 'warn', 'fire');
        state.millDry = true;
      }
    }
    if (b.type === 'fishery') {
      const catchKg = Math.round(350 * ratio * (rainy ? 0.7 : 1));
      state.stock.chambo += catchKg;
    }
    if (b.type === 'kiln' && !rainy) {
      if (state.forest > 5) {
        state.bricks += Math.round(8000 * ratio);
        state.forest = clamp(state.forest - 0.9);
      }
    }
    b.profit = Math.round(earn);
    income += b.profit;
  }
  if (state.ganyu > 0) upkeep += state.ganyu * 90000;
  else income += -state.ganyu * 75000;
  const interest = Math.round(state.debt * interestRate(state));
  state.debt += interest;
  state.money += income - upkeep;
  if (state.money < 0) {
    state.debt += -state.money;
    state.money = 0;
    log(state, 'Funds ran out: the shortfall was added to VSLA debt', 'bad', 'money');
  }
  state.lastIncome = income;
  state.lastUpkeep = upkeep + interest;
}

function environment(state) {
  const woodlots = countDone(state, 'woodlot');
  state.forest = clamp(state.forest - (state.pop / 9000) * ENERGY[state.energy].wood * (state.power ? 0.7 : 1) + woodlots * 0.5 + 0.08);
  if (state.forest < 30 && isRainy(state.month)) state.soil = clamp(state.soil - 0.6, 15, 100);
}

function construct(state) {
  const speed = isRainy(state.month) ? 0.75 : 1.15;
  for (const b of state.buildings) {
    if (b.progress >= 1) continue;
    b.progress = Math.min(1, b.progress + speed / BUILDINGS[b.type].time);
    if (b.progress >= 1) log(state, `${BUILDINGS[b.type].name} completed`, 'good', 'build');
  }
}

function events(state) {
  const m = state.month;
  if (m === 9) {
    state.drought = false;
    state.vouchers = Math.round(20 + state.pop / 40);
    log(state, `FISP/AIP registration open: ${state.vouchers} subsidised bags allocated`, 'info', 'farm');
    log(state, 'Rainy season arriving soon', 'info', 'rain');
  }
  if (m === 3) {
    state.armyworm = false;
    log(state, 'Tobacco auction floors are open', 'good', 'farm');
  }
  if (m === 0) {
    log(state, 'The lean season has begun — watch the grain stores', 'warn', 'food');
    if (rand(state) < 0.2) {
      state.drought = true;
      log(state, 'Dry spell: rains have stalled, yields will suffer', 'bad', 'fire');
    }
  }
  if ((m === 11 || m === 0 || m === 1) && !state.armyworm && rand(state) < 0.12) {
    state.armyworm = true;
    log(state, 'Crop disease alert: Fall armyworm in the maize', 'bad', 'bug');
  }
  if ((m === 0 || m === 1) && rand(state) < 0.15) {
    const lost = Math.round(state.stock.maize * 0.08);
    state.stock.maize -= lost;
    log(state, lost > 0
      ? `River flooding: roads are cut and ${fmt(lost)} kg of grain was spoiled`
      : 'River flooding: roads are cut and the crossing is impassable', 'bad', 'rain');
  }
  if (isRainy(m) && state.health < 60 && rand(state) < 0.25) {
    const lost = Math.ceil(state.pop * 0.01);
    state.pop -= lost;
    log(state, `Malaria and cholera outbreak (${lost} lost). Improve water, latrines and care`, 'bad', 'health');
  }
  const pumps = done(state).filter((b) => (b.type === 'borehole' || b.type === 'solarpump') && !b.broken);
  if (pumps.length && rand(state) < 0.05) {
    const b = pumps[Math.floor(rand(state) * pumps.length)];
    b.broken = true;
    log(state, `Borehole #${pumps.indexOf(b) + 1} has broken down — click it to repair`, 'warn', 'water');
  }
  if (m === 8 && state.forest < 40) log(state, 'Water table low: deforestation is taking its toll. Plant woodlots', 'warn', 'water');
  for (const good of Object.keys(state.prices)) {
    state.prices[good] = clamp(state.prices[good] + (rand(state) - 0.5) * 0.12 + (1 - state.prices[good]) * 0.15, 0.7, 1.4);
  }
}

function demographics(state) {
  let delta;
  if (state.hunger > 0.15) {
    delta = -Math.ceil(state.pop * state.hunger * 0.04);
  } else {
    delta = Math.round(state.pop * (state.happiness - 55) * 0.0008);
    delta = Math.min(delta, Math.max(0, state.housing - state.pop));
    if (state.pop > state.housing) delta = Math.min(delta, -Math.ceil((state.pop - state.housing) * 0.05));
  }
  state.pop = Math.max(20, state.pop + delta);
  state.popDelta = delta;
}

export function advanceMonth(state) {
  state.month = (state.month + 1) % 12;
  if (state.month === 0) state.year += 1;
  construct(state);
  refresh(state);
  events(state);
  const { ratio } = labour(state);
  farm(state, ratio);
  feed(state);
  economy(state, ratio);
  environment(state);
  if (state.drive > 0) state.drive -= 1;
  refresh(state);
  demographics(state);
  refresh(state);
  checkProgress(state);
  log(state, `${MONTHS[state.month]}: income MK ${fmt(state.lastIncome)}, costs MK ${fmt(state.lastUpkeep)}`, 'quiet', 'money');
  return state;
}

// ---------------------------------------------------------------- Scenarios

function baseState(seed) {
  return {
    version: SAVE_VERSION, seed, nextId: 1, tier: 1, year: 1, month: 10, won: false,
    pop: 240, popDelta: 0, money: 1500000, debt: 0, bricks: 0, fertiliser: 12, vouchers: 26, fuel: 0,
    stock: { maize: 2400, tobacco: 0, groundnuts: 0, soya: 0, cotton: 0, sunflower: 0, chambo: 0 },
    prices: { maize: 1, tobacco: 1, groundnuts: 1, soya: 1, cotton: 1, sunflower: 1, chambo: 1 },
    soil: 74, forest: 80, hunger: 0, ganyu: 0, drive: 0, drought: false, armyworm: false,
    transport: 0, plough: 0, energy: 0, irrigation: false, microfinance: false, paved: false,
    harvested: 0, lastIncome: 0, lastUpkeep: 0, millDry: false, buildings: [], log: [],
  };
}

const VILLAGE = [
  ['hut', 8, 16], ['hut', 13, 16], ['hut', 8, 22], ['hut', 19, 17], ['hut', 14, 30],
  ['field', 2, 27, 'maize'], ['field', 3, 35, 'maize'], ['field', 22, 9, 'groundnuts'],
  ['crib', 19, 28], ['well', 23, 37], ['stalls', 30, 23],
];

const TRADING_CENTRE = [
  ['hut', 7, 15], ['hut', 12, 15], ['hut', 17, 16], ['hut', 8, 22], ['hut', 14, 19],
  ['hut', 19, 11], ['hut', 25, 12], ['hut', 14, 30], ['hut', 9, 27], ['hut', 30, 13],
  ['brickhouse', 20, 20], ['brickhouse', 41, 18], ['brickhouse', 36, 9], ['brickhouse', 13, 24],
  ['brickhouse', 32, 38], ['brickhouse', 45, 40], ['hut', 50, 37], ['hut', 25, 40], ['hut', 46, 22], ['hut', 20, 40],
  ['field', 2, 27, 'maize'], ['field', 3, 35, 'maize'], ['field', 13, 8, 'maize'], ['field', 22, 4, 'maize'],
  ['field', 29, 4, 'tobacco'], ['field', 49, 30, 'tobacco'], ['field', 11, 35, 'groundnuts'],
  ['field', 49, 23, 'maize'],
  ['crib', 19, 28], ['crib', 23, 29], ['borehole', 22, 37], ['borehole', 15, 27], ['latrine', 11, 19],
  ['golosale', 26, 18], ['tailor', 30, 18], ['bikeshop', 34, 18], ['depot', 38, 19],
  ['stalls', 29, 23], ['chigayo', 28, 34], ['kiln', 40, 14], ['clinic', 36, 14],
  ['school', 39, 30], ['woodlot', 45, 34],
];

export function createGame(scenario = 'centre', seed = 265) {
  const state = baseState(seed);
  const layout = scenario === 'village' ? VILLAGE : TRADING_CENTRE;
  for (const [type, x, z, crop] of layout) addBuilding(state, type, x, z, crop ? { crop } : {});
  if (scenario !== 'village') {
    Object.assign(state, {
      tier: 2, year: 4, pop: 1420, popDelta: 42, money: 2840000, bricks: 9000, fertiliser: 48,
      vouchers: 30, fuel: 40, soil: 68, forest: 61, transport: 2,
    });
    Object.assign(state.stock, { maize: 12400, tobacco: 1800, groundnuts: 900, chambo: 150 });
    addBuilding(state, 'hall', 45, 29, { progress: 0.45 });
  }
  for (const f of state.buildings) {
    if (f.type === 'field') Object.assign(f, { planted: true, growth: 0.35, care: 1, months: 1, offSeason: false });
  }
  refresh(state);
  if (scenario === 'village') {
    log(state, 'Welcome, Mfumu. Start with clean water and enough food', 'info', 'star');
  } else {
    log(state, 'Tobacco bales in storage — auction opens in April', 'good', 'farm');
    log(state, 'Maize Mill fuel low', 'warn', 'fire');
    log(state, 'Rainy season has arrived', 'info', 'rain');
  }
  return state;
}

// Rebuilds a playable state from whatever came out of the save slot. Saves are
// plain JSON in localStorage, so a truncated, hand-edited or future-version
// snapshot must not be able to wedge the simulation with NaN or ghost buildings.
const SCALARS = ['pop', 'popDelta', 'money', 'debt', 'bricks', 'fertiliser', 'vouchers', 'fuel',
  'soil', 'forest', 'hunger', 'ganyu', 'drive', 'transport', 'plough', 'energy', 'tier', 'year',
  'month', 'harvested', 'lastIncome', 'lastUpkeep', 'nextId', 'seed'];
const FLAGS = ['won', 'drought', 'armyworm', 'irrigation', 'microfinance', 'paved', 'millDry'];
const STEPS = { transport: TRANSPORT, plough: PLOUGH, energy: ENERGY };

export function loadGame(data) {
  if (!data || typeof data !== 'object' || data.version !== SAVE_VERSION) return null;
  const base = baseState(Number.isFinite(data.seed) ? data.seed : 265);
  const out = { ...base, ...data };
  for (const key of SCALARS) if (!Number.isFinite(out[key])) out[key] = base[key];
  for (const key of FLAGS) out[key] = Boolean(out[key]);
  for (const [key, list] of Object.entries(STEPS)) {
    out[key] = Math.min(list.length - 1, Math.max(0, Math.round(out[key])));
  }
  out.stock = { ...base.stock, ...(data.stock && typeof data.stock === 'object' ? data.stock : {}) };
  out.prices = { ...base.prices, ...(data.prices && typeof data.prices === 'object' ? data.prices : {}) };
  for (const key of Object.keys(out.stock)) {
    if (!Number.isFinite(out.stock[key]) || out.stock[key] < 0) out.stock[key] = base.stock[key] ?? 0;
  }
  for (const key of Object.keys(out.prices)) {
    if (!Number.isFinite(out.prices[key])) out.prices[key] = base.prices[key] ?? 1;
    out.prices[key] = clamp(out.prices[key], 0.5, 2);
  }
  out.month = Math.min(11, Math.max(0, Math.round(out.month)));
  out.year = Math.max(1, Math.round(out.year));
  out.tier = Math.min(TIERS.length, Math.max(1, Math.round(out.tier)));
  out.pop = Math.max(20, Math.round(out.pop));
  out.ganyu = Math.min(5, Math.max(-3, Math.round(out.ganyu)));
  out.drive = Math.max(0, Math.round(out.drive));
  out.hunger = clamp(out.hunger, 0, 1);
  out.soil = clamp(out.soil, 15, 100);
  out.forest = clamp(out.forest, 0, 100);

  const saved = Array.isArray(data.buildings) ? data.buildings : [];
  out.buildings = saved
    .filter((b) => b && BUILDINGS[b.type] && Number.isFinite(b.x) && Number.isFinite(b.z))
    .map((b) => ({
      ...b,
      x: Math.round(b.x),
      z: Math.round(b.z),
      progress: Number.isFinite(b.progress) ? clamp(b.progress, 0, 1) : 1,
      broken: Boolean(b.broken),
    }));
  for (const b of out.buildings) {
    if (b.type !== 'field') continue;
    if (!CROPS[b.crop]) b.crop = 'maize';
    b.planted = Boolean(b.planted);
    b.fertilise = b.fertilise !== false;
    b.fertilised = Boolean(b.fertilised);
    b.offSeason = Boolean(b.offSeason);
    b.growth = Number.isFinite(b.growth) ? clamp(b.growth, 0, 1) : 0;
    b.months = Number.isFinite(b.months) ? Math.max(0, b.months) : 0;
    b.care = Number.isFinite(b.care) ? Math.max(0, b.care) : 0;
  }
  const highest = out.buildings.reduce((id, b) => (Number.isFinite(b.id) ? Math.max(id, b.id) : id), 0);
  out.nextId = Math.max(1, Math.round(out.nextId), highest + 1);
  const ids = new Set();
  for (const b of out.buildings) {
    if (!Number.isFinite(b.id) || ids.has(b.id)) b.id = out.nextId++;
    ids.add(b.id);
  }
  // Every entry the chronicle renders needs a month and a year.
  out.log = (Array.isArray(data.log) ? data.log : [])
    .filter((e) => e && typeof e.text === 'string')
    .slice(0, 40)
    .map((e) => ({
      id: Number.isFinite(e.id) ? e.id : out.nextId++,
      text: e.text,
      level: typeof e.level === 'string' ? e.level : 'info',
      icon: typeof e.icon === 'string' ? e.icon : 'info',
      year: Number.isFinite(e.year) ? e.year : out.year,
      month: Number.isFinite(e.month) ? Math.min(11, Math.max(0, Math.round(e.month))) : out.month,
    }));
  refresh(out);
  return out;
}

export { MAP_W, MAP_H };
