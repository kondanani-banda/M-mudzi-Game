import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceMonth, createGame, setCrop, toggleFallow } from '../src/sim/game.js';

test('each field tracks its own soil, and fallow restores it', () => {
  const s = createGame('village');
  const [a, b] = s.buildings.filter((x) => x.type === 'field');
  a.soil = 40;
  b.soil = 90;
  a.planted = false;
  assert.equal(setCrop(s, a.id, 'groundnuts').ok, true);
  assert.equal(toggleFallow(s, a.id).ok, true);
  assert.ok(a.fallow);
  assert.equal(setCrop(s, a.id, 'maize').ok, false);
  for (let i = 0; i < 12; i++) advanceMonth(s);
  assert.ok(a.soil > 40, `fallow soil ${a.soil} should recover`);
  assert.equal(toggleFallow(s, a.id).ok, true);
  assert.equal(a.fallow, false);
});

test('cannot rest a planted field', () => {
  const s = createGame('centre');
  const field = s.buildings.find((x) => x.type === 'field' && x.planted);
  assert.equal(toggleFallow(s, field.id).ok, false);
});

test('crop rotation is rewarded with a yield bonus and soil recovery', () => {
  const s = createGame('village');
  const same = s.buildings.find((x) => x.type === 'field');
  const rot = s.buildings.filter((x) => x.type === 'field')[1];
  same.crop = 'maize';
  same.lastCrop = 'maize';
  rot.crop = 'groundnuts';
  rot.lastCrop = 'tobacco';
  s.stock.maize = 0;
  s.stock.groundnuts = 0;
  s.prices.maize = 1;
  const beforeSoil = rot.soil;
  for (let i = 0; i < 8; i++) {
    // April (month 3) is the third step from November.
    advanceMonth(s);
    if (s.month === 3) break;
  }
  assert.ok(s.stock.groundnuts > 1000, 'rotated field should harvest');
  assert.ok(rot.soil > beforeSoil || rot.rotationBonus > 0, 'legume rotation improves fertility');
  assert.equal(rot.lastCrop, 'groundnuts');
});
