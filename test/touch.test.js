import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/sim/game.js';
import { HUD } from '../src/ui/hud.js';
import {
  cameraTouches, isRoadType, isTwoFingerCancel, needsPaintLock, placementTap,
} from '../src/ui/touch.js';

function fakeDOM() {
  const store = new Map();
  const el = (sel) => {
    if (!store.has(sel)) store.set(sel, {
      _html: '', hidden: false, offsetHeight: 36, title: '', value: '', dataset: {},
      style: { setProperty() {}, width: '' },
      classList: { toggle() {} },
      addEventListener() {}, click() {}, blur() {},
      querySelectorAll() { return []; },
      get innerHTML() { return this._html; },
      set innerHTML(v) { this._html = v; },
    });
    return store.get(sel);
  };
  const root = {
    _html: '', dataset: {},
    addEventListener() {},
    querySelector: el,
    querySelectorAll() { return []; },
    get innerHTML() { return this._html; },
    set innerHTML(v) { this._html = v; },
  };
  return { root, store };
}

globalThis.document = { documentElement: { style: { setProperty() {} } }, activeElement: null };

test('touch camera pans with one finger and zooms/rotates with two', () => {
  const fakeThree = { TOUCH: { PAN: 1, ROTATE: 2, DOLLY_PAN: 3, DOLLY_ROTATE: 4 } };
  assert.deepEqual(cameraTouches(fakeThree), { ONE: 1, TWO: 4 });
});

test('paint mode locks the camera while placing or erasing', () => {
  assert.equal(needsPaintLock({}), false);
  assert.equal(needsPaintLock({ placing: 'road' }), true);
  assert.equal(needsPaintLock({ removing: 'road' }), true);
  assert.equal(isRoadType('road'), true);
  assert.equal(isRoadType('bridge'), true);
  assert.equal(isRoadType('hut'), false);
});

test('touch placement arms a preview then confirms on the same tile', () => {
  const ui = { placeConfirm: false, previewTile: null };
  const tile = { x: 10, z: 12 };
  assert.equal(placementTap(ui, tile, { touch: true, road: false }), 'preview');
  ui.previewTile = tile;
  ui.placeConfirm = true;
  assert.equal(placementTap(ui, tile, { touch: true, road: false }), 'confirm');
  assert.equal(placementTap(ui, { x: 11, z: 12 }, { touch: true, road: false }), 'preview');
  assert.equal(placementTap(ui, tile, { touch: false, road: false }), 'confirm');
  assert.equal(placementTap(ui, tile, { touch: true, road: true }), 'confirm');
  assert.equal(placementTap(ui, null, { touch: true }), null);
});

test('only a quick stationary two-finger tap cancels', () => {
  assert.equal(isTwoFingerCancel({ multi: true, moved: false, durationMs: 120 }), true);
  assert.equal(isTwoFingerCancel({ multi: true, moved: true, durationMs: 120 }), false);
  assert.equal(isTwoFingerCancel({ multi: true, moved: false, durationMs: 900 }), false);
  assert.equal(isTwoFingerCancel({ multi: false, moved: false, durationMs: 120 }), false);
});

test('placement toolbar exposes touch confirm, keep-placing and cancel', () => {
  const { root, store } = fakeDOM();
  const hud = new HUD(root, { action() {}, unlock() {} });
  const state = sim.createGame('village');
  const ui = { speed: 1, monthProgress: 0, tip: '', selection: null, touch: true, keepPlacing: false, placeConfirm: false };
  hud.update(state, ui);
  assert.equal(store.get('#placement').hidden, true);
  assert.ok(root.innerHTML.includes('data-action="removeMode"'), 'erase-roads button exists');

  ui.placing = 'hut';
  ui.placeConfirm = true;
  ui.keepPlacing = true;
  hud.update(state, ui);
  const bar = store.get('#placement').innerHTML;
  assert.equal(store.get('#placement').hidden, false);
  assert.ok(!/(undefined|NaN)/.test(bar));
  assert.ok(bar.includes('data-action="confirmPlace"'));
  assert.ok(bar.includes('✔ Keep placing'));
  assert.ok(bar.includes('data-action="cancelMode"'));
});
