import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/game.js';
import { CIVIC } from '../src/sim/data.js';

test('households become specialists at completed workplaces and provide bonuses', () => {
  const s = sim.createGame('village');
  s.money = 1e8;
  s.bricks = 50000;
  assert.equal(sim.specialistCount(s, 'Teacher'), 0);
  assert.ok(sim.build(s, 'school', 22, 37).ok);
  for (let i = 0; i < 3; i++) sim.advanceMonth(s);
  assert.ok(sim.specialistCount(s, 'Teacher') > 0, 'school creates teachers');
  const edu = s.education;
  const school = s.buildings.find((b) => b.type === 'school');
  sim.demolish(s, school.id);
  sim.refresh(s);
  assert.equal(sim.specialistCount(s, 'Teacher'), 0);
  assert.ok(s.education < edu, 'teachers improve education');
});

test('civic campaigns run for their duration, boost output and then cool down', () => {
  const s = sim.createGame('centre');
  s.money = 1e8;
  const before = sim.salePrice(s, 'groundnuts');
  assert.equal(sim.launchCivic(s, 'marketInspect').ok, true);
  assert.equal(sim.civicActive(s, 'marketInspect'), true);
  assert.ok(sim.salePrice(s, 'groundnuts') > before, 'market inspection lifts prices');
  assert.equal(sim.launchCivic(s, 'cleanup').ok, false, 'one campaign at a time');
  sim.advanceMonth(s);
  assert.equal(sim.civicActive(s, 'marketInspect'), true);
  sim.advanceMonth(s);
  assert.equal(sim.civicActive(s, 'marketInspect'), false);
  assert.equal(sim.civicStatus(s, 'marketInspect').ok, false, 'cooldown applies');
  assert.ok(CIVIC.marketInspect.cooldown > 0);
});

test('alert pins mark broken wells and construction sites at their map coordinates', () => {
  const s = sim.createGame('village');
  const well = s.buildings.find((b) => b.type === 'well');
  well.broken = true;
  sim.refresh(s);
  const pin = s.pins.find((p) => p.kind === 'repair');
  assert.ok(pin);
  assert.ok(Math.abs(pin.x - (well.x + 1)) <= 1 && Math.abs(pin.z - (well.z + 1)) <= 1);
  sim.repair(s, well.id);
  assert.equal(s.pins.some((p) => p.kind === 'repair'), false);
});
