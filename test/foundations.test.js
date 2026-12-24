import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SAVE_VERSION, addStock, advanceMonth, buyMaize, capStock, createGame, freeStorage,
  migrate, sell, stockTotal,
} from '../src/sim/game.js';

test('all produce shares one storage capacity and overflow spoils', () => {
  const s = createGame('village');
  const total = stockTotal(s);
  assert.equal(total, 2400);
  assert.equal(freeStorage(s), s.storage - total);
  assert.equal(buyMaize(s, freeStorage(s) + 1).ok, false);
  assert.equal(buyMaize(s, 1000).ok, true);
  assert.equal(stockTotal(s), s.storage);
  addStock(s, 'tobacco', 5000);
  assert.equal(stockTotal(s), s.storage, 'harvest may not exceed storage');
  assert.equal(s.stock.tobacco, 0);
  capStock(s);
  assert.ok(stockTotal(s) <= s.storage);
});

test('stored cash crops are capped without destroying maize first', () => {
  const s = createGame('village');
  addStock(s, 'groundnuts', 2000);
  assert.equal(s.stock.maize, 2400);
  assert.equal(s.stock.groundnuts, 2000);
  assert.ok(sell(s, 'groundnuts', 500).ok);
  assert.equal(s.stock.groundnuts, 1500);
});

test('older saves migrate forward without losing progress', () => {
  const old = createGame('centre');
  delete old.history;
  delete old.policies;
  delete old.showAnnualReport;
  old.version = 1;
  const migrated = migrate(old);
  assert.equal(migrated.version, SAVE_VERSION);
  assert.equal(migrated.pop, old.pop);
  assert.equal(migrated.money, old.money);
  assert.deepEqual(migrated.history, []);
  assert.equal(migrated.policies.levy, 0);
  assert.equal(migrated.showAnnualReport, true);
  assert.equal(migrate(null), null);
  assert.equal(migrate({ version: 1 }), null);
  advanceMonth(migrated);
  assert.ok(Number.isFinite(migrated.pop));
});
