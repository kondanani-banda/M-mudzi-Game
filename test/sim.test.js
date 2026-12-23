import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceMonth, build, buyMaize, canPlace, createGame, milestones, sell, takeLoan,
} from '../src/sim/game.js';
import { BUILDINGS, TIERS } from '../src/sim/data.js';

test('scenario layouts have no illegal or overlapping buildings', () => {
  for (const scenario of ['village', 'centre']) {
    const s = createGame(scenario);
    for (const b of s.buildings) {
      const rest = { ...s, buildings: s.buildings.filter((o) => o !== b) };
      const res = canPlace(rest, b.type, b.x, b.z);
      assert.ok(res.ok, `${scenario}: ${b.type} at ${b.x},${b.z}: ${res.reason}`);
    }
  }
});

test('trading centre opens matching the design mock-up', () => {
  const s = createGame('centre');
  assert.equal(s.year, 4);
  assert.equal(s.month, 10);
  assert.equal(s.pop, 1420);
  assert.equal(s.money, 2840000);
  assert.ok(s.water >= 92 && s.water <= 96, `water ${s.water}`);
});

test('building charges money and completes after construction time', () => {
  const s = createGame('village');
  const before = s.money;
  const res = build(s, 'latrine', 30, 36);
  assert.ok(res.ok, res.reason);
  assert.equal(s.money, before - BUILDINGS.latrine.cost);
  assert.equal(res.building.progress, 0);
  advanceMonth(s);
  advanceMonth(s);
  assert.equal(res.building.progress, 1);
});

test('cannot build on roads, water, hills or locked tiers', () => {
  const s = createGame('village');
  assert.equal(canPlace(s, 'latrine', 30, 30).ok, false);
  assert.equal(canPlace(s, 'latrine', 45, 12).ok, false);
  assert.equal(canPlace(s, 'latrine', 3, 2).ok, false);
  assert.equal(build(s, 'hospital', 30, 36).ok, false);
});

test('trading and loans move stock and money', () => {
  const s = createGame('centre');
  const money = s.money;
  assert.ok(sell(s, 'groundnuts', 500).ok);
  assert.equal(s.stock.groundnuts, 400);
  assert.ok(s.money > money);
  assert.equal(sell(s, 'cotton', 10).ok, false);
  assert.ok(takeLoan(s, 500000).ok);
  assert.equal(takeLoan(s, 5000000).ok, false);
  assert.ok(buyMaize(s, 1000).ok);
});

test('ten unattended years stay numerically sane', () => {
  for (const scenario of ['village', 'centre']) {
    const s = createGame(scenario);
    for (let i = 0; i < 120; i++) advanceMonth(s);
    for (const key of ['pop', 'money', 'debt', 'soil', 'forest', 'health', 'water', 'happiness', 'bricks']) {
      assert.ok(Number.isFinite(s[key]) && s[key] >= 0, `${scenario} ${key}=${s[key]}`);
    }
    for (const v of Object.values(s.stock)) assert.ok(Number.isFinite(v) && v >= 0);
  }
});

test('completing every milestone advances the settlement tier', () => {
  const s = createGame('village');
  for (const m of TIERS[0].milestones) {
    if (m.need) s.buildings.push({ id: s.nextId++, type: m.need, x: 0, z: 0, progress: 1 });
  }
  s.pop = 400;
  s.stock.maize = 8000;
  assert.ok(milestones(s).every((m) => m.done));
  advanceMonth(s);
  assert.equal(s.tier, 2);
});

test('state survives a JSON round trip and stays deterministic', () => {
  const a = createGame('centre');
  const b = JSON.parse(JSON.stringify(a));
  for (let i = 0; i < 24; i++) { advanceMonth(a); advanceMonth(b); }
  assert.deepEqual(a, b);
});
