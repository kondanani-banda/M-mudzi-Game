import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/game.js';
import { BUILDINGS, MONTHS } from '../src/sim/data.js';

const snapshot = (s) => JSON.stringify({ money: s.money, debt: s.debt, stock: s.stock, fuel: s.fuel, fertiliser: s.fertiliser, vouchers: s.vouchers, ganyu: s.ganyu });

test('quantities that are not positive numbers are refused', () => {
  const s = sim.createGame('village');
  const before = snapshot(s);
  for (const bad of [-1000, 0, NaN, Infinity, -Infinity, undefined, null, 'many']) {
    assert.equal(sim.buyMaize(s, bad).ok, false, `buyMaize(${bad})`);
    assert.equal(sim.buyFuel(s, bad).ok, false, `buyFuel(${bad})`);
    assert.equal(sim.buyFertiliser(s, bad, false).ok, false, `buyFertiliser(${bad})`);
    assert.equal(sim.takeLoan(s, bad).ok, false, `takeLoan(${bad})`);
    assert.equal(sim.repayLoan(s, bad).ok, false, `repayLoan(${bad})`);
  }
  assert.equal(sim.sell(s, 'maize', -500).ok, false);
  assert.equal(sim.sell(s, 'maize', NaN).ok, false);
  assert.equal(sim.sell(s, 'not-a-good', 10).ok, false);
  assert.equal(sim.setGanyu(s, 0).ok, false);
  assert.equal(snapshot(s), before, 'refused actions must not touch the state');
});

test('unknown building types are refused instead of thrown', () => {
  const s = sim.createGame('village');
  assert.equal(sim.canPlace(s, 'castle', 30, 36).ok, false);
  assert.equal(sim.affordability(s, 'castle').ok, false);
  assert.doesNotThrow(() => sim.build(s, 'castle', 30, 36));
  assert.equal(sim.build(s, 'castle', 30, 36).ok, false);
});

test('a stock of nothing sells for nothing', () => {
  const s = sim.createGame('village');
  const money = s.money;
  assert.equal(sim.sell(s, 'tobacco', 500).ok, false);
  assert.equal(s.money, money);
});

test('the mill reports running dry once, not every month', () => {
  const s = sim.createGame('centre');
  s.fuel = 0;
  s.power = false;
  for (let i = 0; i < 6; i++) sim.advanceMonth(s);
  const warnings = s.log.filter((e) => /run out of diesel/.test(e.text));
  assert.equal(warnings.length, 1, `logged ${warnings.length} times`);
  s.fuel = 120;
  sim.advanceMonth(s);
  assert.equal(s.millDry, false);
});

test('flooding does not claim that zero grain spoiled', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const s = sim.createGame('village', seed);
    for (let i = 0; i < 36; i++) {
      s.stock.maize = 0;
      sim.advanceMonth(s);
      for (const e of s.log) assert.ok(!/flooding.*0 kg/.test(e.text), e.text);
    }
  }
});

test('saves from another version are refused', () => {
  const s = sim.createGame('centre');
  assert.equal(sim.loadGame(null), null);
  assert.equal(sim.loadGame({ ...JSON.parse(JSON.stringify(s)), version: 99 }), null);
});

test('a partial save is repaired into a playable state', () => {
  const s = sim.createGame('centre');
  const saved = JSON.parse(JSON.stringify(s));
  delete saved.prices;
  delete saved.stock.tobacco;
  delete saved.soil;
  saved.month = 42;
  saved.tier = 9;
  saved.transport = 17;
  saved.pop = -5;
  // A building the code no longer knows about, plus a malformed one.
  saved.buildings.push({ id: 5000, type: 'spaceport', x: 4, z: 4, progress: 1 });
  saved.buildings.push({ id: 5001, type: 'hut', x: NaN, z: 4, progress: 1 });
  const loaded = sim.loadGame(saved);
  assert.ok(loaded);
  assert.equal(loaded.month, 11);
  assert.equal(loaded.tier, 3);
  assert.equal(loaded.transport, 4);
  assert.equal(loaded.pop, 20);
  assert.equal(loaded.soil, 74);
  assert.deepEqual(Object.keys(loaded.prices).sort(), Object.keys(s.prices).sort());
  assert.equal(loaded.stock.tobacco, 0);
  assert.ok(loaded.buildings.every((b) => BUILDINGS[b.type]), 'unknown buildings are dropped');
  assert.ok(loaded.buildings.every((b) => Number.isFinite(b.x) && Number.isFinite(b.z)));
  for (let i = 0; i < 24; i++) sim.advanceMonth(loaded);
  for (const key of ['pop', 'money', 'debt', 'soil', 'forest', 'health', 'water', 'happiness']) {
    assert.ok(Number.isFinite(loaded[key]), `${key} stayed finite`);
  }
  assert.ok(Object.values(loaded.stock).every((v) => Number.isFinite(v) && v >= 0));
});

test('a load round trip matches the state it was saved from', () => {
  const s = sim.createGame('centre');
  for (let i = 0; i < 7; i++) sim.advanceMonth(s);
  const loaded = sim.loadGame(JSON.parse(JSON.stringify(s)));
  for (let i = 0; i < 18; i++) { sim.advanceMonth(s); sim.advanceMonth(loaded); }
  assert.deepEqual(loaded, s);
});

test('the month log names the month that was just simulated', () => {
  const s = sim.createGame('village');
  sim.advanceMonth(s);
  const last = s.log[0];
  assert.match(last.text, new RegExp(`^${MONTHS[s.month]}:`));
});

test('a save with duplicate ids and a broken chronicle still loads cleanly', () => {
  const s = sim.createGame('village');
  const saved = JSON.parse(JSON.stringify(s));
  saved.buildings.push({ id: saved.buildings[0].id, type: 'crib', x: 30, z: 36, progress: 1 });
  saved.log = [{ text: 'No month recorded' }, { text: 'Fine', month: 3, year: 2, level: 'good', icon: 'farm' }, null];
  const loaded = sim.loadGame(saved);
  const ids = loaded.buildings.map((b) => b.id);
  assert.equal(new Set(ids).size, ids.length, 'building ids are unique');
  assert.ok(loaded.log.every((e) => Number.isInteger(e.month) && e.month >= 0 && e.month <= 11));
  assert.ok(loaded.log.every((e) => typeof e.text === 'string'));
  assert.ok(loaded.buildings.every((b) => b.id < loaded.nextId), 'nextId is past every id');
});

test('a save carrying a study this build no longer has loads and keeps running', () => {
  // Renaming or removing a study used to leave the old key in the save. The
  // month tick then dereferenced a study that no longer existed, threw inside
  // the animation loop, and froze the game for good.
  const s = sim.createGame('village');
  const saved = JSON.parse(JSON.stringify(s));
  saved.tech = ['thatch_craft', 'a_study_from_the_future'];
  saved.research = { key: 'a_study_from_the_future', months: 1 };
  const loaded = sim.loadGame(saved);
  assert.deepEqual(loaded.tech, ['thatch_craft'], 'unknown studies are dropped');
  assert.equal(loaded.research, null, 'an unknown study in progress is dropped');
  for (let i = 0; i < 6; i++) assert.doesNotThrow(() => sim.advanceMonth(loaded));
  // And one injected behind the loader's back cannot crash the tick either.
  loaded.research = { key: 'still_not_a_study', months: 1 };
  assert.doesNotThrow(() => sim.advanceMonth(loaded));
  assert.equal(loaded.research, null);
});

test('studying alongside a study that is already unknown still reports sensibly', () => {
  const s = sim.createGame('village');
  s.money = 1e7;
  s.tier = 3;
  s.research = { key: 'vanished_study', months: 2 };
  const status = sim.techStatus(s, 'brick_tech');
  assert.equal(status.ok, false);
  assert.match(status.reason, /Already researching/);
});
