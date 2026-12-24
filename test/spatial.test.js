import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/game.js';
import { COVERAGE, SERVICE_GROUPS } from '../src/sim/data.js';

test('service coverage is local: a borehole on one side leaves remote homes uncovered', () => {
  const s = sim.createGame('village');
  const well = s.buildings.find((b) => b.type === 'well');
  const near = [well.x + 1, well.z + 1];
  const far = [50, 40];
  assert.ok(sim.coverageAt(s, ...near, 'water') > sim.coverageAt(s, ...far, 'water'));
  const before = s.coverage.water;
  assert.ok(sim.build(s, 'borehole', 8, 12).ok);
  sim.advanceMonth(s);
  sim.advanceMonth(s);
  assert.ok(s.coverage.water > before, `coverage ${s.coverage.water} should rise from ${before}`);
  assert.ok(Object.keys(SERVICE_GROUPS).every((g) => Number.isFinite(s.coverage[g])));
  assert.ok(COVERAGE.borehole > COVERAGE.well);
});

test('manual worker assignment boosts output and auto restores sharing', () => {
  const s = sim.createGame('village');
  s.money = 1e8;
  s.bricks = 100000;
  assert.ok(sim.build(s, 'chigayo', 27, 34).ok);
  assert.ok(sim.buyFuel(s, 240).ok);
  for (let i = 0; i < 3; i++) sim.advanceMonth(s);
  const mill = s.buildings.find((b) => b.type === 'chigayo' && b.progress >= 1);
  const autoStaff = sim.staffOf(s, mill);
  const autoProfit = mill.profit;
  assert.ok(autoStaff > 0);
  assert.equal(sim.setStaff(s, mill.id, 3).ok, true);
  assert.equal(mill.manualStaff, autoStaff + 3);
  assert.ok(sim.staffEfficiency(s, mill) > 1);
  sim.advanceMonth(s);
  assert.ok(mill.profit > autoProfit, `profit ${mill.profit} should exceed ${autoProfit}`);
  assert.equal(sim.autoStaff(s, mill.id).ok, true);
  assert.equal(mill.manualStaff, null);
});

test('over-assigning workers applies a global shortage penalty', () => {
  const s = sim.createGame('village');
  s.pop = 30;
  sim.refresh(s);
  for (const field of s.buildings.filter((b) => b.type === 'field')) {
    assert.equal(sim.setStaff(s, field.id, 100).ok, true);
  }
  sim.refresh(s);
  assert.ok(s.staffRatio > 0 && s.staffRatio < 1, `shortage ratio ${s.staffRatio}`);
  assert.ok(sim.staffEfficiency(s, s.buildings.find((b) => b.type === 'field')) <= 1.5);
});
