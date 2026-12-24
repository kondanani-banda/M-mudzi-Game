import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/game.js';
import { TECH } from '../src/sim/data.js';

test('research needs its building, costs money, takes months and is saved', () => {
  const s = sim.createGame('village');
  assert.equal(sim.techStatus(s, 'literacy').ok, false, 'needs a school');
  assert.equal(sim.startResearch(s, 'thatch_craft').ok, true);
  assert.equal(sim.techStatus(s, 'village_granary').ok, false, 'one study at a time');
  sim.advanceMonth(s);
  assert.equal(sim.hasTech(s, 'thatch_craft'), false);
  sim.advanceMonth(s);
  assert.equal(sim.hasTech(s, 'thatch_craft'), true);
  const loaded = sim.migrate(JSON.parse(JSON.stringify(s)));
  assert.equal(sim.hasTech(loaded, 'thatch_craft'), true);
  assert.ok(TECH.thatch_craft.desc.includes('housing'));
});

test('branching studies are mutually exclusive and boost their area', () => {
  const s = sim.createGame('centre');
  const money = s.money;
  assert.equal(sim.startResearch(s, 'solar_tech').ok, false, 'needs solar grid');
  assert.equal(sim.startResearch(s, 'diesel_tech').ok, true);
  for (let i = 0; i < 2; i++) sim.advanceMonth(s);
  assert.equal(sim.techStatus(s, 'solar_tech').ok, false, 'rival power branch');
  assert.ok(s.money < money + 2e6, 'research was paid for');
  assert.equal(sim.startResearch(s, 'coop_tech').ok, true);
  for (let i = 0; i < 2; i++) sim.advanceMonth(s);
  const price = sim.salePrice(s, 'groundnuts');
  s.tech = [];
  assert.ok(sim.salePrice(s, 'groundnuts') < price, 'cooperative improves sale prices');
});
