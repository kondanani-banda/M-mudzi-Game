import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/game.js';
import { SURNAMES } from '../src/sim/data.js';

test('named households always sum to the population', () => {
  for (const scenario of ['village', 'centre']) {
    const s = sim.createGame(scenario);
    assert.ok(s.families.length >= 6);
    assert.equal(s.families.reduce((n, f) => n + f.members, 0), s.pop);
    for (const f of s.families) assert.ok(SURNAMES.includes(f.surname) && f.occupation);
    for (let i = 0; i < 36; i++) {
      sim.advanceMonth(s);
      assert.equal(s.families.reduce((n, f) => n + f.members, 0), s.pop, `${scenario} month ${i}`);
    }
  }
});

test('households, migration and remittances survive save migration', () => {
  const s = sim.createGame('centre');
  s.ganyu = -2;
  sim.advanceMonth(s);
  assert.ok(s.remittances > 0);
  assert.ok(Number.isFinite(s.migration) && s.emigration >= 0);
  const m = sim.migrate(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(m.families, s.families);
  assert.equal(m.remittances, s.remittances);
  assert.equal(sim.migrate({ version: 1, year: 2, pop: 300 }).families.length, 0);
});

test('village welfare is reflected in household status', () => {
  const s = sim.createGame('village');
  s.hunger = 0.4;
  sim.syncFamilies(s);
  assert.ok(s.families.every((f) => f.welfare === 'Struggling'));
  s.hunger = 0;
  s.happiness = 80;
  sim.syncFamilies(s);
  assert.ok(s.families.every((f) => f.welfare === 'Well off'));
});
