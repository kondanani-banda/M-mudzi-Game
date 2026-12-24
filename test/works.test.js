import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/game.js';
import { BUILDINGS } from '../src/sim/data.js';

test('upgrading replaces a building in place with salvage discount', () => {
  const s = sim.createGame('village');
  const hut = s.buildings.find((b) => b.type === 'hut');
  const before = { x: hut.x, z: hut.z, id: hut.id };
  s.money = 1e8;
  s.bricks = 1e6;
  s.tier = 2;
  const cost = sim.upgradeCost(s, hut);
  assert.equal(cost.to, 'brickhouse');
  assert.equal(cost.cost, BUILDINGS.brickhouse.cost - Math.round(BUILDINGS.hut.cost * 0.35));
  s.materials.bricks = 200;
  const res = sim.upgradeBuilding(s, hut.id);
  assert.ok(res.ok, res.reason);
  assert.equal(hut.type, 'brickhouse');
  assert.equal(hut.progress, 0);
  assert.equal(hut.x, before.x);
  assert.equal(hut.z, before.z);
  assert.equal(hut.id, before.id);
  assert.equal(s.money, 1e8 - cost.cost);
  assert.equal(s.bricks, 1e6 - cost.bricks);
});

test('upgrades respect tier and construction progress', () => {
  const s = sim.createGame('village');
  const well = s.buildings.find((b) => b.type === 'well');
  s.money = 1e8;
  assert.equal(sim.upgradeBuilding(s, well.id).ok, true);
  assert.equal(sim.upgradeBuilding(s, well.id).ok, false, 'still under construction');
  assert.equal(sim.upgradeCost(s, well).tier, 2);
  assert.equal(sim.upgradeBuilding(s, well.id).ok, false, 'tier 2 locked');
});

test('demolish recovers money and bricks, and bulk orders work', () => {
  const s = sim.createGame('centre');
  const brick = s.buildings.find((b) => b.type === 'brickhouse' && b.progress >= 1);
  const beforeMoney = s.money;
  const beforeBricks = s.bricks;
  const res = sim.demolish(s, brick.id);
  assert.equal(res.refund, Math.round(BUILDINGS.brickhouse.cost * 0.4));
  assert.equal(s.bricks, beforeBricks + BUILDINGS.brickhouse.bricks / 2);
  assert.ok(s.money > beforeMoney);

  const pumps = s.buildings.filter((b) => b.type === 'borehole');
  pumps[0].broken = true;
  pumps[1].broken = true;
  assert.equal(sim.repairAll(s).count, 2);
  assert.equal(sim.repairAll(s).ok, false);

  assert.ok(sim.sellAllCash(s).income > 0);
  assert.equal(sim.sellAllCash(s).ok, false);

  assert.ok(sim.fertiliseAll(s, false).count > 0);
  assert.ok(sim.fertiliseAll(s, true).count > 0);
  assert.ok(sim.cancelConstruction(s).count > 0, 'hall is under construction at centre start');
  assert.equal(sim.cancelConstruction(s).ok, false);
});
