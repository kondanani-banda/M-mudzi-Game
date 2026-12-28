// The simulation layer. Pure JavaScript with no DOM or rendering dependencies.
// State is a plain JSON object so it can be saved and loaded directly.

import {
  BUILDINGS, COVERAGE, CROPS, ENERGY, GOODS, LEVIES, MATERIAL_BUILDINGS, MATERIAL_COST, MATERIALS,
  CAMPAIGN_STAGES, CIVIC, MONTHS, PAVE_COST, PLOUGH, POLICY_OFFERS, ROAD_DEFS, SERVICE_GROUPS,
  SPECIALTIES,
  SURNAMES, TECH, TIERS,
  TRANSPORT, UPGRADES, isAuctionOpen, isLean, isRainy,
} from './data.js';
import { T, MAP_W, MAP_H, inMap, terrainAt, touchesWater } from './map.js';

export const FERT_SUBSIDISED = 15000;
export const FERT_COMMERCIAL = 75000;
export const BAGS_PER_FIELD = 6;
export const FUEL_PRICE = 2500;
export const MILL_FUEL = 60;
export const GANYU_GANG = 40;
export const LIVESTOCK_PRICE = { cattle: 180000, goats: 45000, chickens: 12000 };
export const SAVE_VERSION = 4;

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

// ---------------------------------------------------------------- Storage

export const stockTotal = (state) => Object.values(state.stock).reduce((sum, v) => sum + (v || 0), 0);
export const freeStorage = (state) => Math.max(0, state.storage - stockTotal(state));

// All produce shares one village storage capacity; anything over it spoils.
export function addStock(state, good, kg) {
  const kept = Math.max(0, Math.min(kg, freeStorage(state)));
  if (kept > 0) state.stock[good] = (state.stock[good] || 0) + kept;
  return kept;
}

export function capStock(state) {
  const total = stockTotal(state);
  if (total <= state.storage) return 0;
  const spare = total - state.storage;
  const keep = state.storage / total;
  for (const good of Object.keys(state.stock)) state.stock[good] *= keep;
  log(state, `${fmt(spare)} kg of produce spoiled: build more grain storage`, 'warn', 'food');
  return spare;
}

// ---------------------------------------------------------------- Roads & bridges

export const roadAt = (state, x, z) => {
  if (state.roads?.some(([rx, rz]) => rx === x && rz === z)) return T.ROAD;
  if (state.bridges?.some(([bx, bz]) => bx === x && bz === z)) return T.BRIDGE;
  return terrainAt(x, z);
};

export function canBuildRoad(state, type, x, z) {
  const def = ROAD_DEFS[type];
  if (!def) return { ok: false, reason: 'Unknown road' };
  if (!inMap(x, z)) return { ok: false, reason: 'Outside the village boundary' };
  const base = terrainAt(x, z);
  const cur = roadAt(state, x, z);
  if (cur !== base) return { ok: false, reason: 'A road is already here' };
  if (type === 'road' && base === T.WATER) return { ok: false, reason: 'Use a bridge to cross the river' };
  if (type === 'bridge' && base !== T.WATER) return { ok: false, reason: 'Bridges must span the river' };
  if (base === T.HILL) return { ok: false, reason: 'Too steep and rocky' };
  if (base === T.ROAD || base === T.BRIDGE) return { ok: false, reason: 'The main road is already here' };
  if (state.buildings.some((b) => {
    const d = footprint(b.type, b.rot);
    return x >= b.x && x < b.x + d.w && z >= b.z && z < b.z + d.h;
  })) return { ok: false, reason: 'Space already occupied' };
  const isLink = (i, j) => inMap(i, j) && (terrainAt(i, j) === T.ROAD || terrainAt(i, j) === T.BRIDGE
    || state.roads?.some(([rx, rz]) => rx === i && rz === j)
    || state.bridges?.some(([bx, bz]) => bx === i && bz === j));
  const isBank = (i, j) => inMap(i, j) && terrainAt(i, j) !== T.WATER && terrainAt(i, j) !== T.HILL;
  const ns = [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]];
  if (type === 'road' && !ns.some(([i, j]) => isLink(i, j))) {
    return { ok: false, reason: 'Connect the road to the existing network' };
  }
  if (type === 'bridge') {
    const span = (isBank(x + 1, z) && isBank(x - 1, z)) || (isBank(x, z + 1) && isBank(x, z - 1));
    const linked = [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, -1], [1, 1], [-1, 1], [1, -1]]
      .some(([dx, dz]) => isLink(x + dx, z + dz));
    if (!span) return { ok: false, reason: 'A bridge must join two opposite banks' };
    if (!linked) return { ok: false, reason: 'Connect the bridge near the road network' };
  }
  return { ok: true };
}

export function buildRoad(state, type, x, z) {
  const def = ROAD_DEFS[type];
  if (!def) return { ok: false, reason: 'Unknown road' };
  if (state.money < def.cost) return { ok: false, reason: 'Not enough kwacha' };
  const place = canBuildRoad(state, type, x, z);
  if (!place.ok) return place;
  state.money -= def.cost;
  (type === 'bridge' ? state.bridges : state.roads).push([x, z]);
  log(state, `${def.name} built at ${x}, ${z}`, 'info', 'build');
  refresh(state);
  return { ok: true };
}

// Unified placement API used by the HUD and canvas.
export function removeRoad(state, x, z) {
  const i = state.roads.findIndex(([rx, rz]) => rx === x && rz === z);
  const j = state.bridges.findIndex(([bx, bz]) => bx === x && bz === z);
  const isBridge = i < 0 && j >= 0;
  if (i < 0 && j < 0) return { ok: false, reason: 'No road or bridge here' };
  const def = ROAD_DEFS[isBridge ? 'bridge' : 'road'];
  const refund = Math.round(def.cost / 2);
  (isBridge ? state.bridges : state.roads).splice(isBridge ? j : i, 1);
  state.money += refund;
  log(state, `Removed ${def.name.toLowerCase()} (MK ${fmt(refund)} back)`, 'warn', 'build');
  refresh(state);
  return { ok: true, refund };
}

export const placementCheck = (state, type, x, z) => ROAD_DEFS[type]
  ? canBuildRoad(state, type, x, z) : canPlace(state, type, x, z);
export const placementCost = (state, type) => ROAD_DEFS[type]
  ? (state.money >= ROAD_DEFS[type].cost ? { ok: true } : { ok: false, reason: 'Not enough kwacha' })
  : affordability(state, type);
export const place = (state, type, x, z, rot = 0) => ROAD_DEFS[type]
  ? buildRoad(state, type, x, z) : build(state, type, x, z, rot);

// ---------------------------------------------------------------- Buildings

// Effective tile footprint after quarter-turn rotations (0, 1, 2, 3).
export const footprint = (type, rot = 0) => {
  const def = buildingDef(type);
  if (!def) return { w: 1, h: 1 };
  return ((rot || 0) & 1) ? { w: def.h, h: def.w } : { w: def.w, h: def.h };
};

export function canPlace(state, type, x, z, ignoreId = null, rot = 0) {
  const def = buildingDef(type);
  if (!def) return { ok: false, reason: 'Unknown building' };
  const fp = footprint(type, rot);
  for (let j = z; j < z + fp.h; j++) {
    for (let i = x; i < x + fp.w; i++) {
      if (!inMap(i, j)) return { ok: false, reason: 'Outside the village boundary' };
      const t = roadAt(state, i, j);
      if (t !== T.GRASS) {
        return { ok: false, reason: t === T.HILL ? 'Too steep and rocky' : t === T.WATER ? 'In the river' : 'Blocks the road' };
      }
    }
  }
  const hit = state.buildings.some((b) => {
    if (ignoreId !== null && b.id === ignoreId) return false;
    const d = footprint(b.type, b.rot);
    return x < b.x + d.w && x + fp.w > b.x && z < b.z + d.h && z + fp.h > b.z;
  });
  if (hit) return { ok: false, reason: 'Space already occupied' };
  if (def.unique && state.buildings.some((b) => b.type === type && b.id !== ignoreId)) {
    return { ok: false, reason: `Only one ${def.name} may be built` };
  }
  if (def.nearWater && !touchesWater(x, z, fp.w, fp.h)) return { ok: false, reason: 'Must be beside the river' };
  return { ok: true };
}

export const hasTech = (state, key) => Boolean(state.tech?.includes(key));
export const civicActive = (state, key) => (state.civic?.[key] || 0) > 0;
// Diminishing returns so a large household sample cannot overwhelm building effects.
export const specialistCount = (state, job) => Math.min(200, state.specialists?.[job] || 0);
export const buildingDef = (type) => BUILDINGS[type] || MATERIAL_BUILDINGS[type];

export function materialNeed(state, type) {
  const need = { ...(MATERIAL_COST[type] || {}) };
  if (need.poles && hasTech(state, 'thatch_craft')) need.poles = Math.max(1, need.poles - 1);
  delete need.bricks; // kiln bricks live in state.bricks
  return need;
}

export function affordability(state, type) {
  const def = buildingDef(type);
  if (!def) return { ok: false, reason: 'Unknown building' };
  if (def.tier > state.tier) return { ok: false, reason: `Unlocks at tier ${def.tier}` };
  if (def.needsPower && !state.power) return { ok: false, reason: 'Requires the Solar Mini-grid' };
  let cost = def.cost, bricks = def.bricks || 0;
  if (type === 'hut' && hasTech(state, 'thatch_craft')) cost = Math.round(cost * 0.8);
  if (bricks && hasTech(state, 'brick_tech')) bricks = Math.round(bricks * 0.85);
  if (state.money < cost) return { ok: false, reason: 'Not enough kwacha' };
  if (state.bricks < bricks) return { ok: false, reason: 'Not enough bricks (build a kiln)' };
  const mats = materialNeed(state, type);
  for (const [k, amount] of Object.entries(mats)) {
    if (k === 'bricks') continue;
    if ((state.materials?.[k] || 0) < amount) {
      return { ok: false, reason: `Need ${amount} ${MATERIALS[k].name} (poles from woodlots, cement/iron from workshops)` };
    }
  }
  return { ok: true };
}

function addBuilding(state, type, x, z, extra = {}) {
  const b = { id: state.nextId++, type, x, z, progress: 1, broken: false, ...extra };
  if (type === 'field') Object.assign(b, {
    crop: extra.crop || 'maize', fertilise: true, fertilised: false, planted: false, growth: 0,
    soil: Math.round(state.soil), lastCrop: null, rotationBonus: 0, fallow: false,
  });
  state.buildings.push(b);
  return b;
}

export function build(state, type, x, z, rot = 0) {
  const money = affordability(state, type);
  if (!money.ok) return money;
  const r = (rot || 0) & 3;
  const place = canPlace(state, type, x, z, null, r);
  if (!place.ok) return place;
  const def = buildingDef(type);
  state.money -= type === 'hut' && hasTech(state, 'thatch_craft') ? Math.round(def.cost * 0.8) : def.cost;
  state.bricks -= (def.bricks && hasTech(state, 'brick_tech')) ? Math.round(def.bricks * 0.85) : def.bricks || 0;
  for (const [k, amount] of Object.entries(materialNeed(state, type))) state.materials[k] -= amount;
  const b = addBuilding(state, type, x, z, { progress: 0, rot: r });
  log(state, `Construction started: ${def.name}`, 'info', 'build');
  refresh(state);
  return { ok: true, building: b };
}

// Relocates an existing building cleanly without demolishing or losing progress/staff.
export function relocateBuilding(state, id, x, z, rot = null) {
  const b = state.buildings.find((v) => v.id === id);
  if (!b) return { ok: false, reason: 'Nothing to move' };
  const nextRot = rot === null ? ((b.rot || 0) & 3) : ((rot || 0) & 3);
  const check = canPlace(state, b.type, x, z, b.id, nextRot);
  if (!check.ok) return check;
  b.x = x;
  b.z = z;
  b.rot = nextRot;
  const def = buildingDef(b.type);
  log(state, `Moved: ${def ? def.name : 'building'}`, 'info', 'build');
  refresh(state);
  return { ok: true, building: b };
}

// Rotates a placed building 90 degrees clockwise when its rotated footprint fits.
export function rotateBuilding(state, id) {
  const b = state.buildings.find((v) => v.id === id);
  if (!b) return { ok: false, reason: 'Nothing to rotate' };
  const nextRot = ((b.rot || 0) + 1) & 3;
  const check = canPlace(state, b.type, b.x, b.z, b.id, nextRot);
  if (!check.ok) return { ok: false, reason: 'No room to rotate here' };
  b.rot = nextRot;
  refresh(state);
  return { ok: true, building: b };
}

export function demolish(state, id) {
  const i = state.buildings.findIndex((b) => b.id === id);
  if (i < 0) return { ok: false, reason: 'Nothing there' };
  const [b] = state.buildings.splice(i, 1);
  const def = buildingDef(b.type);
  const refund = def ? b.progress < 1 ? Math.round(def.cost / 2) : Math.round(def.cost * 0.4) : 0;
  const bricksBack = def && b.progress >= 1 ? Math.round((def.bricks || 0) * 0.5) : 0;
  state.money += refund;
  state.bricks += bricksBack;
  if (b.progress < 1) {
    for (const [k, n] of Object.entries(materialNeed(state, b.type))) state.materials[k] += n;
  }
  log(state, `Demolished: ${def ? def.name : 'building'} (recovered MK ${fmt(refund)}${bricksBack ? `, ${fmt(bricksBack)} bricks` : ''})`, 'warn', 'build');
  refresh(state);
  return { ok: true, refund, bricks: bricksBack };
}

export const upgradeCost = (state, b) => {
  const to = UPGRADES[b.type];
  if (!to) return null;
  const def = BUILDINGS[to];
  const cost = Math.max(0, def.cost - Math.round(BUILDINGS[b.type].cost * 0.35));
  return { to, cost, bricks: def.bricks || 0, tier: def.tier };
};

export function upgradeBuilding(state, id) {
  const b = state.buildings.find((v) => v.id === id);
  if (!b) return { ok: false, reason: 'Nothing there' };
  const info = upgradeCost(state, b);
  if (!info) return { ok: false, reason: 'No upgrade available for this building' };
  if (b.progress < 1) return { ok: false, reason: 'Finish construction first' };
  if (info.tier > state.tier) return { ok: false, reason: `Unlocks at tier ${info.tier}` };
  if (state.money < info.cost) return { ok: false, reason: 'Not enough kwacha' };
  if (state.bricks < info.bricks) return { ok: false, reason: 'Not enough bricks (build a kiln)' };
  const mats = materialNeed(state, info.to);
  for (const [k, n] of Object.entries(mats)) {
    if ((state.materials?.[k] || 0) < n) return { ok: false, reason: `Need ${n} ${MATERIALS[k].name}` };
  }
  state.money -= info.cost;
  state.bricks -= info.bricks;
  for (const [k, n] of Object.entries(mats)) state.materials[k] -= n;
  b.type = info.to;
  b.progress = 0;
  b.broken = false;
  log(state, `Upgrading to ${BUILDINGS[info.to].name}`, 'info', 'build');
  refresh(state);
  return { ok: true, building: b };
}

// Upgrades every eligible residential compound that can currently be afforded.
export function upgradeAllReadyHomes(state) {
  let count = 0;
  const upgraded = [];
  for (const b of [...state.buildings]) {
    if (b.type !== 'hut' && b.type !== 'brickhouse') continue;
    const st = homeStatus(state, b);
    if (!st?.upgradeReady || !st.upgrade) continue;
    const res = upgradeBuilding(state, b.id);
    if (res.ok) {
      count += 1;
      upgraded.push(b);
    }
  }
  return count
    ? { ok: true, count, upgraded }
    : { ok: false, reason: 'No eligible homes ready & affordable to upgrade' };
}

export const countDone = (state, type) => state.buildings.filter((b) => b.type === type && b.progress >= 1).length;
const done = (state) => state.buildings.filter((b) => b.progress >= 1);

export function isPlantingWindow(month) {
  return month === 10 || month === 11;
}

export function setCrop(state, id, crop) {
  const b = state.buildings.find((v) => v.id === id && v.type === 'field');
  if (!b || !CROPS[crop]) return { ok: false, reason: 'No such field' };
  if (b.fallow) return { ok: false, reason: 'This field is resting — end fallow first' };
  if (b.planted && !isPlantingWindow(state.month)) return { ok: false, reason: 'This crop is already in the ground' };
  b.crop = crop;
  return { ok: true };
}

export function toggleFallow(state, id) {
  const b = state.buildings.find((v) => v.id === id && v.type === 'field');
  if (!b) return { ok: false, reason: 'No such field' };
  if (!b.fallow && b.planted) return { ok: false, reason: 'Cannot rest a field with a crop in it' };
  b.fallow = !b.fallow;
  log(state, b.fallow ? 'A field was rested to recover fertility' : 'A rested field is back in cultivation', 'info', 'farm');
  return { ok: true };
}

export function repair(state, id) {
  const b = state.buildings.find((v) => v.id === id);
  if (!b || !b.broken) return { ok: false, reason: 'Nothing to repair' };
  if (state.money < 80000) return { ok: false, reason: 'Repairs cost MK 80,000' };
  state.money -= 80000;
  b.broken = false;
  log(state, `${buildingDef(b.type)?.name || 'Building'} repaired`, 'good', 'build');
  refresh(state);
  return { ok: true };
}

// ---------------------------------------------------------------- Livestock

export const herdCarrying = (state) => (countDone(state, 'kraal') * (70 + state.forest * 0.7) + 30)
  * (1 + Math.min(0.2, Math.sqrt(specialistCount(state, 'Herder')) * 0.02));

export function tradeLivestock(state, kind, delta) {
  const h = state.herd;
  const price = LIVESTOCK_PRICE[kind];
  if (!h || !price || !Number.isInteger(delta) || delta === 0) return { ok: false, reason: 'Unknown livestock order' };
  if (delta > 0) {
    if (!countDone(state, 'kraal')) return { ok: false, reason: 'Build a Livestock Kraal first' };
    const cost = delta * price;
    if (state.money < cost) return { ok: false, reason: 'Not enough kwacha' };
    if (h[kind] + delta > herdCarrying(state)) return { ok: false, reason: 'Not enough grazing land' };
    state.money -= cost;
    h[kind] += delta;
    log(state, `Bought ${delta} ${kind} for MK ${fmt(cost)}`, 'good', 'farm');
  } else {
    const n = Math.min(-delta, h[kind]);
    if (n <= 0) return { ok: false, reason: `No ${kind} to sell` };
    h[kind] -= n;
    const income = n * Math.round(price * 0.75);
    state.money += income;
    log(state, `Destocked ${n} ${kind} for MK ${fmt(income)}`, 'good', 'money');
  }
  return { ok: true };
}

function livestock(state) {
  const kraals = countDone(state, 'kraal');
  const h = state.herd;
  if (!kraals) {
    h.cattle = Math.floor(h.cattle * 0.9);
    h.goats = Math.floor(h.goats * 0.9);
    h.chickens = Math.floor(h.chickens * 0.85);
    return;
  }
  const grazing = state.forest >= 40 || isRainy(state.month);
  if (!grazing && !state.drought) {
    const fodder = Math.round(h.cattle * 18 + h.goats * 6);
    const eaten = Math.min(state.stock.maize, fodder);
    state.stock.maize -= eaten;
    if (eaten < fodder * 0.6) log(state, 'Livestock short of fodder — herds are thinning', 'warn', 'farm');
  }
  const carrying = herdCarrying(state);
  const total = h.cattle + h.goats + h.chickens;
  if (!state.drought && state.hunger < 0.1 && (grazing || state.stock.maize > state.pop * 2)) {
    if (total < carrying) {
      h.cattle = Math.min(Math.round(carrying * 0.2), Math.round(h.cattle * 1.035 + 0.2));
      h.goats = Math.min(Math.round(carrying * 0.4), Math.round(h.goats * 1.06 + 0.3));
      h.chickens = Math.min(Math.round(carrying * 0.5), Math.round(h.chickens * 1.12 + 0.6));
    }
  } else if (state.drought || state.hunger > 0.15) {
    h.cattle = Math.floor(h.cattle * 0.96);
    h.goats = Math.floor(h.goats * 0.94);
    h.chickens = Math.floor(h.chickens * 0.9);
  }
  if (isRainy(state.month) && state.health < 65 && rand(state) < 0.04) {
    h.goats = Math.round(h.goats * 0.85);
    h.cattle = Math.round(h.cattle * 0.9);
    log(state, 'Livestock disease: goats and cattle lost', 'bad', 'farm');
  }
}

// ---------------------------------------------------------------- Bulk orders

export function repairAll(state) {
  const broken = state.buildings.filter((b) => b.broken);
  let count = 0;
  for (const b of broken) if (repair(state, b.id).ok) count += 1;
  return count ? { ok: true, count } : { ok: false, reason: 'Nothing to repair' };
}

export function sellAllCash(state) {
  const goods = Object.keys(state.stock).filter((g) => g !== 'maize'
    && !(g === 'tobacco' && !isAuctionOpen(state.month)));
  let total = 0;
  for (const g of goods) {
    const res = sell(state, g, 1e9);
    if (res.ok) total += res.income;
  }
  return total ? { ok: true, income: total } : { ok: false, reason: 'Nothing to sell right now' };
}

export function fertiliseAll(state, on = true) {
  let count = 0;
  for (const b of done(state)) {
    if (b.type === 'field' && !b.fallow && b.fertilise !== on) { b.fertilise = on; count += 1; }
  }
  return { ok: true, count };
}

export function restWornFields(state, threshold = 45) {
  let count = 0;
  for (const b of done(state)) {
    if (b.type === 'field' && !b.planted && !b.fallow && (b.soil ?? state.soil) < threshold) {
      toggleFallow(state, b.id);
      count += 1;
    }
  }
  return count ? { ok: true, count } : { ok: false, reason: 'No unplanted fields with poor soil' };
}

export function cancelConstruction(state) {
  const sites = state.buildings.filter((b) => b.progress < 1);
  for (const b of sites) demolish(state, b.id);
  return sites.length ? { ok: true, count: sites.length } : { ok: false, reason: 'No construction sites' };
}

// ---------------------------------------------------------------- Derived stats

export function fieldNeed(state, b) {
  const busyMonth = [10, 11, 0, 3].includes(state.month);
  return (busyMonth ? BUILDINGS.field.workers * 1.4 : BUILDINGS.field.workers * 0.4)
    * PLOUGH[state.plough].labor * (hasTech(state, 'oxen_tech') ? 0.9 : 1);
}

export function labour(state) {
  const workforce = Math.round(state.pop * 0.45);
  let demand = 0;
  let manual = 0;
  for (const b of done(state)) {
    const need = b.type === 'field' ? fieldNeed(state, b) : (buildingDef(b.type).workers || 0);
    demand += need;
    if (b.manualStaff != null && need > 0) manual += Math.min(Math.ceil(need) + 4, Math.max(0, b.manualStaff));
  }
  const available = Math.max(0, workforce + state.ganyu * GANYU_GANG);
  return {
    workforce, demand: Math.round(demand), available, manual: Math.round(manual),
    ratio: demand ? Math.min(1, available / demand) : 1,
    idle: Math.max(0, Math.round(available - Math.max(demand, manual))),
  };
}

export function staffOf(state, b) {
  const d = buildingDef(b.type);
  if (!d.workers || b.progress < 1) return 0;
  const need = b.type === 'field' ? fieldNeed(state, b) : d.workers;
  if (b.manualStaff != null) return Math.min(Math.ceil(need) + 4, Math.max(0, b.manualStaff));
  return Math.round(need * labour(state).ratio);
}

export function staffEfficiency(state, b) {
  const d = buildingDef(b.type);
  if (!d.workers || b.progress < 1) return 1;
  const need = Math.max(0.1, b.type === 'field' ? fieldNeed(state, b) : d.workers);
  return Math.min(1.5, staffOf(state, b) / need) * (state.staffRatio ?? 1);
}

export function setStaff(state, id, delta) {
  const b = state.buildings.find((v) => v.id === id);
  if (!b || b.progress < 1) return { ok: false, reason: 'Nothing to staff' };
  const d = buildingDef(b.type);
  if (!d.workers) return { ok: false, reason: 'This building needs no workers' };
  const need = b.type === 'field' ? fieldNeed(state, b) : d.workers;
  const cur = b.manualStaff != null ? b.manualStaff : Math.round(need * labour(state).ratio);
  b.manualStaff = Math.max(0, Math.min(Math.ceil(need) + 4, cur + delta));
  refresh(state);
  return { ok: true };
}

export function autoStaff(state, id) {
  const b = state.buildings.find((v) => v.id === id);
  if (!b) return { ok: false, reason: 'Nothing there' };
  b.manualStaff = null;
  refresh(state);
  return { ok: true };
}

// Local service supply in units of "one household's share" of the population.
export function coverageAt(state, x, z, group) {
  const types = SERVICE_GROUPS[group];
  if (!types) return 0;
  const lateDry = state.month >= 8 && state.month <= 9;
  const homes = Math.max(1, countDone(state, 'hut') + countDone(state, 'brickhouse') + countDone(state, 'townblock'));
  const perHome = Math.max(1, state.pop / homes);
  let supply = 0;
  for (const b of done(state)) {
    if (!types.includes(b.type) || b.broken) continue;
    const d = buildingDef(b.type), fp = footprint(b.type, b.rot), r = COVERAGE[b.type];
    if (!r || (d.needsPower && !state.power)) continue;
    const dist = Math.hypot(x - (b.x + fp.w / 2), z - (b.z + fp.h / 2));
    if (dist > r) continue;
    const falloff = 1 - 0.5 * (dist / r);
    const cap = d.water ? d.water * (b.type === 'well' && lateDry ? 0.4 : 1)
      : d.sanitation || d.health || (group === 'commerce' ? 140 : group === 'education' ? 130 : 110);
    supply += cap * falloff;
  }
  return supply / perHome;
}

// Per-home coverage, road proximity, and in-place upgrade readiness for map bubbles & lenses.
export function homeStatus(state, b) {
  const d = buildingDef(b.type);
  if (!d?.housing || b.progress < 1) return null;
  const fp = footprint(b.type, b.rot);
  const cx = b.x + fp.w / 2;
  const cz = b.z + fp.h / 2;
  const water = coverageAt(state, cx, cz, 'water');
  const sanitation = coverageAt(state, cx, cz, 'sanitation');
  const health = coverageAt(state, cx, cz, 'health');
  const security = coverageAt(state, cx, cz, 'security');
  const education = coverageAt(state, cx, cz, 'education');
  // Road access: within 6 tiles of a main road, feeder road, or bridge tile.
  let road = false;
  const minX = Math.max(0, Math.floor(cx - 6));
  const maxX = Math.min(MAP_W - 1, Math.ceil(cx + 6));
  const minZ = Math.max(0, Math.floor(cz - 6));
  const maxZ = Math.min(MAP_H - 1, Math.ceil(cz + 6));
  for (let z = minZ; z <= maxZ && !road; z += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const t = terrainAt(x, z);
      if (t === T.ROAD || t === T.BRIDGE) { road = true; break; }
    }
  }
  if (!road && state.roads?.length) {
    for (const [rx, rz] of state.roads) {
      if (Math.hypot(rx + 0.5 - cx, rz + 0.5 - cz) <= 6) { road = true; break; }
    }
  }
  if (!road && state.bridges?.length) {
    for (const [bx, bz] of state.bridges) {
      if (Math.hypot(bx + 0.5 - cx, bz + 0.5 - cz) <= 6) { road = true; break; }
    }
  }
  const scores = [
    Math.min(1, water),
    Math.min(1, sanitation),
    Math.min(1, health),
    Math.min(1, security),
    Math.min(1, education),
    road ? 1 : 0.25,
  ];
  let parkBonus = 0;
  for (const p of done(state)) {
    const pd = buildingDef(p.type);
    const pfp = footprint(p.type, p.rot);
    const pr = COVERAGE[p.type];
    if (!pd?.happy || !pr) continue;
    if (Math.hypot(cx - (p.x + pfp.w / 2), cz - (p.z + pfp.h / 2)) <= pr) {
      parkBonus += pd.happy;
    }
  }
  const happiness = clamp(Math.round((scores.reduce((a, v) => a + v, 0) / scores.length) * 100) + Math.min(28, parkBonus));
  let issue = null;
  if (water < 0.65) issue = 'water';
  else if (sanitation < 0.55) issue = 'sanitation';
  else if (health < 0.45 && state.pop >= 250) issue = 'health';
  else if (!road) issue = 'road';
  const up = upgradeCost(state, b);
  const upgradeReady = Boolean(
    up
    && up.tier <= state.tier
    && water >= 0.6
    && sanitation >= 0.45
    && (b.type === 'hut' || health >= 0.4)
  );
  return {
    water, sanitation, health, security, education, road, happiness, issue,
    upgradeReady, upgrade: up,
  };
}

function localCoverage(state, group) {
  const homes = done(state).filter((b) => buildingDef(b.type).housing);
  if (!homes.length) return 0;
  let served = 0;
  for (const h of homes) {
    const d = footprint(h.type, h.rot);
    served += Math.min(1, coverageAt(state, h.x + d.w / 2, h.z + d.h / 2, group));
  }
  return served / homes.length;
}

// Recomputes the indicators that depend only on the current buildings and stocks.
// Map pins point at the exact compound that needs attention, not just a generic alert.
function computePins(state) {
  const pins = [];
  const add = (b, kind, text) => {
    const fp = footprint(b.type, b.rot);
    pins.push({ x: Math.round(b.x + fp.w / 2), z: Math.round(b.z + fp.h / 2), kind, text });
  };
  for (const b of state.buildings) {
    if (b.broken) add(b, 'repair', 'Broken — needs repair');
    else if (b.progress < 1) add(b, 'build', 'Under construction');
    if (b.type === 'well' && b.progress >= 1 && state.month >= 8 && state.month <= 9) {
      add(b, 'water', 'Rope well running dry');
    }
  }
  if (state.hunger > 0.15) {
    const homes = state.buildings.filter((b) => b.progress >= 1 && buildingDef(b.type).housing);
    if (homes.length) add(homes[0], 'food', 'Households going hungry');
  }
  if (state.armyworm) {
    const field = state.buildings.find((b) => b.type === 'field' && b.planted);
    if (field) add(field, 'farm', 'Fall armyworm in fields');
  }
  return pins.slice(0, 24);
}

export function refresh(state) {
  syncFamilies(state);
  const list = done(state);
  const pop = Math.max(1, state.pop);
  const power = list.some((b) => b.type === 'solargrid');
  state.power = power;
  const thatch = hasTech(state, 'thatch_craft');
  state.housing = list.reduce((s, b) => s + (buildingDef(b.type).housing || 0)
    + (thatch && (b.type === 'hut' || b.type === 'brickhouse') ? 20 : 0), 0);
  const cov = {};
  for (const group of Object.keys(SERVICE_GROUPS)) cov[group] = Math.round(localCoverage(state, group) * 100);
  if (civicActive(state, 'cleanup')) cov.sanitation = clamp(cov.sanitation + 12);
  cov.security = clamp(cov.security + Math.min(10, Math.sqrt(specialistCount(state, 'Police officer')) * 2));
  state.coverage = cov;
  const l = labour(state);
  state.staffRatio = l.manual > l.available ? l.available / l.manual : 1;
  const lateDry = state.month >= 8 && state.month <= 9;
  const waterCap = list.reduce((s, b) => {
    const d = buildingDef(b.type);
    if (!d.water || b.broken || (d.needsPower && !power)) return s;
    return s + d.water * (b.type === 'well' && lateDry ? 0.4 : 1);
  }, 0);
  state.water = Math.round(clamp(30 + (waterCap / pop) * 100) * 0.65 + clamp(30 + cov.water * 0.7) * 0.35);
  const sanitTech = hasTech(state, 'sanitation_tech') ? 1.3 : 1;
  const healthTech = hasTech(state, 'health_tech') ? 1.25 : 1;
  const has = (t) => list.some((b) => b.type === t);
  const sanitation = Math.min(1, list.reduce((s, b) => s + (buildingDef(b.type).sanitation || 0) * (b.type === 'latrine' ? sanitTech : 1), 0) / pop);
  const care = Math.min(1, list.reduce((s, b) => s + (buildingDef(b.type).health || 0) * healthTech, 0) / pop);
  const teacherBoost = Math.min(0.12, Math.sqrt(specialistCount(state, 'Teacher')) * 0.01);
  const nurseBoost = 1 + Math.min(0.25, Math.sqrt(specialistCount(state, 'Nurse')) * 0.025);
  const education = clamp((((has('school') || has('brickschool') ? 0.6 : 0) + (has('secondary') ? 0.4 : 0)) * 0.5
    + (cov.education / 100) * 0.5) + (hasTech(state, 'literacy') ? 0.1 : 0)
    + teacherBoost + (civicActive(state, 'literacyDrive') ? 0.1 : 0));
  state.health = Math.round(clamp(20 + state.water * 0.32
    + (care * 0.65 * nurseBoost + (cov.health / 100) * 0.35) * 25
    + (sanitation * 0.65 + (cov.sanitation / 100) * 0.35) * 15
    + (state.drive > 0 ? 8 : 0) - (isRainy(state.month) ? 6 : 0) - state.hunger * 40));
  const milled = has('chigayo') && (power || state.fuel > 0);
  state.foodHappiness = Math.round(clamp((1 - state.hunger) * 80 + (milled ? 15 : 0) + (cov.commerce >= 20 ? 5 : 0)));
  state.education = Math.round(education * 100);
  state.happiness = Math.round(clamp(state.foodHappiness * 0.45 + state.water * 0.2 + state.health * 0.2
    + education * 10 + (cov.security / 100) * 7
    + (hasTech(state, 'literacy') ? 5 : 0) + (hasTech(state, 'civic_tech') ? 8 : 0)
    + (civicActive(state, 'literacyDrive') ? 4 : 0)
    + (has('monument') ? 20 : 0)
    + (LEVIES[state.policies?.levy ?? 0]?.happiness || 0)));
  state.storage = 8000 + list.reduce((s, b) => s + (buildingDef(b.type).storage || 0), 0) * (hasTech(state, 'village_granary') ? 1.25 : 1);
  state.pins = computePins(state);
  return state;
}

export function storageLossRate(state) {
  const base = countDone(state, 'silo') ? 0.008 : countDone(state, 'crib') ? 0.018 : 0.045;
  return (isRainy(state.month) ? base * 1.5 : base) * (state.policies?.grainBank ? 0.5 : 1)
    * (hasTech(state, 'village_granary') ? 0.75 : 1);
}

// How many months the current stores can feed the village at current population,
// assuming no further harvests. Fish can stand in for twice their weight in maize.
export function grainRunway(state) {
  const waste = countDone(state, 'chigayo') ? 1.08 : 1;
  const loss = storageLossRate(state);
  const draw = (m) => Math.round(Math.max(1, state.pop) * (isLean(m) ? 3 : 2) * waste);
  let stock = state.stock.maize + state.stock.chambo * 2;
  let months = 0;
  for (let i = 0; i < 24; i++) {
    const m = (state.month + i) % 12;
    if (stock < draw(m)) break;
    stock = (stock - draw(m)) * (1 - loss);
    months += 1;
  }
  const planted = done(state).some((b) => b.type === 'field' && b.planted);
  const toHarvest = state.month <= 3 ? 3 - state.month : 15 - state.month;
  return { months, draw: draw(state.month), toHarvest, planted };
}

export function salePrice(state, good) {
  const roadBonus = Math.min(0.12, ((state.roads?.length || 0) + (state.bridges?.length || 0) * 2) * 0.002);
  let p = GOODS[good].price * state.prices[good] * TRANSPORT[state.transport].bonus * (1 + roadBonus);
  if (countDone(state, 'market')) p *= 1.08;
  p *= 1 + Math.min(0.05, Math.sqrt(specialistCount(state, 'Trader')) * 0.005)
    + (civicActive(state, 'marketInspect') ? 0.04 : 0);
  if (hasTech(state, 'coop_tech')) p *= 1.05;
  if (hasTech(state, 'processing_tech') && (good === 'tobacco' || good === 'cotton')) p *= 1.05;
  if ((good === 'tobacco' || good === 'cotton') && countDone(state, 'auction')) p *= 1.15;
  if (good === 'tobacco' && !isAuctionOpen(state.month)) p *= 0.6; // private vendors lowball
  if (isRainy(state.month)) p *= 0.85 + 0.15 * Math.min(1, TRANSPORT[state.transport].mud + roadBonus);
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
  // Flooding the local market depresses the price until traders restock.
  const shock = Math.min(0.22, 0.16 * Math.log1p(sale / 12000)) * (civicActive(state, 'marketInspect') ? 0.5 : 1);
  state.prices[good] = clamp(state.prices[good] * (1 - shock), 0.55, 1.5);
  log(state, `Sold ${fmt(sale)} kg of ${GOODS[good].name} for MK ${fmt(income)}`, 'good', 'money');
  refresh(state);
  return { ok: true, income };
}

// Fulfills a live trader mini-order with a percentage bonus on top of market price.
export function completeTradeOrder(state, order) {
  if (!order || !GOODS[order.good] || !(amount(order.kg) > 0)) {
    return { ok: false, reason: 'Invalid trader order' };
  }
  const qty = amount(order.kg);
  const inStore = Math.floor(state.stock[order.good] ?? 0);
  if (inStore < qty) {
    return { ok: false, reason: `Need ${fmt(qty)} kg of ${GOODS[order.good].name}` };
  }
  const res = sell(state, order.good, qty);
  if (!res.ok) return res;
  const bonusRate = Number.isFinite(order.bonus) ? order.bonus : 0.25;
  const bonus = Math.round(res.income * bonusRate);
  state.money += bonus;
  const total = res.income + bonus;
  log(state, `Trader order filled: ${fmt(qty)} kg ${GOODS[order.good].name} for MK ${fmt(total)} (+${Math.round(bonusRate * 100)}% bonus)`, 'good', 'money');
  refresh(state);
  return { ok: true, income: total, bonus };
}

export function maizeBuyPrice(state) {
  const bank = state.policies?.grainBank ? 0.9 : 1;
  return Math.round(GOODS.maize.price * state.prices.maize * (isLean(state.month) ? 1.6 : 1.15) * bank);
}

export function buyMaize(state, kg) {
  const quantity = amount(kg);
  if (!(quantity > 0)) return { ok: false, reason: 'Choose how much maize to buy' };
  const cost = quantity * maizeBuyPrice(state);
  if (state.money < cost) return { ok: false, reason: 'Not enough kwacha' };
  if (quantity > freeStorage(state)) return { ok: false, reason: 'No storage space left' };
  state.money -= cost;
  state.stock.maize += quantity;
  state.prices.maize = clamp(state.prices.maize + Math.min(0.1, 0.05 * Math.log1p(quantity / 15000)), 0.55, 1.5);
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

export const loanLimit = (state) => (countDone(state, 'hall') ? 1.5 : 1)
  * (state.microfinance ? 3000000 : 900000) * (hasTech(state, 'coop_tech') ? 1.25 : 1);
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
  if (next.needs === 'kraal' && (state.herd?.cattle || 0) < 4) return { ok: false, reason: 'Needs at least 4 cattle for an oxen plough' };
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
    irrigation: { cost: Math.round(1600000 * (hasTech(state, 'irrigation_tech') ? 0.75 : 1)),
      tier: 2, text: 'Treadle pumps and canals: a second dry-season (dimba) harvest' },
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

export function setLevy(state, level) {
  if (!Number.isInteger(level) || level < 0 || level >= LEVIES.length) return { ok: false, reason: 'Unknown levy rate' };
  state.policies.levy = level;
  log(state, `Council set the market levy to ${LEVIES[level].name}`, 'info', 'money');
  refresh(state);
  return { ok: true };
}

export function buyPolicy(state, key) {
  const offer = POLICY_OFFERS[key];
  if (!offer) return { ok: false, reason: 'Unknown policy' };
  if (state.policies[key]) return { ok: false, reason: 'Already running' };
  if (offer.tier > state.tier) return { ok: false, reason: `Unlocks at tier ${offer.tier}` };
  if (state.money < offer.cost) return { ok: false, reason: 'Not enough kwacha' };
  state.money -= offer.cost;
  state.policies[key] = true;
  log(state, `Council launched: ${offer.name}`, 'good', 'tech');
  refresh(state);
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

export function civicStatus(state, key) {
  const def = CIVIC[key];
  if (!def) return { ok: false, reason: 'Unknown civic campaign' };
  const v = state.civic?.[key] || 0;
  if (v > 0) return { ok: false, reason: `Running (${v} mo left)` };
  if (v < 0) return { ok: false, reason: `Cooling down (${-v} mo)` };
  const other = Object.entries(state.civic || {}).find(([k, n]) => k !== key && n > 0);
  if (other) return { ok: false, reason: `${CIVIC[other[0]].name} is running` };
  if (state.money < def.cost) return { ok: false, reason: 'Not enough kwacha' };
  return { ok: true };
}

export function launchCivic(state, key) {
  const check = civicStatus(state, key);
  if (!check.ok) return check;
  const def = CIVIC[key];
  state.money -= def.cost;
  state.civic[key] = def.months > 0 ? def.months : -def.cooldown;
  if (key === 'grainRelease') {
    state.hunger = Math.max(0, state.hunger * 0.45);
    state.money -= Math.min(state.stock.maize, Math.round(state.pop * 2));
    state.stock.maize = Math.max(0, state.stock.maize - Math.round(state.pop * 2));
  }
  log(state, `Civic campaign launched: ${def.name}`, 'good', 'tech');
  refresh(state);
  return { ok: true };
}

function tickCivic(state) {
  for (const [key, def] of Object.entries(CIVIC)) {
    let v = state.civic?.[key] || 0;
    if (v > 0) { v -= 1; if (v === 0) v = -def.cooldown; }
    else if (v < 0) v += 1;
    state.civic[key] = v;
  }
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

export function campaignProgress(state) {
  if (state.campaign === null || !Number.isInteger(state.campaign)) return;
  if (state.campaign >= CAMPAIGN_STAGES.length) return;
  const stage = CAMPAIGN_STAGES[state.campaign];
  if (!stage.check(state)) return;
  if (stage.reward) {
    state.money += stage.reward;
    log(state, `${stage.title} complete — council grant MK ${fmt(stage.reward)}`, 'good', 'star');
  } else {
    log(state, `${stage.title} complete!`, 'good', 'star');
  }
  state.campaign += 1;
  const next = CAMPAIGN_STAGES[state.campaign];
  if (next) log(state, `${next.title}: ${next.desc}`, 'good', 'star');
}

export function checkProgress(state) {
  if (state.won) return;
  if (state.wonderVictory) {
    state.won = true;
    state.victoryShown = false;
    log(state, 'Zikomo! The Heritage Tower stands — a lasting Boma for the district!', 'good', 'star');
    return;
  }
  if (!milestones(state).every((m) => m.done)) return;
  if (state.tier < TIERS.length) {
    state.tier += 1;
    log(state, `The community has grown into a ${TIERS[state.tier - 1].name}!`, 'good', 'star');
  } else {
    state.won = true;
    state.victoryShown = false;
    log(state, 'Zikomo! Your boma is a thriving, self-sustaining trading hub.', 'good', 'star');
  }
}

export const score = (state) => Math.max(0, Math.round(
  state.pop * 2 + state.year * 150 + state.happiness * 40 + state.health * 20
  + state.forest * 30 + state.soil * 20 - state.debt / 5000 + (state.won ? 5000 : 0)
  + (countDone(state, 'monument') ? 3000 + state.monumentAge * 100 : 0),
));

export const ACHIEVEMENTS = [
  { id: 'first_harvest', name: 'First Harvest', desc: 'Bring in 10,000 kg of produce',
    test: (s) => s.harvested >= 10000 },
  { id: 'lean_survivor', name: 'Through Njala', desc: 'Survive Jan–Mar with no hunger',
    test: (s) => s.month === 3 && s.history.slice(-3).length === 3
      && s.history.slice(-3).every((r) => r.month >= 0 && r.month <= 2 && r.hunger <= 1) },
  { id: 'clean_water', name: 'Clean Water for All', desc: 'Reach 90% clean water access',
    test: (s) => s.water >= 90 },
  { id: 'healthy_village', name: 'Healthy Community', desc: '85% health with 500+ residents',
    test: (s) => s.health >= 85 && s.pop >= 500 },
  { id: 'self_sufficient', name: 'Granaries Full', desc: '9+ months of grain with 800+ people',
    test: (s) => s.pop >= 800 && grainRunway(s).months >= 9 && s.hunger === 0 },
  { id: 'green_boma', name: 'Miombo Steward', desc: 'Keep 70% forest cover to year 5',
    test: (s) => s.forest >= 70 && s.year >= 5 },
  { id: 'heritage', name: 'A Lasting Landmark', desc: 'Complete the Boma Heritage Tower',
    test: (s) => countDone(s, 'monument') > 0 },
  { id: 'scholar', name: 'Holders of Knowledge', desc: 'Complete 4 different fields of study',
    test: (s) => (s.tech?.length || 0) >= 4 },
  { id: 'debt_free', name: 'Out of Debt', desc: 'MK 3M in the bank with no loans by year 4',
    test: (s) => s.year >= 4 && s.debt === 0 && s.money >= 3000000 },
  { id: 'trading_centre', name: 'Malonda', desc: 'Grow into a Trading Centre', test: (s) => s.tier >= 2 },
  { id: 'boma', name: 'Tawuni', desc: 'Found a thriving Boma', test: (s) => s.won },
];

export function checkAchievements(state) {
  let unlocked = 0;
  for (const a of ACHIEVEMENTS) {
    if (state.achievements.includes(a.id) || !a.test(state)) continue;
    state.achievements.push(a.id);
    log(state, `Achievement unlocked: ${a.name}`, 'good', 'star');
    unlocked += 1;
  }
  return unlocked;
}

// ---------------------------------------------------------------- Monthly tick

function farm(state, ratio) {
  const m = state.month;
  const fields = done(state).filter((b) => b.type === 'field');
  for (const f of fields) {
    f.soil ??= state.soil;
    if (f.fallow) {
      f.soil = clamp(f.soil + 1.2, 15, 100);
      continue;
    }
    const crop = CROPS[f.crop];
    const rotation = f.lastCrop && f.lastCrop !== f.crop ? (crop.legume ? 0.15 : 0.08) : 0;
    const planting = isPlantingWindow(m) || (m === 0 && !f.planted);
    if (!f.planted && planting) {
      Object.assign(f, { planted: true, growth: 0.15, care: 0, months: 0, fertilised: false, offSeason: false, rotationBonus: rotation });
    } else if (!f.planted && m === 4 && state.irrigation) {
      Object.assign(f, { planted: true, growth: 0.15, care: 0, months: 0, fertilised: false, offSeason: true, rotationBonus: rotation });
    }
    if (!f.planted) continue;
    f.months += 1;
    f.care += staffEfficiency(state, f);
    f.growth = Math.min(1, f.growth + 0.2);
    if (f.fertilise && !f.fertilised && state.fertiliser >= BAGS_PER_FIELD && f.months <= 3) {
      state.fertiliser -= BAGS_PER_FIELD;
      f.fertilised = true;
    }
    const harvestNow = f.offSeason ? m === 8 : m === crop.harvest;
    if (!harvestNow) continue;
    const soil = 0.45 + f.soil / 125;
    let kg = crop.yield * soil * (f.care / f.months) * PLOUGH[state.plough].yield;
    kg *= f.fertilised ? 1.3 : 0.85;
    kg *= 1 + (f.rotationBonus || 0);
    if (state.policies?.extension) kg *= 1.08;
    if (hasTech(state, 'oxen_tech')) kg *= 1.08;
    if (hasTech(state, 'tractor_tech')) kg *= 1.1;
    if (f.offSeason && hasTech(state, 'irrigation_tech')) kg *= 1.15;
    if (state.drought && !crop.hardy && !state.irrigation) kg *= 0.65;
    if (state.armyworm && f.crop === 'maize') kg *= 0.6;
    if (f.offSeason) kg *= hasTech(state, 'irrigation_tech') ? 0.75 : 0.65;
    kg = Math.round(kg * Math.min(1, f.months / 4));
    const stored = addStock(state, crop.store, Math.round(kg * (crop.feeds ?? 1)));
    state.harvested += stored;
    let soilChange = crop.legume ? 2.0 : -1.6 * (crop.drains || 1);
    soilChange += countDone(state, 'kraal') * 0.35; // kraal manure
    if (f.fertilised) soilChange += 0.8;
    if (f.rotationBonus) soilChange += 0.4;
    f.soil = clamp(f.soil + soilChange, 15, 100);
    const rotated = Boolean(f.rotationBonus);
    f.lastCrop = f.crop;
    f.rotationBonus = 0;
    f.planted = false;
    f.growth = 0;
    log(state, `Harvest in: ${fmt(kg)} kg of ${crop.name}${rotated ? ' (rotation bonus)' : ''}`, 'good', 'farm');
  }
  // District fertility is the average of the village's fields.
  if (fields.length) state.soil = Math.round(fields.reduce((s, f) => s + (f.soil ?? state.soil), 0) / fields.length);
}

function feed(state) {
  const perHead = isLean(state.month) ? (state.relaxed ? 2.5 : 3) : (state.relaxed ? 1.8 : 2); // net draw on community stores
  let need = state.pop * perHead * Math.max(0.75, 1 - (state.herd?.cattle || 0) / 200); // milk offsets grain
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
  capStock(state);
}

function economy(state, ratio) {
  const rainy = isRainy(state.month);
  const baseLevy = (LEVIES[state.policies?.levy ?? 0]?.income ?? 1) - 1;
  let income = Math.round(state.pop * 90 * (1 + baseLevy * (hasTech(state, 'civic_tech') ? 1.15 : 1))
    * (1 + (hasTech(state, 'civic_tech') ? 0.15 : 0) + (countDone(state, 'monument') ? 0.15 : 0)));
  let upkeep = 0;
  for (const [key, offer] of Object.entries(POLICY_OFFERS)) if (state.policies?.[key]) upkeep += offer.upkeep;
  upkeep += (state.bridges?.length || 0) * 5000;
  for (const b of done(state)) {
    const d = buildingDef(b.type);
    upkeep += d.upkeep || 0;
    const staff = d.workers ? staffEfficiency(state, b) : ratio;
    let earn = (d.income || 0) * staff * (0.6 + state.happiness / 250);
    b.profit = 0;
    if (b.type === 'kraal') {
      const h = state.herd;
      earn *= Math.max(0.25, Math.min(2.5, (h.cattle / 10) * 0.5 + (h.goats / 24) * 0.3 + (h.chickens / 50) * 0.2));
    }
    if (b.type === 'chigayo') {
      const burn = Math.round(MILL_FUEL * (hasTech(state, 'diesel_tech') ? 0.6 : 1));
      if (hasTech(state, 'diesel_tech')) earn *= 1.15;
      if (state.power) {
        earn *= 1.25;
        state.millDry = false;
      } else if (state.fuel >= burn) {
        state.fuel -= burn;
        state.millDry = false;
      } else {
        // Run the mill as far as the remaining diesel allows, then stop it.
        earn *= state.fuel / burn;
        state.fuel = 0;
        if (!state.millDry) log(state, 'Maize Mill has run out of diesel', 'warn', 'fire');
        state.millDry = true;
      }
    }
    if (b.type === 'fishery') {
      const catchKg = Math.round(350 * staff * (rainy ? 0.7 : 1)
        * (1 + Math.min(0.3, Math.sqrt(specialistCount(state, 'Fisher')) * 0.03)));
      addStock(state, 'chambo', catchKg);
    }
    if (b.type === 'kiln' && !rainy) {
      if (state.forest > 5) {
        state.bricks += Math.round(8000 * staff * (hasTech(state, 'brick_tech') ? 1.25 : 1));
        state.forest = clamp(state.forest - 0.9);
      }
    }
    b.profit = Math.round(earn);
    if (hasTech(state, 'solar_tech') && b.type === 'solargrid') b.profit = Math.round(b.profit * 1.25);
    if (b.type === 'chigayo') b.profit = Math.round(b.profit * (1 + Math.min(0.15, Math.sqrt(specialistCount(state, 'Miller')) * 0.02)));
    if (b.type === 'factory') b.profit = Math.round(b.profit * (1 + Math.min(0.2, Math.sqrt(specialistCount(state, 'Factory worker')) * 0.02)));
    if (hasTech(state, 'processing_tech') && ['factory', 'ginnery', 'tobaccobarn'].includes(b.type)) b.profit = Math.round(b.profit * 1.25);
    income += b.profit;
  }
  if (state.ganyu > 0) upkeep += state.ganyu * 90000;
  else income += -state.ganyu * 75000;
  state.remittances = state.ganyu < 0 ? -state.ganyu * 75000 : 0;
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
  if (state.forest < 30 && isRainy(state.month)) {
    state.soil = clamp(state.soil - 0.6, 15, 100);
    for (const f of done(state)) if (f.type === 'field') f.soil = clamp((f.soil ?? state.soil) - 0.6, 15, 100);
  }
}

function construct(state, ratio) {
  const weather = isRainy(state.month) ? 0.75 : 1.15;
  const artisan = Math.min(0.25, Math.sqrt(specialistCount(state, 'Artisan')) * 0.025);
  const speed = weather * (hasTech(state, 'thatch_craft') ? 1.15 : 1) * (1 + artisan);
  // An active construction gang: idle workers speed up sites, overcommitment slows them.
  const sites = state.buildings.filter((b) => b.progress < 1);
  const gang = sites.length ? clamp(ratio * 1.3, 0.45, 1.6) : 1;
  for (const b of sites) {
    b.progress = Math.min(1, b.progress + speed * gang / buildingDef(b.type).time);
    if (b.progress >= 1) log(state, `${buildingDef(b.type).name} completed`, 'good', 'build');
  }
}

function materials(state, ratio) {
  const m = state.materials;
  const woodlots = countDone(state, 'woodlot');
  const forestHealthy = state.forest > 12;
  if (forestHealthy) {
    m.poles = Math.min(400, m.poles + 2 + woodlots * 4);
    state.forest = clamp(state.forest - 0.25);
  }
  for (const b of done(state)) {
    const def = MATERIAL_BUILDINGS[b.type];
    if (!def) continue;
    const eff = staffEfficiency(state, b) * ratio;
    let ok = true;
    for (const [k, n] of Object.entries(def.needs || {})) {
      if (k === 'bricks') { if (state.bricks < n) ok = false; }
      else if ((m[k] || 0) < n) ok = false;
    }
    if (!ok) {
      b.profit = 0;
      continue;
    }
    if (def.needs?.bricks) state.bricks -= def.needs.bricks;
    for (const [k, n] of Object.entries(def.needs || {})) if (k !== 'bricks') m[k] -= n;
    for (const [k, n] of Object.entries(def.makes)) m[k] = Math.min(200, m[k] + n * eff);
  }
}

function events(state) {
  const m = state.month;
  const hazard = state.relaxed ? 0.5 : 1;
  const insure = (amount, reason) => {
    if (!state.policies?.insurance) return;
    state.money += amount;
    log(state, `Crop insurance paid MK ${fmt(amount)} for ${reason}`, 'good', 'money');
  };
  if (m === 9) {
    state.drought = false;
    state.vouchers = Math.round(20 + state.pop / 40);
    const dry = rand(state), flood = rand(state);
    state.outlook = dry < (state.droughtRisk ?? 0.2) ? 'Dry spell likely'
      : flood < (state.floodRisk ?? 0.15) ? 'Heavy rains & flooding likely'
        : 'Good rains expected';
    log(state, `FISP/AIP registration open: ${state.vouchers} subsidised bags allocated`, 'info', 'farm');
    log(state, `Season outlook: ${state.outlook}`, state.outlook === 'Good rains expected' ? 'info' : 'warn', 'rain');
  }
  if (m === 3) {
    state.armyworm = false;
    log(state, 'Tobacco auction floors are open', 'good', 'farm');
  }
  if (m === 0) {
    log(state, 'The lean season has begun — watch the grain stores', 'warn', 'food');
    const forecastDry = state.outlook === 'Dry spell likely';
    if (forecastDry || rand(state) < 0.06 * hazard) {
      state.drought = true;
      log(state, 'Dry spell: rains have stalled, yields will suffer', 'bad', 'fire');
      insure(400000, 'drought');
    }
  }
  if ((m === 11 || m === 0 || m === 1) && !state.armyworm && rand(state) < 0.12 * hazard) {
    state.armyworm = true;
    log(state, 'Crop disease alert: Fall armyworm in the maize', 'bad', 'bug');
    insure(200000, 'armyworm damage');
  }
  if ((m === 0 || m === 1) && rand(state) < (state.outlook === 'Heavy rains & flooding likely' ? 0.6 : (state.floodRisk ?? 0.15) * 0.4) * hazard) {
    const lost = Math.round(state.stock.maize * 0.08);
    state.stock.maize -= lost;
    log(state, lost > 0
      ? `River flooding: roads are cut and ${fmt(lost)} kg of grain was spoiled`
      : 'River flooding: roads are cut and the crossing is impassable', 'bad', 'rain');
  }
  if (isRainy(m) && state.health < 60 && !civicActive(state, 'cleanup') && rand(state) < 0.25 * hazard) {
    const lost = Math.ceil(state.pop * 0.01 * hazard);
    state.pop -= lost;
    log(state, `Malaria and cholera outbreak (${lost} lost). Improve water, latrines and care`, 'bad', 'health');
  }
  const pumps = done(state).filter((b) => (b.type === 'borehole' || b.type === 'solarpump') && !b.broken);
  if (pumps.length && rand(state) < 0.05 * hazard) {
    const b = pumps[Math.floor(rand(state) * pumps.length)];
    b.broken = true;
    log(state, `Borehole #${pumps.indexOf(b) + 1} has broken down — click it to repair`, 'warn', 'water');
  }
  if (m === 8 && state.forest < 40) log(state, 'Water table low: deforestation is taking its toll. Plant woodlots', 'warn', 'water');
  for (const good of Object.keys(state.prices)) {
    state.prices[good] = clamp(state.prices[good] + (rand(state) - 0.5) * 0.10 + (1 - state.prices[good]) * 0.3, 0.6, 1.45);
  }
}

// ---------------------------------------------------------------- Households

function familyHash(seed, i) {
  let t = Math.imul((seed || 265) ^ Math.imul(i + 1, 0x9e3779b1), 0x85ebca6b);
  t ^= t >>> 13;
  return (t >>> 0) / 4294967296;
}

function makeFamily(state, i) {
  const buildings = done(state);
  const has = (t) => buildings.some((b) => b.type === t);
  const jobs = availableJobs(state);
  const homes = buildings.filter((b) => ['hut', 'brickhouse', 'townblock'].includes(b.type));
  return {
    id: i + 1,
    surname: SURNAMES[(Math.abs(state.seed || 265) + i * 5) % SURNAMES.length],
    members: 1,
    homeId: homes.length ? homes[Math.floor(familyHash(state.seed, i + 77) * homes.length)].id : null,
    occupation: jobs[Math.floor(familyHash(state.seed, i + 31) * jobs.length)],
    welfare: 'Getting by',
  };
}

function availableJobs(state) {
  const jobs = ['Farmer', 'Farmer', 'Ganyu worker'];
  for (const [job, def] of Object.entries(SPECIALTIES)) {
    const workplaces = def.needs.reduce((n, t) => n + countDone(state, t), 0);
    for (let i = 0; i < Math.min(3, workplaces); i++) jobs.push(job);
  }
  if (['school', 'brickschool', 'secondary'].some((t) => countDone(state, t) > 0)) jobs.push('Pupil');
  return jobs;
}

// Keep a sample of named households whose total membership always equals state.pop.
export function syncFamilies(state) {
  const pop = Math.max(1, state.pop);
  if (!Array.isArray(state.families)) state.families = [];
  const desired = Math.max(6, Math.min(24, Math.round(pop / 220) + 4));
  while (state.families.length < desired) state.families.push(makeFamily(state, state.families.length));
  if (state.families.length > desired) state.families.length = desired;
  const sum = state.families.reduce((n, f) => n + (f.members || 0), 0);
  if (sum <= 0) {
    state.families.forEach((f, i) => { f.members = Math.floor(pop / desired) + (i < pop % desired ? 1 : 0); });
  } else {
    for (const f of state.families) f.members = Math.max(1, Math.round(f.members * pop / sum));
    let diff = pop - state.families.reduce((n, f) => n + f.members, 0);
    const sorted = [...state.families].sort((a, b) => b.members - a.members);
    for (let i = 0; diff !== 0 && i < 300; i++) {
      const f = sorted[i % sorted.length];
      if (diff > 0) { f.members += 1; diff -= 1; }
      else if (f.members > 1) { f.members -= 1; diff += 1; }
    }
  }
  const welfare = state.hunger > 0.15 ? 'Struggling'
    : state.happiness >= 70 && state.hunger < 0.05 ? 'Well off' : 'Getting by';
  const jobs = availableJobs(state);
  const offset = Math.floor(familyHash(state.seed, 31) * jobs.length);
  const counts = {};
  state.families.forEach((f, i) => {
    f.welfare = welfare;
    // Households take up real roles as workplaces are built, spread evenly over the job pool.
    const job = jobs[(i + offset) % jobs.length];
    f.occupation = job;
    counts[job] = (counts[job] || 0) + f.members;
  });
  state.specialists = counts;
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
  state.migration = delta;
  state.emigration += delta < 0 ? -delta : 0;
  if (delta < -2 && rand(state) < 0.3) log(state, `${-delta} residents left for the towns in search of work`, 'warn', 'people');
  else if (delta > 2 && rand(state) < 0.3) log(state, `${delta} newcomers arrived seeking land and work`, 'info', 'people');
}

export function advanceMonth(state) {
  state.month = (state.month + 1) % 12;
  if (state.month === 0) state.year += 1;
  researchProgress(state);
  tickCivic(state);
  construct(state, labour(state).ratio);
  refresh(state);
  events(state);
  const { ratio } = labour(state);
  farm(state, ratio);
  feed(state);
  livestock(state);
  economy(state, ratio);
  materials(state, ratio);
  environment(state);
  if (state.drive > 0) state.drive -= 1;
  refresh(state);
  demographics(state);
  refresh(state);
  syncFamilies(state);
  const monument = state.buildings.find((b) => b.type === 'monument' && b.progress >= 1 && !b.broken);
  if (monument) {
    state.monumentAge += 1;
    if (state.monumentAge === 12 && !state.wonderVictory) {
      state.wonderVictory = true;
      log(state, 'The Boma Heritage Tower has stood for a year — Heritage Victory!', 'good', 'star');
    }
  } else state.monumentAge = 0;
  campaignProgress(state);
  checkProgress(state);
  checkAchievements(state);
  log(state, `${MONTHS[state.month]}: income MK ${fmt(state.lastIncome)}, costs MK ${fmt(state.lastUpkeep)}`, 'quiet', 'money');
  state.history.push({
    year: state.year, month: state.month, pop: state.pop, money: Math.round(state.money),
    debt: Math.round(state.debt), maize: Math.round(state.stock.maize), storage: Math.round(state.storage),
    soil: Math.round(state.soil), forest: Math.round(state.forest), health: state.health,
    happiness: state.happiness, water: state.water, hunger: Math.round(state.hunger * 100),
    cattle: state.herd.cattle, goats: state.herd.goats, chickens: state.herd.chickens,
    migration: state.migration,
    maizePrice: state.prices.maize, tobaccoPrice: state.prices.tobacco,
    groundnutsPrice: state.prices.groundnuts,
    income: state.lastIncome, upkeep: state.lastUpkeep, tier: state.tier,
  });
  if (state.history.length > 240) state.history.shift();
  return state;
}

export function techStatus(state, key) {
  const t = TECH[key];
  if (!t) return { ok: false, reason: 'Unknown field of study' };
  if (hasTech(state, key)) return { ok: false, reason: 'Already researched' };
  if (state.research) {
    const busy = TECH[state.research.key]?.name ?? 'another study';
    return { ok: false, reason: `Already researching ${busy}` };
  }
  if (t.era > state.tier) return { ok: false, reason: `Unlocks at tier ${t.era}` };
  const blocked = (t.needs || []).find((need) => !countDone(state, need));
  if (blocked) return { ok: false, reason: `Requires a ${BUILDINGS[blocked].name}` };
  if (t.branch && state.tech.some((k) => TECH[k]?.branch === t.branch)) {
    return { ok: false, reason: 'A rival study in this branch is already complete' };
  }
  if (state.money < t.cost) return { ok: false, reason: 'Not enough kwacha' };
  return { ok: true };
}

export function startResearch(state, key) {
  const check = techStatus(state, key);
  if (!check.ok) return check;
  const t = TECH[key];
  state.money -= t.cost;
  state.research = { key, months: t.months };
  log(state, `Research started: ${t.name} (${t.months} mo)`, 'info', 'tech');
  return { ok: true };
}

function researchProgress(state) {
  if (!state.research) return;
  const r = state.research;
  const t = TECH[r.key];
  // A save from before a study was renamed carries a key that no longer
  // exists. It used to be completed blindly and throw while logging.
  if (!t) {
    state.research = null;
    return;
  }
  r.months -= 1;
  if (r.months <= 0) {
    state.tech.push(r.key);
    log(state, `Research complete: ${t.name} — ${t.desc}`, 'good', 'tech');
    state.research = null;
    refresh(state);
  }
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
    harvested: 0, lastIncome: 0, lastUpkeep: 0, millDry: false,
    buildings: [], roads: [], bridges: [], log: [],
    herd: { cattle: 10, goats: 24, chickens: 50 },
    families: [], migration: 0, emigration: 0, remittances: 0, coverage: {}, staffRatio: 1,
    materials: { poles: 60, cement: 12, iron: 6 }, specialists: {}, civic: {}, pins: [],
    monumentAge: 0, wonderVictory: false, campaign: null,
    tech: [], research: null,
    history: [], showAnnualReport: false, achievements: [], victoryShown: false,
    difficulty: 'normal', relaxed: false, droughtRisk: 0.2, floodRisk: 0.15, outlook: 'Good rains expected',
    policies: { levy: 0, extension: false, grainBank: false, insurance: false },
  };
}

// Bring older saves up to the current schema so new features never orphan a game.
export function migrate(data) {
  if (!data || typeof data !== 'object' || typeof data.year !== 'number') return null;
  const base = baseState(data.seed ?? 265);
  const out = { ...base, ...data };
  out.stock = { ...base.stock, ...(data.stock || {}) };
  out.prices = { ...base.prices, ...(data.prices || {}) };
  out.policies = { ...base.policies, ...(data.policies || {}) };
  out.buildings = Array.isArray(data.buildings) ? data.buildings : [];
  out.log = Array.isArray(data.log) ? data.log : [];
  out.history = Array.isArray(data.history) ? data.history : [];
  out.achievements = Array.isArray(data.achievements) ? data.achievements : [];
  out.roads = Array.isArray(data.roads) ? data.roads : [];
  out.bridges = Array.isArray(data.bridges) ? data.bridges : [];
  out.herd = { ...base.herd, ...(data.herd || {}) };
  out.families = Array.isArray(data.families) ? data.families : [];
  out.materials = { ...base.materials, ...(data.materials || {}) };
  out.specialists = { ...(data.specialists || {}) };
  out.civic = { ...(data.civic || {}) };
  out.pins = Array.isArray(data.pins) ? data.pins : [];
  out.monumentAge = Number(data.monumentAge) || 0;
  out.wonderVictory = Boolean(data.wonderVictory);
  out.campaign = data.campaign === null || data.campaign === undefined ? null : Number(data.campaign);
  // Only studies this build knows about survive a load; anything else would be
  // dereferenced as if it still existed.
  out.tech = Array.isArray(data.tech) ? [...new Set(data.tech.filter((k) => TECH[k]))] : [];
  const study = data.research && typeof data.research === 'object' ? data.research : null;
  out.research = study && TECH[study.key] && Number.isFinite(study.months)
    ? { key: study.key, months: Math.max(1, Math.round(study.months)) }
    : null;
  for (const b of out.buildings) {
    b.rot = Number.isFinite(b.rot) ? (Math.round(b.rot) & 3) : 0;
    if (b.type === 'field') {
      b.soil ??= base.soil;
      b.lastCrop ??= null;
      b.fallow ??= false;
      b.rotationBonus ??= 0;
    }
  }
  out.version = SAVE_VERSION;
  return out;
}

const VILLAGE = [
  ['hut', 8, 16], ['hut', 13, 16], ['hut', 8, 22], ['hut', 19, 17], ['hut', 14, 30],
  ['field', 2, 27, 'maize'], ['field', 3, 35, 'maize'], ['field', 22, 9, 'groundnuts'],
  ['crib', 19, 28], ['well', 17, 27], ['stalls', 30, 23],
];

const TRADING_CENTRE = [
  ['hut', 7, 15], ['hut', 12, 15], ['hut', 17, 16], ['hut', 8, 22], ['hut', 14, 19],
  ['hut', 19, 11], ['hut', 25, 12], ['hut', 14, 30], ['hut', 9, 27], ['hut', 30, 13],
  ['brickhouse', 20, 20], ['brickhouse', 41, 18], ['brickhouse', 36, 9], ['brickhouse', 13, 24],
  ['brickhouse', 32, 38], ['brickhouse', 45, 40], ['hut', 50, 37], ['hut', 25, 40], ['hut', 46, 22], ['hut', 20, 40],
  ['field', 2, 27, 'maize'], ['field', 3, 35, 'maize'], ['field', 13, 8, 'maize'], ['field', 22, 4, 'maize'],
  ['field', 29, 4, 'tobacco'], ['field', 49, 30, 'tobacco'], ['field', 11, 35, 'groundnuts'],
  ['field', 49, 23, 'maize'],
  ['crib', 19, 28], ['crib', 23, 29], ['borehole', 22, 37], ['borehole', 15, 27], ['borehole', 36, 31], ['latrine', 11, 19], ['latrine', 49, 35],
  ['golosale', 26, 18], ['tailor', 30, 18], ['bikeshop', 34, 18], ['depot', 38, 19],
  ['stalls', 29, 23], ['chigayo', 28, 34], ['kiln', 40, 14], ['clinic', 36, 14],
  ['school', 39, 30], ['woodlot', 45, 34], ['kraal', 15, 2],
];

export function createGame(scenario = 'centre', seed = 265, opts = {}) {
  const state = baseState(seed);
  const relaxed = Boolean(opts?.relaxed);
  state.relaxed = relaxed;
  const villageStart = scenario === 'village' || scenario === 'drought'
    || scenario === 'floodplain' || scenario === 'campaign';
  const layout = villageStart ? VILLAGE : TRADING_CENTRE;
  for (const [type, x, z, crop] of layout) addBuilding(state, type, x, z, crop ? { crop } : {});
  if (!villageStart) {
    Object.assign(state, {
      tier: 2, year: 4, pop: 1420, popDelta: 42, money: 2840000, bricks: 9000, fertiliser: 48,
      vouchers: 30, fuel: 40, soil: 68, forest: 61, transport: 2,
    });
    Object.assign(state.stock, { maize: 12400, tobacco: 1800, groundnuts: 900, chambo: 150 });
    Object.assign(state.herd, { cattle: 18, goats: 40, chickens: 90 });
    addBuilding(state, 'hall', 45, 29, { progress: 0.45 });
  }
  if (scenario === 'drought') {
    Object.assign(state, { difficulty: 'drought', droughtRisk: 0.7, floodRisk: 0.05, money: 1200000 });
    Object.assign(state.stock, { maize: 1800 });
  }
  if (scenario === 'floodplain') {
    Object.assign(state, { difficulty: 'floodplain', droughtRisk: 0.05, floodRisk: 0.7 });
  }
  for (const f of state.buildings) {
    if (f.type === 'field') Object.assign(f, { planted: true, growth: 0.35, care: 1, months: 1, offSeason: false, soil: Math.round(state.soil) });
  }
  refresh(state);
  syncFamilies(state);
  if (villageStart) {
    const intro = {
      village: 'Welcome, Mfumu. Start with clean water and enough food',
      drought: 'Drought Years: the rains are unreliable. Plant hardy crops and guard the granaries',
      floodplain: 'River Floodplain: heavy rains will test your roads, bridges and grain stores',
      campaign: 'The Great Boma Campaign: three acts from a village to a heritage boma',
    }[scenario];
    log(state, intro, scenario === 'village' ? 'info' : 'warn', 'star');
    log(state, 'Build a Livestock Kraal to keep and breed your animals', 'quiet', 'farm');
  }
  if (scenario === 'campaign') {
    state.campaign = 0;
    state.difficulty = 'campaign';
    state.money = 2500000;
    log(state, `${CAMPAIGN_STAGES[0].title}: ${CAMPAIGN_STAGES[0].desc}`, 'good', 'star');
  } else if (!villageStart) {
    log(state, 'Tobacco bales in storage — auction opens in April', 'good', 'farm');
    log(state, 'Maize Mill fuel low', 'warn', 'fire');
    log(state, 'Rainy season has arrived', 'info', 'rain');
  }
  // Relaxed is a gentler way to pass the time, not a different economy: fewer
  // hazards and a fuller granary give new players room to learn at their pace.
  if (relaxed) {
    state.droughtRisk *= 0.45;
    state.floodRisk *= 0.45;
    state.stock.maize += 3000;
  }
  return state;
}

// Rebuilds a playable state from whatever came out of the save slot. Saves are
// plain JSON in localStorage, so a truncated, hand-edited or future-version
// snapshot must not be able to wedge the simulation with NaN or ghost buildings.
const SCALARS = ['pop', 'popDelta', 'money', 'debt', 'bricks', 'fertiliser', 'vouchers', 'fuel',
  'soil', 'forest', 'hunger', 'ganyu', 'drive', 'transport', 'plough', 'energy', 'tier', 'year',
  'month', 'harvested', 'lastIncome', 'lastUpkeep', 'nextId', 'seed'];
const FLAGS = ['won', 'drought', 'armyworm', 'irrigation', 'microfinance', 'paved', 'millDry', 'relaxed'];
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
  // Only studies this build still knows survive the load. An unknown key used
  // to be completed blindly in the month tick, which threw while logging and
  // (before the frame guard) froze the whole game.
  out.tech = Array.isArray(data.tech) ? [...new Set(data.tech.filter((k) => TECH[k]))] : [];
  const study = data.research && typeof data.research === 'object' ? data.research : null;
  out.research = study && TECH[study.key] && Number.isFinite(study.months)
    ? { key: study.key, months: Math.max(1, Math.round(study.months)) }
    : null;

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
