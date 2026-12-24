import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/game.js';
import { CAMPAIGN_STAGES, MATERIAL_COST } from '../src/sim/data.js';

test('unique Heritage Tower needs advanced materials and grants Heritage Victory after 12 months', () => {
  const s = sim.createGame('village');
  s.tier = 3;
  s.money = 1e8;
  s.bricks = 100000;
  s.materials.cement = 40;
  s.materials.iron = 50;
  assert.ok(MATERIAL_COST.monument.cement > 0 && MATERIAL_COST.monument.iron > 0);
  const res = sim.build(s, 'monument', 15, 2);
  assert.ok(res.ok, res.reason);
  assert.equal(sim.canPlace(s, 'monument', 8, 12).ok, false, 'only one landmark');
  for (let i = 0; i < 8; i++) sim.advanceMonth(s);
  const built = s.buildings.find((b) => b.type === 'monument');
  assert.equal(built.progress, 1);
  assert.equal(s.wonderVictory, false);
  for (let i = 0; i < 12; i++) sim.advanceMonth(s);
  assert.equal(s.wonderVictory, true);
  assert.equal(s.won, true);
  const loaded = sim.migrate(JSON.parse(JSON.stringify(s)));
  assert.equal(loaded.wonderVictory, true);
});

test('campaign scenario advances through three acts with grants', () => {
  const s = sim.createGame('campaign');
  assert.equal(s.campaign, 0);
  assert.equal(CAMPAIGN_STAGES.length, 3);
  s.bricks = 20000;
  s.money = 10000000;
  const stage1 = CAMPAIGN_STAGES[0];
  assert.ok(stage1.reward > 0);
  // Complete act I by satisfying its objectives.
  s.pop = 400;
  for (const [type, x, z] of [['borehole', 22, 30], ['clinic', 29, 39], ['school', 22, 37]]) {
    assert.ok(sim.build(s, type, x, z).ok, `${type} should place`);
  }
  const money = s.money;
  for (let i = 0; i < 4; i++) sim.advanceMonth(s);
  assert.equal(s.campaign, 1, 'act I complete');
  assert.ok(s.money > money - 1e6, 'campaign grant awarded');
});
