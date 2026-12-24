import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/game.js';
import { MATERIAL_BUILDINGS, MATERIAL_COST } from '../src/sim/data.js';

test('materials chain: poles -> bricks -> cement -> iron sheets', () => {
  const s = sim.createGame('village');
  s.tier = 2;
  s.money = 1e8;
  s.bricks = 5000;
  const before = { ...s.materials };
  assert.ok(sim.build(s, 'borehole', 8, 12).ok, 'a borehole needs poles');
  assert.ok(s.materials.poles < before.poles);
  assert.ok(sim.build(s, 'cementworks', 22, 30).ok, 'cement works needs bricks');
  for (let i = 0; i < 2; i++) sim.advanceMonth(s);
  const cementBefore = s.materials.cement;
  for (let i = 0; i < 3; i++) sim.advanceMonth(s);
  assert.ok(s.materials.cement > cementBefore, 'cement works produces cement');
  assert.ok(sim.build(s, 'workshop', 27, 34).ok, 'workshop needs cement, not iron');
  const ironBefore = s.materials.iron;
  for (let i = 0; i < 4; i++) sim.advanceMonth(s);
  assert.ok(s.materials.iron > ironBefore, 'workshop produces iron sheets');
  assert.ok(MATERIAL_BUILDINGS.workshop.makes.iron > 0);
  assert.ok(MATERIAL_COST.factory.iron > 0);
});

test('construction gang: labour shortage slows sites and cancelling refunds materials', () => {
  const s = sim.createGame('village');
  s.money = 1e8;
  s.bricks = 5000;
  const poles = s.materials.poles;
  const res = sim.build(s, 'borehole', 22, 30);
  assert.ok(res.ok);
  assert.equal(s.materials.poles, poles - MATERIAL_COST.borehole.poles);
  const p1 = res.building.progress;
  s.pop = 60; // severe labour shortage
  sim.advanceMonth(s);
  const slow = res.building.progress - p1;
  s.pop = 800; // plenty of idle hands
  sim.advanceMonth(s);
  const fast = res.building.progress - (p1 + slow);
  assert.ok(fast > slow, `gang speed ${fast} should exceed ${slow}`);
  sim.demolish(s, res.building.id);
  assert.equal(s.materials.poles, poles, 'cancelling returns poles');
});
