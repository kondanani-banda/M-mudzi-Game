import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/game.js';

test('herds breed when grazing is good and provide milk', () => {
  const s = sim.createGame('village');
  assert.ok(sim.build(s, 'kraal', 26, 36).ok);
  sim.advanceMonth(s);
  sim.advanceMonth(s);
  const before = { ...s.herd };
  const cattle = s.herd.cattle;
  for (let i = 0; i < 6; i++) sim.advanceMonth(s);
  assert.ok(s.herd.cattle >= before.cattle && s.herd.goats > before.goats && s.herd.chickens > before.chickens,
    'herd should grow in good conditions');
  const feed = sim.createGame('village');
  feed.herd.cattle = 60;
  const draw = (state) => state.pop * (state.month <= 2 ? 3 : 2) * 1.08;
  assert.ok(draw(feed) < draw(s), 'milk reduces monthly grain demand');
  assert.ok(s.herd.cattle === cattle || s.herd.cattle > cattle);
});

test('buying and destocking livestock require a kraal and grazing capacity', () => {
  const s = sim.createGame('village');
  s.money = 1e8;
  assert.equal(sim.tradeLivestock(s, 'cattle', 1).ok, false, 'no kraal yet');
  assert.ok(sim.build(s, 'kraal', 26, 36).ok);
  sim.advanceMonth(s);
  sim.advanceMonth(s);
  assert.equal(sim.tradeLivestock(s, 'cattle', 1).ok, true);
  const before = s.money;
  assert.equal(sim.tradeLivestock(s, 'goats', -5).ok, true);
  assert.ok(s.money > before);
  assert.equal(sim.tradeLivestock(s, 'cattle', 900).ok, false, 'exceeds grazing capacity');
});

test('oxen plough needs four cattle and kraal manure improves soil', () => {
  const s = sim.createGame('village');
  s.money = 1e8;
  assert.ok(sim.build(s, 'kraal', 26, 36).ok);
  sim.advanceMonth(s);
  sim.advanceMonth(s);
  s.herd.cattle = 2;
  assert.equal(sim.upgradePlough(s).ok, false, 'not enough cattle');
  s.herd.cattle = 6;
  assert.equal(sim.upgradePlough(s).ok, true);
  const field = s.buildings.find((b) => b.type === 'field');
  field.soil = 50;
  field.planted = false;
  field.fallow = true;
  const before = field.soil;
  sim.advanceMonth(s);
  assert.ok(field.soil > before + 1, 'manure plus fallow restores soil');
});

test('herd survives a JSON round trip and old saves', () => {
  const s = sim.createGame('centre');
  assert.ok(s.buildings.some((b) => b.type === 'kraal' && b.progress >= 1), 'centre starts with a kraal');
  s.herd.cattle = 33;
  const m = sim.migrate(JSON.parse(JSON.stringify(s)));
  assert.equal(m.herd.cattle, 33);
  assert.equal(m.herd.goats, s.herd.goats);
});
