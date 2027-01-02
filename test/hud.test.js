import test from 'node:test';
import assert from 'node:assert/strict';
import { HUD } from '../src/ui/hud.js';
import * as sim from '../src/sim/game.js';

function fakeDOM() {
  const store = new Map();
  const el = (sel) => {
    if (!store.has(sel)) store.set(sel, {
      _html: '', hidden: false, offsetHeight: 36, title: '', value: '',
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
    _html: '',
    addEventListener() {},
    querySelector: el,
    querySelectorAll() { return []; },
    get innerHTML() { return this._html; },
    set innerHTML(v) { this._html = v; },
  };
  return { root, store };
}

globalThis.document = { documentElement: { style: { setProperty() {} } }, activeElement: null };

const clean = (html) => !/(undefined|NaN)/.test(html);

test('every HUD panel, modal and inspector renders without undefined values', () => {
  const { root, store } = fakeDOM();
  const hud = new HUD(root, { action() {}, unlock() {} });
  const state = sim.createGame('centre');
  for (let i = 0; i < 4; i++) sim.advanceMonth(state);
  const ui = { speed: 3, monthProgress: 0.4, tip: '', selection: null };

  hud.showMenu(true, true, [{ summary: 'Year 4, 1,420 people, Tier 2' }, { summary: 'Empty' }, { summary: 'Empty' }]);
  assert.ok(clean(store.get('#modal').innerHTML));
  const keys = [...root.innerHTML.matchAll(/data-action="open" data-arg="([a-z]+)"/g)].map((m) => m[1]);
  assert.ok(keys.length >= 20, `found ${keys.length} menu panels`);

  hud.update(state, ui);
  assert.ok(clean(store.get('#stats').innerHTML));
  assert.ok(clean(store.get('#seasonbar').innerHTML));
  assert.ok(clean(store.get('#alerts').innerHTML));
  assert.ok(clean(store.get('#objective').innerHTML));

  for (const key of keys) {
    hud.open = key;
    hud.update(state, ui);
    assert.ok(clean(store.get('#panel').innerHTML), `panel ${key} contains undefined/NaN`);
  }

  ui.selection = { id: state.buildings.find((b) => b.type === 'field').id };
  hud.update(state, ui);
  assert.ok(clean(store.get('#inspect').innerHTML), 'field inspector');
  ui.selection = { id: state.buildings.find((b) => b.type === 'chigayo').id };
  hud.update(state, ui);
  assert.ok(clean(store.get('#inspect').innerHTML), 'building inspector');
  ui.selection = {
    villager: {
      name: 'Chikondi Banda', age: 24, job: 'Nurse', experience: 'Ward nurse', workplaceName: 'Clinic',
      activity: 'Treating patients', traits: ['Compassionate', 'Calm under pressure'],
      gear: 'White clinic tunic & medical satchel', habit: 'Arrives early to prepare medicines',
      shift: 'evening', family: state.families[0],
    },
  };
  hud.update(state, ui);
  assert.ok(clean(store.get('#inspect').innerHTML), 'villager inspector');
  assert.ok(store.get('#inspect').innerHTML.includes('White clinic tunic'), 'shows job gear');

  hud.showLog(state);
  assert.ok(clean(store.get('#modal').innerHTML), 'chronicle');
  hud.showGoals(state);
  assert.ok(clean(store.get('#modal').innerHTML), 'goals');
  hud.showLedger(state);
  assert.ok(clean(store.get('#modal').innerHTML), 'ledger');
  hud.showAnnual(state, state.year - 1);
  assert.ok(clean(store.get('#modal').innerHTML), 'annual review');
  state.won = true;
  hud.showVictory(state);
  assert.ok(clean(store.get('#modal').innerHTML), 'victory');
});
