import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/game.js';

test('selling in bulk depresses local prices and they recover over time', () => {
  const s = sim.createGame('centre');
  s.stock.tobacco = 60000;
  const before = s.prices.tobacco;
  assert.ok(sim.sell(s, 'tobacco', 60000).ok);
  const after = s.prices.tobacco;
  assert.ok(after < before, `price factor ${after} should drop from ${before}`);
  for (let i = 0; i < 12; i++) sim.advanceMonth(s);
  assert.ok(s.prices.tobacco > after, 'price factor mean-reverts');
});

test('council levy trades happiness for treasury income', () => {
  const s = sim.createGame('village');
  const happy = s.happiness;
  let income = 0;
  for (let i = 0; i < 3; i++) { sim.advanceMonth(s); income += s.lastIncome; }
  assert.equal(sim.setLevy(s, 2).ok, true);
  assert.ok(s.happiness < happy, 'higher levy lowers happiness');
  let taxed = 0;
  for (let i = 0; i < 3; i++) { sim.advanceMonth(s); taxed += s.lastIncome; }
  assert.ok(taxed > income, 'higher levy raises income');
});

test('extension officers and community granary have measurable effects', () => {
  const s = sim.createGame('village');
  s.money = 1e8;
  const loss = sim.storageLossRate(s);
  const maizePrice = sim.maizeBuyPrice(s);
  assert.equal(sim.buyPolicy(s, 'extension').ok, true);
  assert.equal(sim.buyPolicy(s, 'grainBank').ok, true);
  assert.equal(sim.buyPolicy(s, 'grainBank').ok, false);
  assert.ok(sim.storageLossRate(s) < loss);
  assert.ok(sim.maizeBuyPrice(s) < maizePrice);
});
