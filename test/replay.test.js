import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/game.js';

test('difficulty scenarios change climate risk without breaking layout', () => {
  const normal = sim.createGame('village');
  const drought = sim.createGame('drought');
  const flood = sim.createGame('floodplain');
  assert.ok(drought.droughtRisk > normal.droughtRisk);
  assert.ok(flood.floodRisk > normal.floodRisk);
  assert.equal(drought.buildings.length, normal.buildings.length);
  assert.equal(flood.buildings.length, normal.buildings.length);
  assert.equal(sim.migrate(JSON.parse(JSON.stringify(drought))).difficulty, 'drought');
});

test('season outlook is set in October and drives the January dry spell', () => {
  const s = sim.createGame('drought', 265);
  for (let i = 0; i < 12; i++) {
    sim.advanceMonth(s);
    if (s.month === 9) break;
  }
  assert.equal(s.month, 9);
  assert.ok(['Dry spell likely', 'Heavy rains & flooding likely', 'Good rains expected'].includes(s.outlook));
  if (s.outlook === 'Dry spell likely') {
    sim.advanceMonth(s); // Nov
    sim.advanceMonth(s); // Dec
    sim.advanceMonth(s); // Jan
    assert.equal(s.drought, true);
  }
});

test('crop insurance pays out when disaster strikes', () => {
  const s = sim.createGame('drought', 265);
  s.money = 1e6;
  assert.ok(sim.buyPolicy(s, 'insurance').ok);
  s.outlook = 'Dry spell likely';
  s.month = 11;
  const before = s.money;
  sim.advanceMonth(s);
  sim.advanceMonth(s);
  sim.advanceMonth(s);
  assert.equal(s.month, 2);
  assert.equal(s.drought, true);
  assert.ok(s.money > before, 'insurance payout exceeded monthly costs');
});

test('achievements unlock and score is finite and positive', () => {
  const s = sim.createGame('village');
  assert.ok(sim.score(s) > 0 && Number.isFinite(sim.score(s)));
  const unlocked = sim.checkAchievements(s);
  assert.ok(unlocked >= 0);
  s.harvested = 20000;
  assert.ok(sim.checkAchievements(s) > 0);
  assert.ok(s.achievements.includes('first_harvest'));
  assert.equal(sim.checkAchievements(s), 0, 'no duplicate unlocks');
});
