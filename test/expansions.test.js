import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/game.js';
import { BIOMES, getMapLayout, isAcrossRiver } from '../src/sim/map.js';
import {
  TRADE_ROUTES, BUILDINGS, COVERAGE, DAILY_TASKS, CARAVAN_DEALS, SEASON_FESTIVALS,
  ORCHARD_TREES, HOMESTEAD_PETS, SHOW_CATEGORIES, GIFT_BASKETS,
} from '../src/sim/data.js';
import { createModel } from '../src/render/models.js';
import { Sound } from '../src/render/audio.js';
import { findPath } from '../src/render/agents.js';
import { HUD } from '../src/ui/hud.js';

function fakeDOM() {
  const store = new Map();
  const el = (sel) => {
    if (!store.has(sel)) store.set(sel, {
      _html: '', hidden: false, offsetHeight: 36, title: '', value: '',
      style: { setProperty() {}, width: '' },
      classList: { toggle() {}, add() {}, remove() {} },
      addEventListener() {}, click() {}, blur() {},
      querySelectorAll() { return []; },
      get innerHTML() { return this._html; },
      set innerHTML(v) { this._html = v; },
    });
    return store.get(sel);
  };
  return {
    root: {
      _html: '',
      addEventListener() {},
      querySelector: el,
      querySelectorAll() { return []; },
      get innerHTML() { return this._html; },
      set innerHTML(v) { this._html = v; },
    },
    store,
  };
}

const clean = (html) => !/(undefined|NaN)/.test(html);

test('biomes, seeded river layouts and across-river pathfinding', () => {
  for (const key of Object.keys(BIOMES)) {
    const layout = getMapLayout(key, 42);
    assert.equal(layout.biome, key);
    assert.ok(layout.river.length > 0);
    assert.ok(layout.roads.length > 0);
    const p = findPath(new Set(), [28, 22], [31, 22], new Set(), key, 42);
    assert.ok(Array.isArray(p) && p.length >= 2, `findPath works in biome ${key}`);
  }
  const s = sim.createGame('village', 101, { biome: 'delta', mapSeed: 7 });
  assert.equal(s.biome, 'delta');
  assert.equal(s.mapSeed, 7);
  assert.equal(typeof isAcrossRiver('valley', 50, 10, 0), 'boolean');
});

test('district trade routes unlock monthly fees and boost crop sale prices', () => {
  const s = sim.createGame('centre', 202);
  s.money = 1000000;
  const basePrice = sim.salePrice(s, 'maize');
  const res = sim.openTradeRoute(s, 'lilongwe');
  assert.equal(res.ok, true);
  assert.ok(s.tradeRoutes.includes('lilongwe'));
  assert.ok(sim.salePrice(s, 'maize') > basePrice);
  const dup = sim.openTradeRoute(s, 'lilongwe');
  assert.equal(dup.ok, false);
});

test('interactive village petitions resolve cleanly and apply choices', () => {
  const s = sim.createGame('village', 303);
  s.money = 500000;
  s.pendingPetition = sim.PETITION_EVENTS[0].id;
  const res = sim.resolvePetition(s, 0);
  assert.equal(res.ok, true);
  assert.equal(s.pendingPetition, null);
  assert.ok(res.summary && res.summary.length > 0);
});

test('auto-steward and one-click fix handle urgent village tasks', () => {
  const s = sim.createGame('village', 404, { autoSteward: true });
  s.armyworm = true;
  s.money = 200000;
  const r1 = sim.stewardAssist(s);
  assert.equal(r1.ok, true);
  assert.equal(s.armyworm, false);

  s.buildings.push({ id: 999, type: 'borehole', x: 20, z: 20, progress: 1, broken: true, staff: 1 });
  const actionsTaken = sim.runSteward(s);
  assert.equal(typeof actionsTaken, 'number');
  assert.ok(actionsTaken >= 1);
  assert.equal(s.buildings.find((b) => b.id === 999).broken, false);
});

test('live football match requires pitch/plaza and boosts happiness', () => {
  const s = sim.createGame('centre', 505);
  s.money = 200000;
  if (!s.buildings.some((b) => b.type === 'pitch')) {
    s.buildings.push({ id: 901, type: 'pitch', x: 18, z: 18, progress: 1 });
  }
  const before = s.happiness;
  const res = sim.holdFootballMatch(s);
  assert.equal(res.ok, true);
  assert.ok(s.matchActive > 0);
  assert.ok(s.happiness >= before);
});

test('HUD petition modal, family roster, cloud saves menu and auth pill render cleanly', () => {
  if (!globalThis.document) {
    globalThis.document = { documentElement: { style: { setProperty() {} } }, activeElement: null };
  }
  const { root, store } = fakeDOM();
  const hud = new HUD(root, { action() {}, unlock() {} });
  const s = sim.createGame('centre', 606);
  s.pendingPetition = sim.PETITION_EVENTS[0].id;

  hud.setUser({ displayName: 'Amina Phiri', email: 'amina@example.com' });
  assert.ok(store.get('#auth-btn').innerHTML.includes('Amina'));

  hud.showPetition(s);
  assert.ok(clean(store.get('#modal').innerHTML), 'petition modal clean');
  assert.ok(store.get('#modal').innerHTML.includes('Village Petition'));

  const fam = s.families[0];
  hud.showFamily(s, fam.surname, [
    { name: `Chisomo ${fam.surname}`, age: 29, job: 'Farmer', activity: 'Tending crops', gear: 'Hoe & sun hat', shift: 'day', family: fam },
  ]);
  assert.ok(clean(store.get('#modal').innerHTML), 'family roster modal clean');
  assert.ok(store.get('#modal').innerHTML.includes('Follow'));

  hud.showMenu(true, true, ['Year 1, 200 people, Tier 1', 'Empty', 'Empty'], {
    simple: true,
    pace: 'relaxed',
    theme: 'dark',
    biome: 'highlands',
    mapSeed: 12,
    autoSteward: true,
    user: { displayName: 'Amina Phiri', email: 'amina@example.com' },
    cloudSaves: [{ summary: 'Year 3, 450 people, Tier 2', updatedAt: new Date().toISOString() }, null, null],
    cloudBusy: false,
  });
  assert.ok(clean(store.get('#modal').innerHTML), 'cloud menu modal clean');
  assert.ok(store.get('#modal').innerHTML.includes('Cloud 1'));
});

test('monthProgress persists cleanly through saves and resets on month advance', () => {
  const s = sim.createGame('village', 707);
  s.monthProgress = 0.5;
  const loaded = sim.loadGame(JSON.parse(JSON.stringify(s)));
  assert.equal(loaded.monthProgress, 0.5);
  const migrated = sim.migrate(JSON.parse(JSON.stringify(s)));
  assert.equal(migrated.monthProgress, 0.5);
  sim.advanceMonth(loaded);
  assert.equal(loaded.monthProgress, 0);
});

test('daily chief task and travelling caravan refresh deterministically and enforce single claim', () => {
  const s = sim.createGame('village', 808);
  s.money = 800000;
  assert.equal(sim.refreshDailyEvents(s, '2026-12-29'), true);
  assert.equal(sim.refreshDailyEvents(s, '2026-12-29'), false);
  assert.ok(DAILY_TASKS.some((t) => t.id === s.dailyTask.id));
  assert.ok(CARAVAN_DEALS.some((d) => d.id === s.caravanDeal.id));

  const taskRes = sim.claimDailyTask(s);
  assert.equal(taskRes.ok, true);
  assert.equal(s.dailyStreak, 1);
  assert.equal(sim.claimDailyTask(s).ok, false);

  const dealRes = sim.buyCaravanDeal(s);
  assert.equal(dealRes.ok, true);
  assert.equal(sim.buyCaravanDeal(s).ok, false);

  assert.equal(sim.refreshDailyEvents(s, '2026-12-30'), true);
  assert.equal(s.dailyTask.claimed, false);
  assert.equal(s.caravanDeal.bought, false);
});

test('seasonal Malawi festivals and district football cup award morale and trophies', () => {
  const s = sim.createGame('centre', 909);
  s.money = 900000;
  const festMonth = Number(Object.keys(SEASON_FESTIVALS)[0]);
  s.month = (festMonth + 1) % 12;
  if (SEASON_FESTIVALS[s.month]) s.month = (festMonth + 2) % 12;
  assert.equal(sim.celebrateFestival(s).ok, false);

  s.month = festMonth;
  const festRes = sim.celebrateFestival(s);
  assert.equal(festRes.ok, true);
  assert.equal(sim.celebrateFestival(s).ok, false);

  if (!s.buildings.some((b) => b.type === 'pitch')) {
    s.buildings.push({ id: 950, type: 'pitch', x: 18, z: 18, progress: 1 });
  }
  const cupRes = sim.playCupMatch(s);
  assert.equal(cupRes.ok, true);
  assert.ok(cupRes.result.rival);
  assert.equal(sim.playCupMatch(s).ok, false);
  if (cupRes.result.won) assert.ok(s.cups >= 1);
});

test('village motto sanitization, life stories, and 4 cozy landmarks with 3D meshes', () => {
  const s = sim.createGame('village', 1010);
  const m = sim.setMotto(s, '   Unity and Harvest   ');
  assert.equal(m.ok, true);
  assert.equal(s.motto, 'Unity and Harvest');
  sim.setMotto(s, '   ');
  assert.equal(s.motto, 'Warm Heart of the Valley');

  for (let i = 0; i < 12; i += 1) {
    s.month = i;
    sim.tickLifeStories(s);
  }
  assert.ok(Array.isArray(s.lifeStories) && s.lifeStories.length >= 1);

  const prevDoc = globalThis.document;
  globalThis.document = {
    documentElement: { style: { setProperty() {} } },
    activeElement: null,
    createElement() {
      return {
        width: 0,
        height: 0,
        getContext() {
          return {
            fillStyle: '', font: '', textAlign: '', textBaseline: '', strokeStyle: '', lineWidth: 1,
            fillRect() {}, fillText() {}, strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, arc() {}, fill() {},
            measureText() { return { width: 80 }; },
            createLinearGradient() { return { addColorStop() {} }; },
          };
        },
      };
    },
  };
  try {
    for (const type of ['arch', 'baobabseat', 'flowerwalk', 'gazebo']) {
      assert.ok(BUILDINGS[type], `building definition exists for ${type}`);
      assert.ok(COVERAGE[type], `coverage definition exists for ${type}`);
      const mesh = createModel({ id: 1, type, x: 10, z: 10, progress: 1, rot: 0 });
      assert.ok(mesh && mesh.children.length > 0, `3D mesh created for ${type}`);
    }
  } finally {
    globalThis.document = prevDoc;
  }
});

test('HUD visiting banner, neighbor showcase, and non-duplicated Next objective hint', () => {
  if (!globalThis.document) {
    globalThis.document = { documentElement: { style: { setProperty() {} } }, activeElement: null };
  }
  const { root, store } = fakeDOM();
  const hud = new HUD(root, { action() {}, unlock() {} });
  const s = sim.createGame('village', 1111);
  sim.refreshDailyEvents(s, '2026-12-29');

  hud.update(s, {
    speed: 1, mapMode: 'map', lens: null, selection: null, placing: null, removing: null,
    tip: '', monthProgress: 0, tradeOrder: null,
    visiting: { ownerId: 'n1', name: 'Lilongwe Grove', creatorName: 'Chisomo', motto: 'Peace by the river' },
  });
  const obj = store.get('#objective').innerHTML;
  assert.ok(!obj.includes('Next: Next milestone:'), 'no duplicate Next milestone prefix');
  assert.equal(store.get('#visiting-banner').hidden, false);
  assert.ok(store.get('#visiting-banner').innerHTML.includes('Lilongwe Grove'));
  assert.ok(store.get('#visiting-banner').innerHTML.includes('Return home'));

  hud.showMenu(true, true, ['Year 1', 'Empty', 'Empty'], {
    simple: true,
    pace: 'relaxed',
    theme: 'dark',
    motto: 'Warm Heart of the Valley',
    user: { uid: 'u1', displayName: 'Amina' },
    cloudSaves: [null, null, null],
    publicVillages: [{ ownerId: 'n1', name: 'Lilongwe Grove', creatorName: 'Chisomo', pop: 320, tier: 2, year: 3, motto: 'Peace' }],
    visiting: null,
  });
  assert.ok(clean(store.get('#modal').innerHTML));
  assert.ok(store.get('#modal').innerHTML.includes('Lilongwe Grove'));
});

test('homestead orchard, companion pets, pier building, and 3D models work cleanly', () => {
  assert.ok(BUILDINGS.homestead && BUILDINGS.homestead.unique);
  assert.ok(BUILDINGS.pier && BUILDINGS.pier.nearWater);
  assert.ok(COVERAGE.homestead && COVERAGE.pier);

  const s = sim.createGame('centre', 1212);
  s.money = 2000000;
  s.buildings.push({ id: 960, type: 'homestead', x: 10, z: 6, progress: 1, rot: 0 });
  s.buildings.push({ id: 961, type: 'pier', x: 54, z: 10, progress: 1, rot: 0 });
  sim.refresh(s);

  const kinds = Object.keys(ORCHARD_TREES);
  for (let i = 0; i < 6; i += 1) {
    const res = sim.plantOrchardTree(s, kinds[i % kinds.length]);
    assert.equal(res.ok, true);
  }
  assert.equal(s.orchard.length, 6);
  assert.equal(sim.plantOrchardTree(s, kinds[0]).ok, false, 'caps orchard at 6 trees');

  for (const pet of Object.keys(HOMESTEAD_PETS)) {
    const res = sim.adoptPet(s, pet);
    assert.equal(res.ok, true);
  }
  assert.equal(s.pets.length, Object.keys(HOMESTEAD_PETS).length);
  assert.equal(sim.adoptPet(s, 'dog').ok, false, 'prevents duplicate pet adoption');

  const prevDoc = globalThis.document;
  globalThis.document = {
    documentElement: { style: { setProperty() {} } },
    activeElement: null,
    createElement() {
      return {
        width: 0,
        height: 0,
        getContext() {
          return {
            fillStyle: '', font: '', textAlign: '', textBaseline: '', strokeStyle: '', lineWidth: 1,
            fillRect() {}, fillText() {}, strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, arc() {}, fill() {},
            measureText() { return { width: 80 }; },
            createLinearGradient() { return { addColorStop() {} }; },
          };
        },
      };
    },
  };
  try {
    const homesteadMesh = createModel({ id: 960, type: 'homestead', x: 10, z: 6, progress: 1, rot: 0 }, s);
    const pierMesh = createModel({ id: 961, type: 'pier', x: 54, z: 10, progress: 1, rot: 0 }, s);
    const stallMesh = createModel({ id: 962, type: 'stalls', x: 30, z: 23, progress: 1, rot: 0 }, s);
    const plazaMesh = createModel({ id: 963, type: 'plaza', x: 24, z: 24, progress: 1, rot: 0 }, s);
    assert.ok(homesteadMesh.children.length > 0);
    assert.ok(pierMesh.children.length > 0);
    assert.ok(stallMesh.children.length > 0);
    assert.ok(plazaMesh.children.length > 0);
  } finally {
    globalThis.document = prevDoc;
  }
});

test('villager favors, annual harvest show, gazette, neighbor gift collection, and save roundtrip', () => {
  const s = sim.createGame('village', 1313);
  s.money = 500000;
  const fav = sim.favorForVillager('Fisher');
  assert.ok(fav && fav.id);

  for (let i = 0; i < 3; i += 1) {
    const r = sim.completeVillagerFavor(s, fav.id, 'Chimwemwe');
    assert.equal(r.ok, true);
  }
  assert.equal(s.favorsDone, 3);
  assert.equal(sim.completeVillagerFavor(s, fav.id, 'Chimwemwe').ok, false, 'caps favors at 3/month');

  const showCats = Object.keys(SHOW_CATEGORIES);
  const showRes = sim.enterHarvestShow(s, showCats[0]);
  assert.equal(showRes.ok, true);
  assert.equal(s.lastShowYear, s.year);
  assert.equal(sim.enterHarvestShow(s, showCats[1] || showCats[0]).ok, false, 'once per year');

  sim.recordGazette(s, 'Extra Edition: Bumper Groundnuts', 'Farmers celebrate at market square.', 'harvest');
  const issues = sim.getGazetteIssues(s);
  assert.ok(issues.some((i) => i.headline.includes('Extra Edition')));

  for (const kind of Object.keys(GIFT_BASKETS)) {
    const gift = { id: `gift-${kind}`, fromName: 'Chisomo', kind, message: 'Moni!' };
    const r = sim.receiveNeighborGift(s, gift);
    assert.equal(r.ok, true);
    assert.equal(sim.receiveNeighborGift(s, gift).ok, false, 'rejects duplicate gift claim');
  }

  s.buildings.push({ id: 970, type: 'homestead', x: 10, z: 6, progress: 1, rot: 0 });
  sim.plantOrchardTree(s, 'mango');
  sim.adoptPet(s, 'dog');
  const loaded = sim.loadGame(JSON.parse(JSON.stringify(s)));
  assert.equal(loaded.orchard.length, 1);
  assert.deepEqual(loaded.pets, ['dog']);
  assert.equal(loaded.favorsDone, 3);
  assert.equal(loaded.claimedGiftIds.length, Object.keys(GIFT_BASKETS).length);
  assert.ok(loaded.gazette.length >= 2);
});

test('audio radio cycling and cozy UI templates (gazette, gift modal, supply chain, villager favor)', () => {
  const sound = new Sound();
  assert.equal(sound.radioMode, 'off');
  assert.equal(sound.cycleRadio(), 'mbira');
  assert.equal(sound.cycleRadio(), 'guitar');
  assert.equal(sound.cycleRadio(), 'rain_roof');
  assert.equal(sound.cycleRadio(), 'off');

  if (!globalThis.document) {
    globalThis.document = { documentElement: { style: { setProperty() {} } }, activeElement: null };
  }
  const { root, store } = fakeDOM();
  const hud = new HUD(root, { action() {}, unlock() {} });
  const s = sim.createGame('centre', 1414);

  hud.showGazette(s);
  assert.ok(clean(store.get('#modal').innerHTML));
  assert.ok(store.get('#modal').innerHTML.includes('M’mudzi Times'));

  hud.showGiftModal(
    { ownerId: 'owner-2', name: 'Zomba Ridge', creatorName: 'Thandiwe' },
    [{ id: 'g1', fromName: 'Kondwani', kind: 'maize', message: 'Zikomo!' }],
  );
  assert.ok(clean(store.get('#modal').innerHTML));
  assert.ok(store.get('#modal').innerHTML.includes('Send Welcome Basket'));
  assert.ok(store.get('#modal').innerHTML.includes('Kondwani'));

  hud.open = 'materials';
  hud.update(s, {
    speed: 1, mapMode: 'map', lens: null, selection: null, placing: null, removing: null,
    tip: '', monthProgress: 0, tradeOrder: null,
  });
  assert.ok(clean(store.get('#panel').innerHTML));
  assert.ok(store.get('#panel').innerHTML.includes('chain-flow'));

  hud.open = null;
  hud.update(s, {
    speed: 1, mapMode: 'map', lens: null,
    selection: { villager: { name: 'Thokozani Moyo', age: 31, job: 'Nurse', activity: 'Clinic rounds', traits: ['Warm'], family: s.families[0] } },
    placing: null, removing: null, tip: '', monthProgress: 0, tradeOrder: null,
  });
  assert.ok(clean(store.get('#inspect').innerHTML));
  assert.ok(store.get('#inspect').innerHTML.includes('favor-card'));
});


